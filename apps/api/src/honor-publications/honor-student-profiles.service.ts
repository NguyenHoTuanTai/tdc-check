import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { DataSource } from "typeorm";
import { AuditService } from "../audit/audit.service";
import { CurrentUser } from "../common/current-user";
import { Err } from "../common/errors";
import { UnitScopeService } from "../common/unit-scope.service";
import { HonorProfile } from "../honors/entities/honor-profile.entity";
import { HonorFile } from "../honor-templates/honor-file.entity";
import { Student } from "../public/entities/student.entity";
import { sniffImageMime } from "../honor-templates/honor-files.service";
import { HonorStudentProfile } from "./honor-student-profile.entity";
import { UpdateHonorStudentProfileDto } from "./honor-student-profiles.dto";
import { UploadedImage } from "../honor-templates/honor-files.service";

@Injectable()
export class HonorStudentProfilesService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly scope: UnitScopeService,
    private readonly audit: AuditService,
  ) {}

  private async resolveAccessibleStudent(actor: CurrentUser, rawMssv: string) {
    const mssv = rawMssv.trim().toUpperCase();
    if (!/^[0-9A-Z]{1,20}$/.test(mssv))
      throw Err.bad("INVALID_MSSV", "MSSV không hợp lệ.");
    const honorProfile = await this.ds
      .getRepository(HonorProfile)
      .findOneBy({ mssv });
    if (honorProfile) {
      await this.scope.assertCanAccessUnit(actor, honorProfile.facultyUnitId);
      return { mssv, honorProfile, facultyUnitId: honorProfile.facultyUnitId };
    }
    const student = await this.ds.getRepository(Student).findOneBy({ mssv });
    if (!student || student.mergedInto) throw Err.notFound("sinh viên");
    await this.scope.assertCanAccessUnit(actor, student.facultyUnitId);
    return { mssv, honorProfile: null, facultyUnitId: student.facultyUnitId };
  }

  async get(
    actor: CurrentUser,
    rawMssv: string,
  ): Promise<{ mssv: string; className: string; hasPhoto: boolean }> {
    const { mssv, honorProfile } = await this.resolveAccessibleStudent(
      actor,
      rawMssv,
    );
    const profile = await this.ds
      .getRepository(HonorStudentProfile)
      .findOneBy({ mssv });
    return {
      mssv,
      className: honorProfile?.className || profile?.className || "",
      hasPhoto: Boolean(honorProfile?.portraitFileId || profile?.photoMimeType),
    };
  }

  async photo(
    actor: CurrentUser,
    rawMssv: string,
  ): Promise<{ data: Buffer; mimeType: string }> {
    const { mssv, honorProfile } = await this.resolveAccessibleStudent(
      actor,
      rawMssv,
    );
    // Thu tu uu tien: honor_profiles.portrait_file_id -> honor_student_profiles
    if (honorProfile?.portraitFileId) {
      const portrait = await this.ds
        .getRepository(HonorFile)
        .createQueryBuilder("f")
        .addSelect("f.data")
        .where("f.id = :id", { id: honorProfile.portraitFileId })
        .getOne();
      if (portrait?.data && portrait.mimeType) {
        return { data: portrait.data, mimeType: portrait.mimeType };
      }
    }
    const profile = await this.ds
      .getRepository(HonorStudentProfile)
      .createQueryBuilder("p")
      .addSelect("p.photoData")
      .where("p.mssv = :mssv", { mssv })
      .getOne();
    if (!profile?.photoData || !profile.photoMimeType)
      throw Err.notFound("ảnh sinh viên");
    return { data: profile.photoData, mimeType: profile.photoMimeType };
  }

  async update(
    actor: CurrentUser,
    rawMssv: string,
    dto: UpdateHonorStudentProfileDto,
    file?: UploadedImage,
  ) {
    const mssv = rawMssv.trim().toUpperCase();
    if (!/^[0-9A-Z]{1,20}$/.test(mssv))
      throw Err.bad("INVALID_MSSV", "MSSV không hợp lệ.");
    // honor_student_profiles.mssv co FK toi students.mssv
    const student = await this.ds.getRepository(Student).findOneBy({ mssv });
    if (!student || student.mergedInto) throw Err.notFound("sinh viên");
    await this.scope.assertCanAccessUnit(actor, student.facultyUnitId);
    const facultyUnitId = student.facultyUnitId;
    let photoData: Buffer | null = null;
    let photoMimeType: string | null = null;
    if (file) {
      photoData = file.buffer;
      photoMimeType = sniffImageMime(photoData);
      if (
        photoData.length > 500 * 1024 ||
        !photoMimeType ||
        file.mimetype !== photoMimeType
      )
        throw Err.bad(
          "INVALID_STUDENT_PHOTO",
          "Ảnh phải là PNG hoặc JPEG hợp lệ, tối đa 500KB.",
        );
    }
    const repo = this.ds.getRepository(HonorStudentProfile);
    const before = await repo
      .createQueryBuilder("p")
      .addSelect("p.photoData")
      .where("p.mssv = :mssv", { mssv })
      .getOne();
    if (!file && before) {
      photoData = before.photoData;
      photoMimeType = before.photoMimeType;
    }
    await repo.save({
      mssv,
      unitId: facultyUnitId,
      className: dto.className,
      photoMimeType,
      photoData,
      updatedBy: actor.id,
    });
    await this.audit.log(
      actor,
      "HONOR_STUDENT_PROFILE_UPDATE",
      "honor_student_profile",
      mssv,
      {
        before: before
          ? { className: before.className, hasPhoto: !!before.photoMimeType }
          : null,
        after: { className: dto.className, hasPhoto: !!photoMimeType },
      },
    );
    return { mssv, className: dto.className, hasPhoto: !!photoMimeType };
  }
}
