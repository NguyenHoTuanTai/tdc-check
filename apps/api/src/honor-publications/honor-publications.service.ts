import { Injectable } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import { randomUUID } from "crypto";
import { DataSource, In } from "typeorm";
import { AuditService } from "../audit/audit.service";
import { CurrentUser } from "../common/current-user";
import { Page } from "../common/dto/pagination.dto";
import { Err } from "../common/errors";
import { escapeLike } from "../common/sql";
import { UnitScopeService } from "../common/unit-scope.service";
import { Attendance } from "../public/entities/attendance.entity";
import { Student } from "../public/entities/student.entity";
import { HonorFile } from "../honor-templates/honor-file.entity";
import { HonorTemplate } from "../honor-templates/honor-template.entity";
import {
  HonorRenderFormat,
  HonorRenderStudent,
  HonorPdfService,
} from "./honor-pdf.service";
import {
  CreateHonorPublicationDto,
  HonorPublicationListQuery,
} from "./honor-publications.dto";
import { HonorPublication } from "./honor-publication.entity";
import { sniffImageMime } from "../honor-templates/honor-files.service";
import { HonorStudentProfile } from "./honor-student-profile.entity";
import { HonorPublicationPhoto } from "./honor-publication-photo.entity";
import { HonorPublicationArtifact } from "./honor-publication-artifact.entity";

@Injectable()
export class HonorPublicationsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly scope: UnitScopeService,
    private readonly audit: AuditService,
    private readonly pdf: HonorPdfService,
  ) {}

  private async prepare(actor: CurrentUser, dto: CreateHonorPublicationDto) {
    const template = await this.ds
      .getRepository(HonorTemplate)
      .findOneBy({ id: dto.templateId, status: "ACTIVE" });
    if (!template) throw Err.notFound("mẫu vinh danh");
    if (
      dto.format &&
      dto.format !== "PDF" &&
      dto.students.length > 1 &&
      template.type !== "ROSTER_POSTER"
    )
      throw Err.bad(
        "IMAGE_EXPORT_SINGLE_ONLY",
        "Xuất PNG/JPG cá nhân chỉ nhận một sinh viên mỗi lần; xuất hàng loạt dùng PDF nhiều trang hoặc chọn mẫu poster danh sách.",
      );
    const mssvs = dto.students.map((s) => s.mssv);
    if (new Set(mssvs).size !== mssvs.length)
      throw Err.bad("DUPLICATE_STUDENT", "Danh sách MSSV bị trùng.");
    const [profiles, attendances, extraProfiles] = await Promise.all([
      this.ds
        .getRepository(Student)
        .find({ where: { mssv: In(mssvs) }, relations: { faculty: true } }),
      this.ds
        .getRepository(Attendance)
        .createQueryBuilder("a")
        .where("a.mssv IN (:...mssvs)", { mssvs })
        .andWhere("a.reviewStatus = 'APPROVED'")
        .andWhere("a.voidedAt IS NULL")
        .orderBy("a.checkinAt", "DESC")
        .getMany(),
      this.ds
        .getRepository(HonorStudentProfile)
        .createQueryBuilder("p")
        .addSelect("p.photoData")
        .where("p.mssv IN (:...mssvs)", { mssvs })
        .getMany(),
    ]);
    const profileMap = new Map(profiles.map((s) => [s.mssv, s]));
    const attendanceMap = new Map<string, Attendance>();
    for (const a of attendances)
      if (!attendanceMap.has(a.mssv)) attendanceMap.set(a.mssv, a);
    const extraMap = new Map(extraProfiles.map((p) => [p.mssv, p]));
    const rows: HonorRenderStudent[] = await Promise.all(
      dto.students.map(async (input) => {
        const student = profileMap.get(input.mssv);
        const attendance = attendanceMap.get(input.mssv);
        if (!student || student.mergedInto)
          throw Err.bad(
            "STUDENT_NOT_FOUND",
            `Không tìm thấy hồ sơ sinh viên ${input.mssv}.`,
          );
        if (!(await this.scope.canAccessUnit(actor, student.facultyUnitId)))
          throw Err.notFound("sinh viên");
        if (!attendance)
          throw Err.bad(
            "APPROVED_ATTENDANCE_REQUIRED",
            `Sinh viên ${input.mssv} chưa có attendance được duyệt.`,
          );
        const extra = extraMap.get(input.mssv);
        const photoData =
          input.photoData ??
          (extra?.photoData && extra.photoMimeType
            ? `data:${extra.photoMimeType};base64,${extra.photoData.toString("base64")}`
            : undefined);
        if (!input.className && !extra?.className)
          throw Err.bad(
            "CLASS_REQUIRED",
            `Chưa có lớp của sinh viên ${input.mssv}; cập nhật hồ sơ vinh danh trước khi phát hành.`,
          );
        if (input.photoData) {
          const photo = Buffer.from(input.photoData.split(",")[1], "base64");
          const match = input.photoData
            .slice(0, input.photoData.indexOf(";"))
            .slice("data:".length);
          if (photo.length > 500 * 1024 || sniffImageMime(photo) !== match)
            throw Err.bad(
              "INVALID_STUDENT_PHOTO",
              `Ảnh của sinh viên ${input.mssv} không hợp lệ hoặc vượt quá 500KB.`,
            );
        }
        return {
          mssv: input.mssv,
          fullName: input.fullName ?? student.fullNameLatest,
          className: input.className ?? extra?.className ?? "",
          academicYear: dto.academicYear,
          faculty: input.faculty ?? student.faculty?.name ?? "",
          awardTitle: input.awardTitle ?? dto.awardTitle,
          achievementContent: input.achievementContent ?? "",
          photoData,
        };
      }),
    );
    return { template, rows, unitId: actor.unitId };
  }

  async preview(
    actor: CurrentUser,
    dto: CreateHonorPublicationDto,
  ): Promise<Buffer> {
    const { template, rows } = await this.prepare(actor, dto);
    const bg = template.backgroundFileId
      ? await this.ds
          .getRepository(HonorFile)
          .createQueryBuilder("f")
          .addSelect("f.data")
          .where("f.id = :id", { id: template.backgroundFileId })
          .getOne()
      : null;
    const file = await this.pdf.renderOutput(
      template.config,
      template.layout,
      rows,
      dto.format ?? "PDF",
      bg ? { mimeType: bg.mimeType, data: bg.data } : null,
      template.type,
    );
    await this.audit.log(
      actor,
      "HONOR_PUBLICATION_PREVIEW",
      "honor_template",
      template.id,
      { after: { studentCount: rows.length } },
    );
    return file;
  }

  async create(
    actor: CurrentUser,
    dto: CreateHonorPublicationDto,
  ): Promise<{ id: string; studentCount: number; createdAt: Date }> {
    if ((dto.format ?? "PDF") !== "PDF")
      throw Err.bad(
        "CANVAS_FILE_REQUIRED",
        "PNG/JPG phải được tạo từ Canvas Studio.",
      );
    return this.createSaved(actor, dto);
  }

  async createRendered(
    actor: CurrentUser,
    dto: CreateHonorPublicationDto,
    artifact: Buffer,
    artifactMime: string,
  ): Promise<{ id: string; studentCount: number; createdAt: Date }> {
    const format = dto.format;
    if (
      !format ||
      format === "PDF" ||
      (format === "PNG"
        ? artifactMime !== "image/png"
        : artifactMime !== "image/jpeg")
    ) {
      throw Err.bad(
        "INVALID_RENDERED_FILE",
        "Ảnh Canvas không khớp với định dạng phát hành.",
      );
    }
    return this.createSaved(actor, dto, artifact, artifactMime);
  }

  private async createSaved(
    actor: CurrentUser,
    dto: CreateHonorPublicationDto,
    rendered?: Buffer,
    renderedMime?: string,
  ): Promise<{ id: string; studentCount: number; createdAt: Date }> {
    const { template, rows, unitId } = await this.prepare(actor, dto);
    const bg = template.backgroundFileId
      ? await this.ds
          .getRepository(HonorFile)
          .createQueryBuilder("f")
          .addSelect("f.data")
          .where("f.id = :id", { id: template.backgroundFileId })
          .getOne()
      : null;
    const outputFormat = dto.format ?? "PDF";
    const artifact =
      rendered ??
      (await this.pdf.renderOutput(
        template.config,
        template.layout,
        rows,
        outputFormat,
        bg ? { mimeType: bg.mimeType, data: bg.data } : null,
        template.type,
      ));
    const artifactMime = renderedMime ?? "application/pdf";
    const publication = await this.ds.transaction(async (m) => {
      const id = randomUUID();
      const saved = await m.getRepository(HonorPublication).save({
        id,
        templateId: template.id,
        templateName: template.name,
        templateType: template.type,
        layout: template.layout,
        outputFormat,
        templateConfig: template.config as unknown as Record<string, unknown>,
        backgroundFileId: template.backgroundFileId,
        backgroundData: bg?.data ?? null,
        backgroundMimeType: bg?.mimeType ?? null,
        academicYear: dto.academicYear,
        awardTitle: dto.awardTitle,
        studentCount: rows.length,
        studentData: rows.map(
          ({ photoData: _photo, ...row }) => row,
        ) as unknown as unknown[],
        createdBy: actor.id,
        unitId,
      });
      const photos = rows.flatMap((row) => {
        if (!row.photoData) return [];
        const [header, encoded] = row.photoData.split(",");
        return [
          {
            publicationId: id,
            mssv: row.mssv,
            mimeType: header.slice("data:".length).replace(";base64", ""),
            photoData: Buffer.from(encoded, "base64"),
          },
        ];
      });
      for (let i = 0; i < photos.length; i += 20)
        await m
          .getRepository(HonorPublicationPhoto)
          .save(photos.slice(i, i + 20));
      await m
        .getRepository(HonorPublicationArtifact)
        .save({ publicationId: id, mimeType: artifactMime, data: artifact });
      return saved;
    });
    await this.audit.log(
      actor,
      "HONOR_PUBLICATION_CREATE",
      "honor_publication",
      publication.id,
      {
        after: {
          templateId: template.id,
          studentCount: rows.length,
          academicYear: dto.academicYear,
        },
      },
    );
    return {
      id: publication.id,
      studentCount: rows.length,
      createdAt: publication.createdAt,
    };
  }

  async download(
    actor: CurrentUser,
    id: string,
    forcedFormat?: HonorRenderFormat,
  ): Promise<{ data: Buffer; format: HonorRenderFormat }> {
    const row = await this.ds
      .getRepository(HonorPublication)
      .createQueryBuilder("p")
      .addSelect("p.backgroundData")
      .where("p.id = :id", { id })
      .getOne();
    if (!row) throw Err.notFound("lịch sử phát hành");
    await this.scope.assertCanAccessUnit(actor, row.unitId);
    const format = forcedFormat ?? row.outputFormat;
    if (!forcedFormat) {
      const saved = await this.ds
        .getRepository(HonorPublicationArtifact)
        .createQueryBuilder("a")
        .addSelect("a.data")
        .where("a.publicationId = :id", { id })
        .getOne();
      if (saved) {
        await this.audit.log(
          actor,
          "HONOR_PUBLICATION_DOWNLOAD",
          "honor_publication",
          id,
          { after: { studentCount: row.studentCount, format } },
        );
        return { data: saved.data, format };
      }
      if (format !== "PDF") throw Err.notFound("tệp ảnh phát hành");
    }
    const photos = await this.ds
      .getRepository(HonorPublicationPhoto)
      .createQueryBuilder("p")
      .addSelect("p.photoData")
      .where("p.publicationId = :id", { id })
      .getMany();
    const photoMap = new Map(
      photos.map((p) => [
        p.mssv,
        `data:${p.mimeType};base64,${p.photoData.toString("base64")}`,
      ]),
    );
    const students = (row.studentData as unknown as HonorRenderStudent[]).map(
      (s) => ({ ...s, photoData: photoMap.get(s.mssv) }),
    );
    const file = await this.pdf.renderOutput(
      row.templateConfig as any,
      row.layout,
      students,
      format,
      row.backgroundData && row.backgroundMimeType
        ? { mimeType: row.backgroundMimeType, data: row.backgroundData }
        : null,
      row.templateType,
    );
    await this.audit.log(
      actor,
      "HONOR_PUBLICATION_DOWNLOAD",
      "honor_publication",
      id,
      { after: { studentCount: row.studentCount, format } },
    );
    return { data: file, format };
  }

  async list(
    actor: CurrentUser,
    q: HonorPublicationListQuery,
  ): Promise<
    Page<
      Omit<HonorPublication, "studentData"> & {
        students: Omit<HonorRenderStudent, "photoData">[];
      }
    >
  > {
    if (q.from && q.to && q.from > q.to)
      throw Err.bad(
        "INVALID_DATE_RANGE",
        "Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.",
      );
    const ids = await this.scope.visibleUnitIds(actor);
    const qb = this.ds.getRepository(HonorPublication).createQueryBuilder("p");
    if (ids) qb.andWhere("p.unitId IN (:...ids)", { ids });
    if (q.templateId)
      qb.andWhere("p.templateId = :templateId", { templateId: q.templateId });
    if (q.type) qb.andWhere("p.templateType = :type", { type: q.type });
    if (q.format) qb.andWhere("p.outputFormat = :format", { format: q.format });
    if (q.from)
      qb.andWhere("p.createdAt >= :from", { from: `${q.from} 00:00:00` });
    if (q.to)
      qb.andWhere("p.createdAt < DATE_ADD(:to, INTERVAL 1 DAY)", {
        to: `${q.to} 00:00:00`,
      });
    if (q.q) {
      const term = `%${escapeLike(q.q)}%`;
      qb.andWhere(
        "EXISTS (SELECT 1 FROM JSON_TABLE(p.student_data, '$[*]' COLUMNS (mssv VARCHAR(20) PATH '$.mssv', full_name VARCHAR(255) PATH '$.fullName')) AS honor_student WHERE LOWER(honor_student.mssv) LIKE LOWER(:studentQuery) ESCAPE '\\\\' OR LOWER(honor_student.full_name) LIKE LOWER(:studentQuery) ESCAPE '\\\\')",
        { studentQuery: term },
      );
    }
    const [rows, total] = await qb
      .orderBy("p.createdAt", "DESC")
      .skip((q.page - 1) * q.limit)
      .take(q.limit)
      .getManyAndCount();
    const items = rows.map(({ studentData, ...p }) => ({
      ...p,
      students: (studentData as HonorRenderStudent[]).map((s) => ({
        mssv: s.mssv,
        fullName: s.fullName,
        className: s.className,
        faculty: s.faculty,
        awardTitle: s.awardTitle,
        academicYear: s.academicYear,
        achievementContent: s.achievementContent,
      })),
    }));
    return { items, total, page: q.page, limit: q.limit };
  }
}
