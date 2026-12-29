// CN 5: Thong ke - Bao cao so lieu tuyen duong theo Nam hoc, Danh hieu va Doan - Hoi khoa
// [BM] Moi truy van loc pham vi don vi bang UnitScopeService.
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CurrentUser } from '../common/current-user';
import { Err } from '../common/errors';
import { UnitScopeService } from '../common/unit-scope.service';
import { HONOR_APPLICATION_STATUSES, HonorApplicationStatus } from './entities';
import {
  HonorFacultyStatRow,
  HonorStatsKpi,
  HonorStatsQuery,
  HonorStatsResponse,
  HonorTitleStatRow,
  HonorYearTrendRow,
} from './honors-reports.dto';
import { calcPassRate } from './honor-summary.service';

@Injectable()
export class HonorStatsService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly scope: UnitScopeService,
  ) {}

  async stats(actor: CurrentUser, q: HonorStatsQuery): Promise<HonorStatsResponse> {
    const visibleUnits = await this.scope.visibleUnitIds(actor);
    if (q.facultyUnitId && visibleUnits && !visibleUnits.includes(q.facultyUnitId)) {
      throw Err.notFound('khoa');
    }

    const where: string[] = [];
    const args: unknown[] = [];
    if (visibleUnits) {
      where.push(`a.faculty_unit_id IN (${visibleUnits.map(() => '?').join(',') || "''"})`);
      args.push(...visibleUnits);
    }
    if (q.academicYearId) {
      where.push('t.academic_year_id = ?');
      args.push(q.academicYearId);
    }
    if (q.titleId) {
      where.push('a.title_id = ?');
      args.push(q.titleId);
    }
    if (q.facultyUnitId) {
      where.push('a.faculty_unit_id = ?');
      args.push(q.facultyUnitId);
    }
    if (q.className?.trim()) {
      where.push('a.class_name = ?');
      args.push(q.className.trim());
    }
    if (q.status) {
      where.push('a.status = ?');
      args.push(q.status);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    // 1. Thong ke theo trang thai -> tinh KPI toan truong / pham vi
    const statusRows = await this.ds.query(
      `SELECT a.status, COUNT(*) AS cnt
         FROM honor_applications a
         JOIN honor_titles t ON t.id = a.title_id
        ${whereSql}
        GROUP BY a.status`,
      args,
    );

    const byStatus: Record<HonorApplicationStatus, number> = {
      DRAFT: 0,
      SUBMITTED: 0,
      FACULTY_REVIEWED: 0,
      NEEDS_INFO: 0,
      APPROVED: 0,
      REJECTED: 0,
    };
    for (const r of statusRows) {
      const st = String(r.status) as HonorApplicationStatus;
      if ((HONOR_APPLICATION_STATUSES as readonly string[]).includes(st)) {
        byStatus[st] = Number(r.cnt ?? 0);
      }
    }

    const registered = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
    const completed = registered - byStatus.DRAFT;
    const pendingReview = byStatus.SUBMITTED + byStatus.FACULTY_REVIEWED;
    const kpi: HonorStatsKpi = {
      registered,
      completed,
      pendingReview,
      needsInfo: byStatus.NEEDS_INFO,
      approved: byStatus.APPROVED,
      rejected: byStatus.REJECTED,
      draft: byStatus.DRAFT,
      passRate: calcPassRate(byStatus.APPROVED, completed),
    };

    // 2. Thong ke theo Doan - Hoi khoa (luon du cac khoa dang hoat dong trong pham vi)
    const facWhere = ["u.type = 'FACULTY'", 'u.is_active = 1'];
    const facArgs: unknown[] = [];
    if (visibleUnits) {
      facWhere.push(`u.id IN (${visibleUnits.map(() => '?').join(',') || "''"})`);
      facArgs.push(...visibleUnits);
    }
    if (q.facultyUnitId) {
      facWhere.push('u.id = ?');
      facArgs.push(q.facultyUnitId);
    }

    const facAggRows = await this.ds.query(
      `SELECT a.faculty_unit_id AS facultyId,
              COUNT(*) AS registered,
              SUM(CASE WHEN a.status <> 'DRAFT' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN a.status IN ('SUBMITTED', 'FACULTY_REVIEWED') THEN 1 ELSE 0 END) AS pendingReview,
              SUM(CASE WHEN a.status = 'NEEDS_INFO' THEN 1 ELSE 0 END) AS needsInfo,
              SUM(CASE WHEN a.status = 'APPROVED' THEN 1 ELSE 0 END) AS approved,
              SUM(CASE WHEN a.status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected
         FROM honor_applications a
         JOIN honor_titles t ON t.id = a.title_id
        ${whereSql}
        GROUP BY a.faculty_unit_id`,
      args,
    );
    const facMap = new Map<string, any>(facAggRows.map((r: any) => [String(r.facultyId), r]));

    const faculties = await this.ds.query(
      `SELECT u.id, u.code, u.name FROM units u WHERE ${facWhere.join(' AND ')} ORDER BY u.name ASC`,
      facArgs,
    );

    const byFaculty: HonorFacultyStatRow[] = faculties.map((u: any) => {
      const m = facMap.get(String(u.id));
      const reg = Number(m?.registered ?? 0);
      const comp = Number(m?.completed ?? 0);
      const app = Number(m?.approved ?? 0);
      return {
        facultyId: u.id,
        facultyCode: u.code,
        facultyName: u.name,
        registered: reg,
        completed: comp,
        pendingReview: Number(m?.pendingReview ?? 0),
        needsInfo: Number(m?.needsInfo ?? 0),
        approved: app,
        rejected: Number(m?.rejected ?? 0),
        passRate: calcPassRate(app, comp),
      };
    });

    // 3. So luong theo tung danh hieu
    const titleRows = await this.ds.query(
      `SELECT t.id AS titleId, t.code AS titleCode, t.name AS titleName,
              ay.id AS academicYearId, ay.name AS academicYearName,
              COUNT(a.id) AS registered,
              SUM(CASE WHEN a.status <> 'DRAFT' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN a.status = 'APPROVED' THEN 1 ELSE 0 END) AS approved,
              SUM(CASE WHEN a.status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected,
              SUM(CASE WHEN a.status = 'NEEDS_INFO' THEN 1 ELSE 0 END) AS needsInfo
         FROM honor_applications a
         JOIN honor_titles t ON t.id = a.title_id
         JOIN academic_years ay ON ay.id = t.academic_year_id
        ${whereSql}
        GROUP BY t.id, t.code, t.name, ay.id, ay.name, ay.start_date
        ORDER BY ay.start_date DESC, t.name ASC`,
      args,
    );

    const byTitle: HonorTitleStatRow[] = titleRows.map((r: any) => {
      const comp = Number(r.completed ?? 0);
      const app = Number(r.approved ?? 0);
      return {
        titleId: r.titleId,
        titleCode: r.titleCode,
        titleName: r.titleName,
        academicYearId: r.academicYearId,
        academicYearName: r.academicYearName,
        registered: Number(r.registered ?? 0),
        completed: comp,
        approved: app,
        rejected: Number(r.rejected ?? 0),
        needsInfo: Number(r.needsInfo ?? 0),
        passRate: calcPassRate(app, comp),
      };
    });

    // 4. Xu huong qua cac nam hoc (bo loc nam hoc de bieu do duong luon hien thi da nam)
    const trendWhere: string[] = [];
    const trendArgs: unknown[] = [];
    if (visibleUnits) {
      trendWhere.push(`a.faculty_unit_id IN (${visibleUnits.map(() => '?').join(',') || "''"})`);
      trendArgs.push(...visibleUnits);
    }
    if (q.facultyUnitId) {
      trendWhere.push('a.faculty_unit_id = ?');
      trendArgs.push(q.facultyUnitId);
    }
    if (q.className?.trim()) {
      trendWhere.push('a.class_name = ?');
      trendArgs.push(q.className.trim());
    }
    if (q.status) {
      trendWhere.push('a.status = ?');
      trendArgs.push(q.status);
    }
    if (q.titleId) {
      const [selectedTitle] = await this.ds.query('SELECT code FROM honor_titles WHERE id = ? LIMIT 1', [q.titleId]);
      if (selectedTitle?.code) {
        trendWhere.push('t.code = ?');
        trendArgs.push(selectedTitle.code);
      } else {
        trendWhere.push('a.title_id = ?');
        trendArgs.push(q.titleId);
      }
    }

    const yearRows = await this.ds.query(
      `SELECT ay.id AS academicYearId, ay.name AS academicYearName,
              COUNT(a.id) AS registered,
              SUM(CASE WHEN a.status <> 'DRAFT' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN a.status = 'APPROVED' THEN 1 ELSE 0 END) AS approved,
              SUM(CASE WHEN a.status = 'REJECTED' THEN 1 ELSE 0 END) AS rejected,
              SUM(CASE WHEN a.status = 'NEEDS_INFO' THEN 1 ELSE 0 END) AS needsInfo
         FROM academic_years ay
         LEFT JOIN honor_titles t ON t.academic_year_id = ay.id
         LEFT JOIN honor_applications a ON a.title_id = t.id
           ${trendWhere.length ? `AND ${trendWhere.join(' AND ')}` : ''}
        GROUP BY ay.id, ay.name, ay.start_date
        ORDER BY ay.start_date ASC, ay.name ASC`,
      trendArgs,
    );

    const byYear: HonorYearTrendRow[] = yearRows.map((r: any) => {
      const comp = Number(r.completed ?? 0);
      const app = Number(r.approved ?? 0);
      return {
        academicYearId: r.academicYearId,
        academicYearName: r.academicYearName,
        registered: Number(r.registered ?? 0),
        completed: comp,
        approved: app,
        rejected: Number(r.rejected ?? 0),
        needsInfo: Number(r.needsInfo ?? 0),
        passRate: calcPassRate(app, comp),
      };
    });

    return { kpi, byStatus, byFaculty, byTitle, byYear };
  }
}
