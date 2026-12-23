import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CurrentUser as CurrentUserType } from "../common/current-user";
import { CurrentUser, Roles } from "../common/decorators";
import { sniffImageMime } from "../honor-templates/honor-files.service";
import {
  CreateHonorPublicationDto,
  HonorPublicationListQuery,
} from "./honor-publications.dto";
import { HonorPublicationsService } from "./honor-publications.service";

@Controller("honor-publications")
export class HonorPublicationsController {
  constructor(private readonly publications: HonorPublicationsService) {}

  @Roles("SCHOOL_ADMIN")
  @Post("preview")
  @Header("Cache-Control", "no-store")
  async preview(
    @CurrentUser() actor: CurrentUserType,
    @Body() dto: CreateHonorPublicationDto,
  ) {
    if (dto.format && dto.format !== "PDF")
      throw new BadRequestException(
        "PNG/JPG phải được xuất trực tiếp từ Canvas Studio.",
      );
    const data = await this.publications.preview(actor, dto);
    const format = dto.format ?? "PDF";
    const type =
      format === "PDF"
        ? "application/pdf"
        : format === "PNG"
          ? "image/png"
          : "image/jpeg";
    return new StreamableFile(data, {
      type,
      disposition: `inline; filename="honor-preview.${format.toLowerCase()}"`,
    });
  }

  @Roles("SCHOOL_ADMIN")
  @Post()
  create(
    @CurrentUser() actor: CurrentUserType,
    @Body() dto: CreateHonorPublicationDto,
  ) {
    return this.publications.create(actor, dto);
  }

  @Roles("SCHOOL_ADMIN")
  @Post("rendered")
  @UseInterceptors(
    FileInterceptor("file", { limits: { fileSize: 20 * 1024 * 1024 } }),
  )
  async createRendered(
    @CurrentUser() actor: CurrentUserType,
    @Body("payload") payload: string,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    if (!file || !payload)
      throw new BadRequestException(
        "Thiếu ảnh đã xuất hoặc dữ liệu phát hành.",
      );
    let parsed: unknown;
    try {
      parsed = JSON.parse(payload);
    } catch {
      throw new BadRequestException(
        "Dữ liệu phát hành không phải JSON hợp lệ.",
      );
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      throw new BadRequestException(
        "Dữ liệu phát hành phải là một object JSON.",
      );
    const dto = plainToInstance(CreateHonorPublicationDto, parsed);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length) throw new BadRequestException(errors);
    if (!["PNG", "JPG"].includes(dto.format ?? ""))
      throw new BadRequestException("Ảnh Canvas chỉ hỗ trợ PNG hoặc JPG.");
    const expectedMime = dto.format === "PNG" ? "image/png" : "image/jpeg";
    const actualMime = sniffImageMime(file.buffer);
    if (actualMime !== expectedMime)
      throw new BadRequestException(
        "Nội dung ảnh không khớp với định dạng đã chọn.",
      );
    return this.publications.createRendered(
      actor,
      dto,
      file.buffer,
      actualMime,
    );
  }

  @Roles("SCHOOL_ADMIN")
  @Get()
  list(
    @CurrentUser() actor: CurrentUserType,
    @Query() q: HonorPublicationListQuery,
  ) {
    return this.publications.list(actor, q);
  }

  @Roles("SCHOOL_ADMIN")
  @Get(":id/pdf")
  @Header("Cache-Control", "private, no-store")
  async download(
    @CurrentUser() actor: CurrentUserType,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const file = await this.publications.download(actor, id, "PDF");
    return new StreamableFile(file.data, {
      type: "application/pdf",
      disposition: `attachment; filename="honor-${id}.pdf"`,
    });
  }

  @Roles("SCHOOL_ADMIN")
  @Get(":id/file")
  @Header("Cache-Control", "private, no-store")
  async downloadInSavedFormat(
    @CurrentUser() actor: CurrentUserType,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const file = await this.publications.download(actor, id);
    const ext = file.format.toLowerCase();
    const type =
      file.format === "PDF"
        ? "application/pdf"
        : file.format === "PNG"
          ? "image/png"
          : "image/jpeg";
    return new StreamableFile(file.data, {
      type,
      disposition: `attachment; filename="honor-${id}.${ext}"`,
    });
  }
}
