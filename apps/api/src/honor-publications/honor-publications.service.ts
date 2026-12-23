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
import { HonorApplication } from "../honors/entities/honor-application.entity";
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
    const appIds = dto.students.map((s) => s.applicationId);
    if (new Set(appIds).size !== appIds.length)
      throw Err.bad(
        "DUPLICATE_APPLICATION",
        "Danh sách hồ sơ tuyên dương bị trùng.",
      );
    const applications = await this.ds
      .getRepository(HonorApplication)
      .find({
        where: { id: In(appIds) },
        relations: {
          profile: true,
          title: { academicYear: true },
          faculty: true,
        },
      });
    const appMap = new Map(applications.map((a) => [a.id, a]));

    const mssvs = Array.from(
      new Set(
        applications
          .map((a) => a.profile?.mssv)
          .filter((v): v is string => !!v),
      ),
    );
    const portraitFileIds = Array.from(
      new Set(
        applications
          .map((a) => a.profile?.portraitFileId)
          .filter((v): v is string => !!v),
      ),
    );
    const [portraitFiles, extraProfiles] = await Promise.all([
      portraitFileIds.length
        ? this.ds
            .getRepository(HonorFile)
            .createQueryBuilder("f")
            .addSelect("f.data")
            .where("f.id IN (:...ids)", { ids: portraitFileIds })
            .getMany()
        : Promise.resolve([]),
      mssvs.length
        ? this.ds
            .getRepository(HonorStudentProfile)
            .createQueryBuilder("p")
            .addSelect("p.photoData")
            .where("p.mssv IN (:...mssvs)", { mssvs })
            .getMany()
        : Promise.resolve([]),
    ]);
    const portraitMap = new Map(portraitFiles.map((f) => [f.id, f]));
    const extraMap = new Map(extraProfiles.map((p) => [p.mssv, p]));

    let commonTitleId: string | null = null;
    const rows: HonorRenderStudent[] = await Promise.all(
      dto.students.map(async (input) => {
        const app = appMap.get(input.applicationId);
        if (!app || !app.profile || !app.title)
          throw Err.notFound("hồ sơ tuyên dương");
        if (!(await this.scope.canAccessUnit(actor, app.facultyUnitId)))
          throw Err.notFound("hồ sơ tuyên dương");
        if (app.status !== "APPROVED")
          throw Err.conflict(
            "APPLICATION_NOT_APPROVED",
            `Hồ sơ của sinh viên ${app.profile.mssv} chưa ở trạng thái ĐẠT (APPROVED).`,
          );
        if (commonTitleId && commonTitleId !== app.titleId)
          throw Err.bad(
            "MULTIPLE_TITLES_NOT_ALLOWED",
            "Các hồ sơ trong cùng một lần xuất phải thuộc cùng một danh hiệu.",
          );
        commonTitleId = app.titleId;

        if (input.photoData) {
          const photo = Buffer.from(input.photoData.split(",")[1], "base64");
          const match = input.photoData
            .slice(0, input.photoData.indexOf(";"))
            .slice("data:".length);
          if (photo.length > 500 * 1024 || sniffImageMime(photo) !== match)
            throw Err.bad(
              "INVALID_STUDENT_PHOTO",
              `Ảnh của sinh viên ${app.profile.mssv} không hợp lệ hoặc vượt quá 500KB.`,
            );
        }

        // Thu tu uu tien anh:
        // 1. Anh tai len trong lan xuat nay (input.photoData)
        // 2. honor_profiles.portrait_file_id (honor_files)
        // 3. honor_student_profiles.photo_data
        const portrait = app.profile.portraitFileId
          ? portraitMap.get(app.profile.portraitFileId)
          : undefined;
        const extra = extraMap.get(app.profile.mssv);
        const photoData =
          input.photoData ??
          (portrait?.data && portrait.mimeType
            ? `data:${portrait.mimeType};base64,${portrait.data.toString("base64")}`
            : extra?.photoData && extra.photoMimeType
              ? `data:${extra.photoMimeType};base64,${extra.photoData.toString("base64")}`
              : undefined);

        return {
          mssv: app.profile.mssv,
          fullName: app.profile.fullName,
          className: app.className || app.profile.className,
          academicYear: app.title.academicYear?.name ?? "",
          faculty: app.faculty?.name ?? "",
          awardTitle: app.title.name,
          achievementContent:
            input.achievementContent?.trim() || app.honorHighlight || "",
          photoData,
        };
      }),
    );
    return {
      template,
      rows,
      unitId: actor.unitId,
      academicYear: rows[0]?.academicYear ?? "",
      awardTitle: rows[0]?.awardTitle ?? "",
    };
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
    const { template, rows, unitId, academicYear, awardTitle } =
      await this.prepare(actor, dto);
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
        academicYear,
        awardTitle,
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
          academicYear,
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
