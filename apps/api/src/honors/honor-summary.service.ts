// CN 3: Tong hop danh sach tuyen duong danh hieu & Xuat Excel 5 Sheet dong
// [BM] Pham vi don vi kiem tra qua UnitScopeService; chi doc luot diem danh DA DUYET; chong formula injection Excel.
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import * as ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CurrentUser } from '../common/current-user';
import { Err } from '../common/errors';
import { escapeLike } from '../common/sql';
import { UnitScopeService } from '../common/unit-scope.service';
import { safeCell } from '../reports/reports.service';
import { HonorApplicationStatus, HonorCriterionStatus } from './entities';
import {
  HonorApplicationPreview,
  HonorBucket,
  HonorBucketCounts,
  HonorMetaQuery,
  HonorMetaResponse,
  HonorReferenceInfo,
  HonorSummaryItem,
  HonorSummaryQuery,
  HonorSummaryResponse,
} from './honors-reports.dto';

const EXPORT_MAX_ROWS = 20_000;

const FRAUD_FLAG_CODES = [
  'DUPLICATE_MSSV',
  'DEVICE_MULTI_MSSV',
  'MSSV_MULTI_DEVICE',
  'BURST_SAME_FINGERPRINT',
  'GPS_OUTSIDE',
];

const APP_STATUS_VN: Record<HonorApplicationStatus, string> = {
  DRAFT: 'Nháp',
  SUBMITTED: 'Chờ Khoa rà soát',
  FACULTY_REVIEWED: 'Chờ Đoàn trường duyệt',
  NEEDS_INFO: 'Cần bổ sung',
  APPROVED: 'Đạt danh hiệu',
  REJECTED: 'Chưa đạt',
};

const CRITERION_STATUS_VN: Record<HonorCriterionStatus, string> = {
  PENDING: 'Chờ xét',
  PASSED: 'Đạt',
  FAILED: 'Chưa đạt',
  NEEDS_INFO: 'Bổ sung',
};

export function calcPassRate(approved: number, completed: number): number | null {
  if (completed <= 0) return null;
  return Math.round((approved / completed) * 1000) / 10;
}

interface FilterSql {
  whereNoBucket: string;
  argsNoBucket: unknown[];
  whereFull: string;
  argsFull: unknown[];
  visibleUnits: string[] | null;
}

@Injectable()
export class HonorSummaryService {
  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly scope: UnitScopeService,
    private readonly audit: AuditService,
  ) {}

  // Du lieu danh muc cho bo loc CN 3 & CN 5 (nam hoc, danh hieu, khoa trong pham vi, lop)
  async meta(actor: CurrentUser, q: HonorMetaQuery): Promise<HonorMetaResponse> {
    const visibleUnits = await this.scope.visibleUnitIds(actor);

    const years = await this.ds.query(
      'SELECT id, name, locked_at AS lockedAt FROM academic_years ORDER BY start_date DESC, name DESC',
    );

    const titleArgs: unknown[] = [];
    const titleWhere = q.academicYearId ? 'WHERE academic_year_id = ?' : '';
    if (q.academicYearId) titleArgs.push(q.academicYearId);
    const titles = await this.ds.query(
      `SELECT id, academic_year_id AS academicYearId, code, name, locked_at AS lockedAt
         FROM honor_titles ${titleWhere} ORDER BY name ASC`,
      titleArgs,
    );

    const facWhere = ["type = 'FACULTY'", 'is_active = 1'];
    const facArgs: unknown[] = [];
    if (visibleUnits) {
      facWhere.push(`id IN (${visibleUnits.map(() => '?').join(',') || "''"})`);
      facArgs.push(...visibleUnits);
    }
    const faculties = await this.ds.query(
      `SELECT id, code, name FROM units WHERE ${facWhere.join(' AND ')} ORDER BY name ASC`,
      facArgs,
    );

    const clsWhere: string[] = [];
    const clsArgs: unknown[] = [];
    if (visibleUnits) {
      clsWhere.push(`a.faculty_unit_id IN (${visibleUnits.map(() => '?').join(',') || "''"})`);
      clsArgs.push(...visibleUnits);
    }
    if (q.academicYearId) {
      clsWhere.push('t.academic_year_id = ?');
      clsArgs.push(q.academicYearId);
    }
    const clsRows = await this.ds.query(
      `SELECT DISTINCT a.class_name AS className
         FROM honor_applications a
         JOIN honor_titles t ON t.id = a.title_id
        ${clsWhere.length ? `WHERE ${clsWhere.join(' AND ')}` : ''}
        ORDER BY a.class_name ASC`,
      clsArgs,
    );

    return {
      academicYears: years.map((y: any) => ({
        id: y.id,
        name: y.name,
        lockedAt: y.lockedAt ? new Date(y.lockedAt).toISOString() : null,
      })),
      titles: titles.map((t: any) => ({
        id: t.id,
        academicYearId: t.academicYearId,
        code: t.code,
        name: t.name,
        lockedAt: t.lockedAt ? new Date(t.lockedAt).toISOString() : null,
      })),
      faculties,
      classes: clsRows.map((r: any) => String(r.className)).filter(Boolean),
    };
  }

  // Danh sach tong hop phan trang + dem so luong 6 nhom trang thai
  async list(actor: CurrentUser, q: HonorSummaryQuery): Promise<HonorSummaryResponse> {
    const f = await this.buildFilters(actor, q);

    const [countRow] = await this.ds.query(
      `SELECT
         COUNT(*) AS allCount,
         SUM(CASE WHEN a.status <> 'DRAFT' THEN 1 ELSE 0 END) AS completedCount,
         SUM(CASE WHEN a.status IN ('SUBMITTED', 'FACULTY_REVIEWED') THEN 1 ELSE 0 END) AS pendingReviewCount,
         SUM(CASE WHEN a.status = 'NEEDS_INFO' THEN 1 ELSE 0 END) AS needsInfoCount,
         SUM(CASE WHEN a.status = 'APPROVED' THEN 1 ELSE 0 END) AS approvedCount,
         SUM(CASE WHEN a.status = 'REJECTED' THEN 1 ELSE 0 END) AS rejectedCount,
         SUM(CASE WHEN a.status = 'DRAFT' THEN 1 ELSE 0 END) AS draftCount
       FROM honor_applications a
       JOIN honor_profiles p ON p.id = a.profile_id
       JOIN honor_titles t ON t.id = a.title_id
       ${f.whereNoBucket}`,
      f.argsNoBucket,
    );

    const counts: HonorBucketCounts = {
      all: Number(countRow?.allCount ?? 0),
      completed: Number(countRow?.completedCount ?? 0),
      pendingReview: Number(countRow?.pendingReviewCount ?? 0),
      needsInfo: Number(countRow?.needsInfoCount ?? 0),
      approved: Number(countRow?.approvedCount ?? 0),
      rejected: Number(countRow?.rejectedCount ?? 0),
      draft: Number(countRow?.draftCount ?? 0),
    };

    const [totalRow] = await this.ds.query(
      `SELECT COUNT(*) AS n
         FROM honor_applications a
         JOIN honor_profiles p ON p.id = a.profile_id
         JOIN honor_titles t ON t.id = a.title_id
        ${f.whereFull}`,
      f.argsFull,
    );
    const total = Number(totalRow?.n ?? 0);

    const offset = (q.page - 1) * q.limit;
    const rows = await this.fetchApplicationRows(f.whereFull, f.argsFull, q.limit, offset);
    const items = await this.hydrateSummaryItems(rows);

    return { items, total, page: q.page, limit: q.limit, counts };
  }

  // Xem nhanh chi tiet 1 ho so tu danh sach tong hop (chi doc, kiem tra pham vi don vi)
  async preview(actor: CurrentUser, id: string): Promise<HonorApplicationPreview> {
    const visibleUnits = await this.scope.visibleUnitIds(actor);
    const whereParts = ['a.id = ?'];
    const args: unknown[] = [id];
    if (visibleUnits) {
      whereParts.push(`a.faculty_unit_id IN (${visibleUnits.map(() => '?').join(',') || "''"})`);
      args.push(...visibleUnits);
    }

    const rows = await this.fetchApplicationRows(`WHERE ${whereParts.join(' AND ')}`, args, 1, 0);
    if (rows.length === 0) throw Err.notFound('hồ sơ tuyên dương');

    const [item] = await this.hydrateSummaryItems(rows);

    const critRows = await this.ds.query(
      `SELECT
         c.id AS criterionId, c.sort_order AS sortOrder, c.name, c.is_required AS isRequired, c.is_hard AS isHard,
         e.content, e.achieved_period AS achievedPeriod, e.confirming_unit AS confirmingUnit, e.note,
         COALESCE(e.review_status, 'PENDING') AS reviewStatus, e.review_note AS reviewNote
       FROM honor_criteria c
       LEFT JOIN honor_criterion_entries e ON e.criterion_id = c.id AND e.application_id = ?
       WHERE c.title_id = ?
       ORDER BY c.sort_order ASC, c.name ASC`,
      [id, item.title.id],
    );

    return {
      ...item,
      criteria: critRows.map((r: any) => ({
        criterionId: r.criterionId,
        sortOrder: Number(r.sortOrder),
        name: r.name,
        isRequired: Boolean(r.isRequired),
        isHard: Boolean(r.isHard),
        content: r.content ?? null,
        achievedPeriod: r.achievedPeriod ?? null,
        confirmingUnit: r.confirmingUnit ?? null,
        note: r.note ?? null,
        reviewStatus: (r.reviewStatus ?? 'PENDING') as HonorCriterionStatus,
        reviewNote: r.reviewNote ?? null,
      })),
    };
  }

  // Xuat Excel 5 Sheet dong (CN 3) - ghi nhat ky thao tac AuditService
  async exportXlsx(actor: CurrentUser, q: HonorSummaryQuery): Promise<Buffer> {
    const f = await this.buildFilters(actor, q);
    const rows = await this.fetchApplicationRows(f.whereFull, f.argsFull, EXPORT_MAX_ROWS, 0);
    const items = await this.hydrateSummaryItems(rows);

    // Neu loc theo 1 danh hieu cu the -> sinh cot tieu chi dong cho Sheet 1
    let criteriaDefs: Array<{ id: string; name: string; isHard: boolean }> = [];
    const entryMap = new Map<string, Map<string, HonorCriterionStatus>>();

    if (q.titleId) {
      const cRows = await this.ds.query(
        'SELECT id, name, is_hard AS isHard FROM honor_criteria WHERE title_id = ? ORDER BY sort_order ASC, name ASC',
        [q.titleId],
      );
      criteriaDefs = cRows.map((c: any) => ({ id: c.id, name: c.name, isHard: Boolean(c.isHard) }));

      if (items.length > 0 && criteriaDefs.length > 0) {
        const appIds = items.map((i) => i.id);
        const eRows = await this.ds.query(
          `SELECT application_id AS appId, criterion_id AS criterionId, review_status AS reviewStatus
             FROM honor_criterion_entries
            WHERE application_id IN (${appIds.map(() => '?').join(',')})`,
          appIds,
        );
        for (const er of eRows) {
          let m = entryMap.get(er.appId);
          if (!m) {
            m = new Map();
            entryMap.set(er.appId, m);
          }
          m.set(er.criterionId, er.reviewStatus as HonorCriterionStatus);
        }
      }
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Đoàn - Hội TDC';
    wb.created = new Date();

    // ----- Sheet 1: Tong hop -----
    const ws1 = wb.addWorksheet('Tổng hợp');
    const baseCols: Partial<ExcelJS.Column>[] = [
      { header: 'STT', key: 'stt', width: 7 },
      { header: 'Họ tên', key: 'fullName', width: 28 },
      { header: 'MSSV', key: 'mssv', width: 16 },
      { header: 'Lớp', key: 'className', width: 14 },
      { header: 'Đoàn – Hội khoa', key: 'faculty', width: 30 },
    ];
    if (criteriaDefs.length > 0) {
      for (const c of criteriaDefs) {
        baseCols.push({
          header: `${c.isHard ? '[Cứng] ' : ''}${c.name}`,
          key: `crit_${c.id}`,
          width: 20,
        });
      }
    } else {
      baseCols.push(
        { header: 'Năm học', key: 'year', width: 14 },
        { header: 'Danh hiệu', key: 'title', width: 28 },
        { header: 'Tiến độ tiêu chí', key: 'progress', width: 18 },
      );
    }
    baseCols.push(
      { header: 'Kết quả', key: 'status', width: 22 },
      { header: 'ĐRL (tham chiếu)', key: 'drl', width: 16 },
    );
    ws1.columns = baseCols;

    items.forEach((item, idx) => {
      const rowData: Record<string, unknown> = {
        stt: idx + 1,
        fullName: safeCell(item.fullName),
        mssv: safeCell(item.mssv),
        className: safeCell(item.className),
        faculty: safeCell(item.faculty.name),
        status: APP_STATUS_VN[item.status],
        drl: item.reference.totalDrl,
      };
      if (criteriaDefs.length > 0) {
        const appEntries = entryMap.get(item.id);
        for (const c of criteriaDefs) {
          const st = appEntries?.get(c.id) ?? 'PENDING';
          rowData[`crit_${c.id}`] = CRITERION_STATUS_VN[st];
        }
      } else {
        rowData.year = safeCell(item.academicYear.name);
        rowData.title = safeCell(item.title.name);
        rowData.progress = `${item.criteriaSummary.passed}/${item.criteriaSummary.total} Đạt`;
      }
      ws1.addRow(rowData);
    });
    this.styleHeader(ws1);

    // ----- Sheet 2: Dat danh hieu -----
    const ws2 = wb.addWorksheet('Đạt danh hiệu');
    ws2.columns = [
      { header: 'STT', key: 'stt', width: 7 },
      { header: 'Họ tên', key: 'fullName', width: 28 },
      { header: 'MSSV', key: 'mssv', width: 16 },
      { header: 'Lớp', key: 'className', width: 14 },
      { header: 'Đoàn – Hội khoa', key: 'faculty', width: 30 },
      { header: 'Năm học', key: 'year', width: 14 },
      { header: 'Danh hiệu', key: 'title', width: 28 },
      { header: 'Ngày duyệt', key: 'reviewedAt', width: 18 },
      { header: 'Nội dung chọn vinh danh', key: 'highlight', width: 42 },
    ];
    const approvedItems = items.filter((i) => i.status === 'APPROVED');
    approvedItems.forEach((item, idx) => {
      ws2.addRow({
        stt: idx + 1,
        fullName: safeCell(item.fullName),
        mssv: safeCell(item.mssv),
        className: safeCell(item.className),
        faculty: safeCell(item.faculty.name),
        year: safeCell(item.academicYear.name),
        title: safeCell(item.title.name),
        reviewedAt: item.reviewedAt ? item.reviewedAt.slice(0, 10) : '',
        highlight: safeCell(item.honorHighlight ?? ''),
      });
    });
    this.styleHeader(ws2);

    // ----- Sheet 3: Chua hoan thien -----
    const ws3 = wb.addWorksheet('Chưa hoàn thiện');
    ws3.columns = [
      { header: 'STT', key: 'stt', width: 7 },
      { header: 'Họ tên', key: 'fullName', width: 28 },
      { header: 'MSSV', key: 'mssv', width: 16 },
      { header: 'Lớp', key: 'className', width: 14 },
      { header: 'Đoàn – Hội khoa', key: 'faculty', width: 30 },
      { header: 'Danh hiệu', key: 'title', width: 28 },
      { header: 'Trạng thái', key: 'status', width: 22 },
      { header: 'Tiêu chí Đạt/Tổng', key: 'progress', width: 18 },
      { header: 'Ghi chú / Yêu cầu bổ sung', key: 'note', width: 40 },
    ];
    const unfinished = items.filter((i) => i.status !== 'APPROVED' && i.status !== 'REJECTED');
    unfinished.forEach((item, idx) => {
      ws3.addRow({
        stt: idx + 1,
        fullName: safeCell(item.fullName),
        mssv: safeCell(item.mssv),
        className: safeCell(item.className),
        faculty: safeCell(item.faculty.name),
        title: safeCell(item.title.name),
        status: APP_STATUS_VN[item.status],
        progress: `${item.criteriaSummary.passed}/${item.criteriaSummary.total}`,
        note: safeCell(item.decisionNote ?? ''),
      });
    });
    this.styleHeader(ws3);

    // ----- Sheet 4: Thong ke theo khoa (luon du cac khoa hoat dong trong pham vi) -----
    const ws4 = wb.addWorksheet('Thống kê theo khoa');
    ws4.columns = [
      { header: 'Đơn vị (Đoàn – Hội khoa)', key: 'faculty', width: 34 },
      { header: 'Đăng ký', key: 'registered', width: 12 },
      { header: 'Đã hoàn thiện', key: 'completed', width: 15 },
      { header: 'Đạt', key: 'approved', width: 10 },
      { header: 'Chưa đạt', key: 'rejected', width: 12 },
      { header: 'Cần bổ sung', key: 'needsInfo', width: 14 },
      { header: 'Chờ xét', key: 'pendingReview', width: 12 },
      { header: 'Tỷ lệ đạt (%)', key: 'passRate', width: 15 },
    ];
    const facWhere = ["type = 'FACULTY'", 'is_active = 1'];
    const facArgs: unknown[] = [];
    if (f.visibleUnits) {
      facWhere.push(`id IN (${f.visibleUnits.map(() => '?').join(',') || "''"})`);
      facArgs.push(...f.visibleUnits);
    }
    if (q.facultyUnitId) {
      facWhere.push('id = ?');
      facArgs.push(q.facultyUnitId);
    }
    const faculties: Array<{ id: string; name: string }> = await this.ds.query(
      `SELECT id, name FROM units WHERE ${facWhere.join(' AND ')} ORDER BY name ASC`,
      facArgs,
    );
    const byFac = new Map<
      string,
      { registered: number; completed: number; approved: number; rejected: number; needsInfo: number; pendingReview: number }
    >();
    for (const fac of faculties) {
      byFac.set(fac.id, { registered: 0, completed: 0, approved: 0, rejected: 0, needsInfo: 0, pendingReview: 0 });
    }
    for (const item of items) {
      const agg = byFac.get(item.faculty.id) ?? {
        registered: 0,
        completed: 0,
        approved: 0,
        rejected: 0,
        needsInfo: 0,
        pendingReview: 0,
      };
      agg.registered += 1;
      if (item.status !== 'DRAFT') agg.completed += 1;
      if (item.status === 'APPROVED') agg.approved += 1;
      else if (item.status === 'REJECTED') agg.rejected += 1;
      else if (item.status === 'NEEDS_INFO') agg.needsInfo += 1;
      else if (item.status === 'SUBMITTED' || item.status === 'FACULTY_REVIEWED') agg.pendingReview += 1;
      byFac.set(item.faculty.id, agg);
    }
    for (const fac of faculties) {
      const agg = byFac.get(fac.id)!;
      const rate = calcPassRate(agg.approved, agg.completed);
      ws4.addRow({
        faculty: safeCell(fac.name),
        registered: agg.registered,
        completed: agg.completed,
        approved: agg.approved,
        rejected: agg.rejected,
        needsInfo: agg.needsInfo,
        pendingReview: agg.pendingReview,
        passRate: rate === null ? '—' : `${rate}%`,
      });
    }
    this.styleHeader(ws4);

    // ----- Sheet 5: Noi dung vinh danh -----
    const ws5 = wb.addWorksheet('Nội dung vinh danh');
    ws5.columns = [
      { header: 'STT', key: 'stt', width: 7 },
      { header: 'Họ tên', key: 'fullName', width: 28 },
      { header: 'MSSV', key: 'mssv', width: 16 },
      { header: 'Lớp', key: 'className', width: 14 },
      { header: 'Đoàn – Hội khoa', key: 'faculty', width: 30 },
      { header: 'Năm học', key: 'year', width: 14 },
      { header: 'Danh hiệu', key: 'title', width: 28 },
      { header: 'Nội dung chọn vinh danh', key: 'highlight', width: 55 },
    ];
    approvedItems.forEach((item, idx) => {
      ws5.addRow({
        stt: idx + 1,
        fullName: safeCell(item.fullName),
        mssv: safeCell(item.mssv),
        className: safeCell(item.className),
        faculty: safeCell(item.faculty.name),
        year: safeCell(item.academicYear.name),
        title: safeCell(item.title.name),
        highlight: safeCell(item.honorHighlight ?? ''),
      });
    });
    this.styleHeader(ws5);

    // [BM] ghi nhat ky khi xuat du lieu sinh vien hang loat
    await this.audit.log(actor, 'HONOR_EXPORT', 'honor_application', null, {
      after: {
        academicYearId: q.academicYearId ?? null,
        titleId: q.titleId ?? null,
        facultyUnitId: q.facultyUnitId ?? null,
        className: q.className ?? null,
        status: q.status ?? null,
        bucket: q.bucket ?? null,
        rowCount: items.length,
      },
    });

    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  // ---------- noi bo ----------

  private styleHeader(ws: ExcelJS.Worksheet): void {
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }

  private async buildFilters(actor: CurrentUser, q: HonorSummaryQuery): Promise<FilterSql> {
    const visibleUnits = await this.scope.visibleUnitIds(actor);
    if (q.facultyUnitId && visibleUnits && !visibleUnits.includes(q.facultyUnitId)) {
      throw Err.notFound('khoa');
    }

    const baseWhere: string[] = [];
    const baseArgs: unknown[] = [];
    if (visibleUnits) {
      baseWhere.push(`a.faculty_unit_id IN (${visibleUnits.map(() => '?').join(',') || "''"})`);
      baseArgs.push(...visibleUnits);
    }
    if (q.academicYearId) {
      baseWhere.push('t.academic_year_id = ?');
      baseArgs.push(q.academicYearId);
    }
    if (q.titleId) {
      baseWhere.push('a.title_id = ?');
      baseArgs.push(q.titleId);
    }
    if (q.facultyUnitId) {
      baseWhere.push('a.faculty_unit_id = ?');
      baseArgs.push(q.facultyUnitId);
    }
    if (q.className?.trim()) {
      baseWhere.push('a.class_name = ?');
      baseArgs.push(q.className.trim());
    }
    if (q.q?.trim()) {
      const pat = `%${escapeLike(q.q.trim())}%`;
      baseWhere.push("(p.mssv LIKE ? ESCAPE '\\\\' OR p.full_name LIKE ? ESCAPE '\\\\' OR a.class_name LIKE ? ESCAPE '\\\\')");
      baseArgs.push(pat, pat, pat);
    }

    const fullWhere = [...baseWhere];
    const fullArgs = [...baseArgs];
    if (q.status) {
      fullWhere.push('a.status = ?');
      fullArgs.push(q.status);
    } else if (q.bucket && q.bucket !== 'ALL') {
      this.pushBucketCondition(q.bucket, fullWhere);
    }

    return {
      whereNoBucket: baseWhere.length ? `WHERE ${baseWhere.join(' AND ')}` : '',
      argsNoBucket: baseArgs,
      whereFull: fullWhere.length ? `WHERE ${fullWhere.join(' AND ')}` : '',
      argsFull: fullArgs,
      visibleUnits,
    };
  }

  private pushBucketCondition(bucket: HonorBucket, where: string[]): void {
    switch (bucket) {
      case 'COMPLETED':
        where.push("a.status <> 'DRAFT'");
        break;
      case 'PENDING_REVIEW':
        where.push("a.status IN ('SUBMITTED', 'FACULTY_REVIEWED')");
        break;
      case 'NEEDS_INFO':
        where.push("a.status = 'NEEDS_INFO'");
        break;
      case 'APPROVED':
        where.push("a.status = 'APPROVED'");
        break;
      case 'REJECTED':
        where.push("a.status = 'REJECTED'");
        break;
      default:
        break;
    }
  }

  private async fetchApplicationRows(whereSql: string, args: unknown[], limit: number, offset: number): Promise<any[]> {
    return this.ds.query(
      `SELECT
         a.id, p.mssv, p.full_name AS fullName, a.class_name AS className,
         u.id AS facultyId, u.code AS facultyCode, u.name AS facultyName,
         ay.id AS yearId, ay.name AS yearName,
         t.id AS titleId, t.code AS titleCode, t.name AS titleName, t.locked_at AS titleLockedAt,
         a.status, a.honor_highlight AS honorHighlight, a.decision_note AS decisionNote,
         a.submitted_at AS submittedAt, a.reviewed_at AS reviewedAt,
         (SELECT COUNT(*) FROM honor_criteria hc WHERE hc.title_id = a.title_id) AS totalCriteria,
         (SELECT COUNT(*) FROM honor_criterion_entries e WHERE e.application_id = a.id AND e.review_status = 'PASSED') AS passedCriteria,
         (SELECT COUNT(*) FROM honor_criterion_entries e WHERE e.application_id = a.id AND e.review_status = 'FAILED') AS failedCriteria,
         (SELECT COUNT(*) FROM honor_criterion_entries e WHERE e.application_id = a.id AND e.review_status = 'NEEDS_INFO') AS needsInfoCriteria
       FROM honor_applications a
       JOIN honor_profiles p ON p.id = a.profile_id
       JOIN units u ON u.id = a.faculty_unit_id
       JOIN honor_titles t ON t.id = a.title_id
       JOIN academic_years ay ON ay.id = t.academic_year_id
       ${whereSql}
       ORDER BY ay.start_date DESC, FIELD(a.status, 'APPROVED', 'FACULTY_REVIEWED', 'SUBMITTED', 'NEEDS_INFO', 'DRAFT', 'REJECTED'), p.mssv ASC
       LIMIT ? OFFSET ?`,
      [...args, limit, offset],
    );
  }

  // Bo sung du lieu tham chieu chi-doc tu attendances da duyet & attendance_flags
  private async hydrateSummaryItems(rows: any[]): Promise<HonorSummaryItem[]> {
    if (rows.length === 0) return [];
    const mssvList = [...new Set(rows.map((r) => String(r.mssv)))];
    const refMap = await this.loadStudentReferences(mssvList);

    return rows.map((r) => {
      const totalC = Number(r.totalCriteria ?? 0);
      const passedC = Number(r.passedCriteria ?? 0);
      const failedC = Number(r.failedCriteria ?? 0);
      const needsInfoC = Number(r.needsInfoCriteria ?? 0);
      const pendingC = Math.max(0, totalC - passedC - failedC - needsInfoC);

      return {
        id: r.id,
        mssv: r.mssv,
        fullName: r.fullName,
        className: r.className,
        faculty: { id: r.facultyId, code: r.facultyCode, name: r.facultyName },
        academicYear: { id: r.yearId, name: r.yearName },
        title: {
          id: r.titleId,
          code: r.titleCode,
          name: r.titleName,
          lockedAt: r.titleLockedAt ? new Date(r.titleLockedAt).toISOString() : null,
        },
        status: r.status as HonorApplicationStatus,
        honorHighlight: r.honorHighlight ?? null,
        decisionNote: r.decisionNote ?? null,
        submittedAt: r.submittedAt ? new Date(r.submittedAt).toISOString() : null,
        reviewedAt: r.reviewedAt ? new Date(r.reviewedAt).toISOString() : null,
        criteriaSummary: {
          total: totalC,
          passed: passedC,
          failed: failedC,
          needsInfo: needsInfoC,
          pending: pendingC,
        },
        reference: refMap.get(String(r.mssv)) ?? { approvedAttendanceCount: 0, totalDrl: 0, hasFraudFlag: false },
      };
    });
  }

  // [NV] Chi tinh luot diem danh DA DUYET (review_status = 'APPROVED' AND voided_at IS NULL) va co gian lan neu co
  private async loadStudentReferences(mssvList: string[]): Promise<Map<string, HonorReferenceInfo>> {
    const map = new Map<string, HonorReferenceInfo>();
    if (mssvList.length === 0) return map;

    const ph = mssvList.map(() => '?').join(',');
    const attRows = await this.ds.query(
      `SELECT COALESCE(s.merged_into, a.mssv) AS canon,
              COUNT(*) AS approvedCount,
              COALESCE(SUM(a.drl_awarded), 0) AS totalDrl
         FROM attendances a
         LEFT JOIN students s ON s.mssv = a.mssv
        WHERE a.review_status = 'APPROVED'
          AND a.voided_at IS NULL
          AND COALESCE(s.merged_into, a.mssv) IN (${ph})
        GROUP BY canon`,
      mssvList,
    );

    for (const r of attRows) {
      map.set(String(r.canon), {
        approvedAttendanceCount: Number(r.approvedCount ?? 0),
        totalDrl: Number(r.totalDrl ?? 0),
        hasFraudFlag: false,
      });
    }

    const flagPh = FRAUD_FLAG_CODES.map(() => '?').join(',');
    const flagRows = await this.ds.query(
      `SELECT DISTINCT COALESCE(s.merged_into, a.mssv) AS canon
         FROM attendance_flags f
         JOIN attendances a ON a.id = f.attendance_id
         LEFT JOIN students s ON s.mssv = a.mssv
        WHERE a.voided_at IS NULL
          AND f.code IN (${flagPh})
          AND COALESCE(s.merged_into, a.mssv) IN (${ph})`,
      [...FRAUD_FLAG_CODES, ...mssvList],
    );

    for (const r of flagRows) {
      const key = String(r.canon);
      const cur = map.get(key) ?? { approvedAttendanceCount: 0, totalDrl: 0, hasFraudFlag: false };
      cur.hasFraudFlag = true;
      map.set(key, cur);
    }

    return map;
  }
}
