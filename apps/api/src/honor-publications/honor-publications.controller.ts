import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Query, StreamableFile } from '@nestjs/common';
import { CurrentUser as CurrentUserType } from '../common/current-user';
import { CurrentUser, Roles } from '../common/decorators';
import { CreateHonorPublicationDto, HonorPublicationListQuery } from './honor-publications.dto';
import { HonorPublicationsService } from './honor-publications.service';

@Controller('honor-publications')
export class HonorPublicationsController {
  constructor(private readonly publications: HonorPublicationsService) {}

  @Roles('SCHOOL_ADMIN', 'FACULTY_MANAGER')
  @Post('preview')
  @Header('Cache-Control', 'no-store')
  async preview(@CurrentUser() actor: CurrentUserType, @Body() dto: CreateHonorPublicationDto) {
    const data = await this.publications.preview(actor, dto);
    const format = dto.format ?? 'PDF'; const type = format === 'PDF' ? 'application/pdf' : format === 'PNG' ? 'image/png' : 'image/jpeg';
    return new StreamableFile(data, { type, disposition: `inline; filename="honor-preview.${format.toLowerCase()}"` });
  }

  @Roles('SCHOOL_ADMIN', 'FACULTY_MANAGER')
  @Post()
  create(@CurrentUser() actor: CurrentUserType, @Body() dto: CreateHonorPublicationDto) { return this.publications.create(actor, dto); }

  @Roles('SCHOOL_ADMIN', 'FACULTY_MANAGER')
  @Get()
  list(@CurrentUser() actor: CurrentUserType, @Query() q: HonorPublicationListQuery) { return this.publications.list(actor, q); }

  @Roles('SCHOOL_ADMIN', 'FACULTY_MANAGER')
  @Get(':id/pdf')
  @Header('Cache-Control', 'private, no-store')
  async download(@CurrentUser() actor: CurrentUserType, @Param('id', ParseUUIDPipe) id: string) {
    const file = await this.publications.download(actor, id, 'PDF');
    return new StreamableFile(file.data, { type: 'application/pdf', disposition: `attachment; filename="honor-${id}.pdf"` });
  }

  @Roles('SCHOOL_ADMIN', 'FACULTY_MANAGER')
  @Get(':id/file')
  @Header('Cache-Control', 'private, no-store')
  async downloadInSavedFormat(@CurrentUser() actor: CurrentUserType, @Param('id', ParseUUIDPipe) id: string) {
    const file = await this.publications.download(actor, id);
    const ext = file.format.toLowerCase(); const type = file.format === 'PDF' ? 'application/pdf' : file.format === 'PNG' ? 'image/png' : 'image/jpeg';
    return new StreamableFile(file.data, { type, disposition: `attachment; filename="honor-${id}.${ext}"` });
  }
}
