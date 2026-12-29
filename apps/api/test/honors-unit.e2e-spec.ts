// Unit test khong phu thuoc DB cho CN 3 (HonorSummaryService) & CN 5 (HonorStatsService)
import * as ExcelJS from 'exceljs';
import type { CurrentUser } from '../src/common/current-user';
import { HonorStatsService } from '../src/honors/honor-stats.service';
import { calcPassRate, HonorSummaryService } from '../src/honors/honor-summary.service';

const ADMIN: CurrentUser = {
  id: 'u-admin',
  email: 'admin@tdc.edu.vn',
  role: 'SCHOOL_ADMIN',
  unitId: 'u-dtn',
  mustChangePassword: false,
  ip: '127.0.0.1',
};

const MGR_CNTT: CurrentUser = {
  id: 'u-cntt',
  email: 'cntt@tdc.edu.vn',
  role: 'FACULTY_MANAGER',
  unitId: 'u-fac-cntt',
  mustChangePassword: false,
  ip: '127.0.0.1',
};

describe('Honors CN 3 & CN 5 services (unit)', () => {
  it('calcPassRate tinh chinh xac va tra null khi chua co ho so hoan thien', () => {
    expect(calcPassRate(0, 0)).toBeNull();
    expect(calcPassRate(2, 3)).toBe(66.7);
    expect(calcPassRate(5, 5)).toBe(100);
  });

  it('FACULTY_MANAGER bi chan 404 khi truy van khoa ngoai pham vi', async () => {
    const ds = { query: jest.fn() } as any;
    const scope = { visibleUnitIds: jest.fn().mockResolvedValue(['u-fac-cntt']) } as any;
    const audit = { log: jest.fn() } as any;

    const summary = new HonorSummaryService(ds, scope, audit);
    const stats = new HonorStatsService(ds, scope);

    await expect(
      summary.list(MGR_CNTT, { page: 1, limit: 20, facultyUnitId: 'u-fac-other' }),
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      stats.stats(MGR_CNTT, { facultyUnitId: 'u-fac-other' }),
    ).rejects.toMatchObject({ status: 404 });
    expect(ds.query).not.toHaveBeenCalled();
  });

  it('exportXlsx sinh du 5 Sheet dong (chon 1 danh hieu), chong formula injection va ghi audit log', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM honor_applications a') && sql.includes('ORDER BY ay.start_date')) {
        return [
          {
            id: 'app-1',
            mssv: '24001IT0001',
            fullName: '=HYPERLINK("http://evil","Nguyen Van A")',
            className: 'CD24TT1',
            facultyId: 'f-cntt',
            facultyCode: 'CNTT',
            facultyName: 'Khoa Công nghệ thông tin',
            yearId: 'y-2526',
            yearName: '2025-2026',
            titleId: 't-sv5t',
            titleCode: 'SV5T',
            titleName: 'Sinh viên 5 tốt',
            titleLockedAt: null,
            status: 'APPROVED',
            honorHighlight: '+Giải nhất Olympic Tin học',
            decisionNote: null,
            submittedAt: new Date('2026-05-01T00:00:00Z'),
            reviewedAt: new Date('2026-05-10T00:00:00Z'),
            totalCriteria: 2,
            passedCriteria: 2,
            failedCriteria: 0,
            needsInfoCriteria: 0,
          },
          {
            id: 'app-2',
            mssv: '24001IT0002',
            fullName: 'Trần Thị B',
            className: 'CD24TT2',
            facultyId: 'f-cntt',
            facultyCode: 'CNTT',
            facultyName: 'Khoa Công nghệ thông tin',
            yearId: 'y-2526',
            yearName: '2025-2026',
            titleId: 't-sv5t',
            titleCode: 'SV5T',
            titleName: 'Sinh viên 5 tốt',
            titleLockedAt: null,
            status: 'NEEDS_INFO',
            honorHighlight: null,
            decisionNote: 'Thiếu giấy xác nhận tình nguyện',
            submittedAt: new Date('2026-05-02T00:00:00Z'),
            reviewedAt: null,
            totalCriteria: 2,
            passedCriteria: 1,
            failedCriteria: 0,
            needsInfoCriteria: 1,
          },
        ];
      }
      if (sql.includes('FROM attendances a')) {
        return [{ canon: '24001IT0001', approvedCount: 5, totalDrl: 25 }];
      }
      if (sql.includes('FROM attendance_flags')) {
        return [];
      }
      if (sql.includes('FROM honor_criteria WHERE title_id')) {
        return [
          { id: 'c1', name: 'Đạo đức tốt', isHard: 1 },
          { id: 'c2', name: 'Học tập tốt', isHard: 0 },
        ];
      }
      if (sql.includes('FROM honor_criterion_entries')) {
        return [
          { appId: 'app-1', criterionId: 'c1', reviewStatus: 'PASSED' },
          { appId: 'app-1', criterionId: 'c2', reviewStatus: 'PASSED' },
          { appId: 'app-2', criterionId: 'c1', reviewStatus: 'PASSED' },
          { appId: 'app-2', criterionId: 'c2', reviewStatus: 'NEEDS_INFO' },
        ];
      }
      if (sql.includes('FROM units WHERE')) {
        return [
          { id: 'f-cntt', name: 'Khoa Công nghệ thông tin' },
          { id: 'f-kt', name: 'Khoa Kinh tế' },
        ];
      }
      return [];
    });

    const ds = { query } as any;
    const scope = { visibleUnitIds: jest.fn().mockResolvedValue(null) } as any;
    const audit = { log: jest.fn().mockResolvedValue(undefined) } as any;

    const service = new HonorSummaryService(ds, scope, audit);
    const buf = await service.exportXlsx(ADMIN, { page: 1, limit: 20, titleId: 't-sv5t' });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as any);

    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Tổng hợp',
      'Đạt danh hiệu',
      'Chưa hoàn thiện',
      'Thống kê theo khoa',
      'Nội dung vinh danh',
    ]);

    const ws1 = wb.getWorksheet('Tổng hợp')!;
    const headers1 = (ws1.getRow(1).values as unknown[]).slice(1);
    expect(headers1).toContain('[Cứng] Đạo đức tốt');
    expect(headers1).toContain('Học tập tốt');
    expect(ws1.getRow(2).getCell(2).value).toBe('\'=HYPERLINK("http://evil","Nguyen Van A")');
    expect(ws1.getRow(2).getCell(6).value).toBe('Đạt');
    expect(ws1.getRow(3).getCell(7).value).toBe('Bổ sung');

    const ws2 = wb.getWorksheet('Đạt danh hiệu')!;
    expect(ws2.rowCount).toBe(2);

    const ws3 = wb.getWorksheet('Chưa hoàn thiện')!;
    expect(ws3.rowCount).toBe(2);

    const ws4 = wb.getWorksheet('Thống kê theo khoa')!;
    expect(ws4.rowCount).toBe(3);

    const ws5 = wb.getWorksheet('Nội dung vinh danh')!;
    expect(ws5.getRow(2).getCell(8).value).toBe("'+Giải nhất Olympic Tin học");

    expect(audit.log).toHaveBeenCalledWith(
      ADMIN,
      'HONOR_EXPORT',
      'honor_application',
      null,
      expect.objectContaining({ after: expect.objectContaining({ titleId: 't-sv5t', rowCount: 2 }) }),
    );
  });

  it('exportXlsx o che do Tat ca danh hieu hien cot Danh hieu & Tien do tieu chi', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM honor_applications a') && sql.includes('ORDER BY ay.start_date')) {
        return [
          {
            id: 'app-1',
            mssv: '24001IT0001',
            fullName: 'Nguyễn Văn An',
            className: 'CD24TT1',
            facultyId: 'f-cntt',
            facultyCode: 'CNTT',
            facultyName: 'Khoa Công nghệ thông tin',
            yearId: 'y-2526',
            yearName: '2025-2026',
            titleId: 't-sv5t',
            titleCode: 'SV5T',
            titleName: 'Sinh viên 5 tốt',
            titleLockedAt: null,
            status: 'APPROVED',
            honorHighlight: 'Nổi bật',
            decisionNote: null,
            submittedAt: null,
            reviewedAt: null,
            totalCriteria: 5,
            passedCriteria: 5,
            failedCriteria: 0,
            needsInfoCriteria: 0,
          },
        ];
      }
      if (sql.includes('FROM units WHERE')) return [{ id: 'f-cntt', name: 'Khoa Công nghệ thông tin' }];
      return [];
    });

    const service = new HonorSummaryService(
      { query } as any,
      { visibleUnitIds: jest.fn().mockResolvedValue(null) } as any,
      { log: jest.fn().mockResolvedValue(undefined) } as any,
    );
    const buf = await service.exportXlsx(ADMIN, { page: 1, limit: 20 });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as any);
    const ws1 = wb.getWorksheet('Tổng hợp')!;
    const headers1 = (ws1.getRow(1).values as unknown[]).slice(1);
    expect(headers1).toContain('Danh hiệu');
    expect(headers1).toContain('Tiến độ tiêu chí');
    expect(ws1.getRow(2).getCell(8).value).toBe('5/5 Đạt');
  });

  it('HonorStatsService tinh dung KPI, byFaculty (du khoa 0 ho so) va byYear', async () => {
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('GROUP BY a.status')) {
        return [
          { status: 'DRAFT', cnt: 1 },
          { status: 'SUBMITTED', cnt: 2 },
          { status: 'NEEDS_INFO', cnt: 1 },
          { status: 'APPROVED', cnt: 3 },
          { status: 'REJECTED', cnt: 1 },
        ];
      }
      if (sql.includes('GROUP BY a.faculty_unit_id')) {
        return [{ facultyId: 'f-cntt', registered: 8, completed: 7, pendingReview: 2, needsInfo: 1, approved: 3, rejected: 1 }];
      }
      if (sql.includes('FROM units u WHERE')) {
        return [
          { id: 'f-cntt', code: 'CNTT', name: 'Khoa Công nghệ thông tin' },
          { id: 'f-ck', code: 'CK', name: 'Khoa Cơ khí' },
        ];
      }
      if (sql.includes('GROUP BY t.id')) {
        return [
          {
            titleId: 't1',
            titleCode: 'SV5T',
            titleName: 'Sinh viên 5 tốt',
            academicYearId: 'y1',
            academicYearName: '2025-2026',
            registered: 8,
            completed: 7,
            approved: 3,
            rejected: 1,
            needsInfo: 1,
          },
        ];
      }
      if (sql.includes('FROM academic_years ay')) {
        return [
          { academicYearId: 'y0', academicYearName: '2024-2025', registered: 4, completed: 4, approved: 2, rejected: 2, needsInfo: 0 },
          { academicYearId: 'y1', academicYearName: '2025-2026', registered: 8, completed: 7, approved: 3, rejected: 1, needsInfo: 1 },
        ];
      }
      return [];
    });

    const stats = new HonorStatsService({ query } as any, { visibleUnitIds: jest.fn().mockResolvedValue(null) } as any);
    const res = await stats.stats(ADMIN, {});

    expect(res.kpi).toEqual({
      registered: 8,
      completed: 7,
      pendingReview: 2,
      needsInfo: 1,
      approved: 3,
      rejected: 1,
      draft: 1,
      passRate: 42.9,
    });
    expect(res.byFaculty).toHaveLength(2);
    expect(res.byFaculty[1]).toMatchObject({ facultyCode: 'CK', registered: 0, approved: 0, passRate: null });
    expect(res.byYear).toHaveLength(2);
    expect(res.byYear[0].passRate).toBe(50);
  });
});
