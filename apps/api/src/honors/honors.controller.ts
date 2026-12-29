// /api/admin/honor-reports - Controller mong cho CN 3 (Tong hop & Xuat Excel 5 Sheet) va CN 5 (Thong ke - Bao cao)
// Quyen & pham vi don vi kiem tra hoan toan trong service (UnitScopeService).
import { Controller, Get, Header, Param, ParseUUIDPipe, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser as CurrentUserType } from '../common/current-user';
import { CurrentUser } from '../common/decorators';
import { HonorStatsService } from './honor-stats.service';
import { HonorSummaryService } from './honor-summary.service';
import { HonorMetaQuery, HonorStatsQuery, HonorSummaryQuery } from './honors-reports.dto';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('admin/honor-reports')
export class HonorsController {
  constructor(
    private readonly summary: HonorSummaryService,
    private readonly statsService: HonorStatsService,
  ) {}

  @Header('Cache-Control', 'no-store')
  @Get('meta')
  meta(@CurrentUser() u: CurrentUserType, @Query() q: HonorMetaQuery) {
    return this.summary.meta(u, q);
  }

  @Header('Cache-Control', 'no-store')
  @Get('applications')
  list(@CurrentUser() u: CurrentUserType, @Query() q: HonorSummaryQuery) {
    return this.summary.list(u, q);
  }

  @Get('applications/export.xlsx')
  async exportXlsx(
    @CurrentUser() u: CurrentUserType,
    @Query() q: HonorSummaryQuery,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.summary.exportXlsx(u, q);
    res.set({
      'Content-Type': XLSX,
      'Content-Disposition': 'attachment; filename="tong-hop-tuyen-duong.xlsx"',
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(file);
  }

  @Header('Cache-Control', 'no-store')
  @Get('applications/:id/preview')
  preview(@CurrentUser() u: CurrentUserType, @Param('id', ParseUUIDPipe) id: string) {
    return this.summary.preview(u, id);
  }

  @Header('Cache-Control', 'no-store')
  @Get('stats')
  stats(@CurrentUser() u: CurrentUserType, @Query() q: HonorStatsQuery) {
    return this.statsService.stats(u, q);
  }
}
