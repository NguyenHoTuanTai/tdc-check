// E2E test cho CN 3 (Tong hop & Xuat Excel 5 Sheet) & CN 5 (Thong ke - Bao cao)
import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as ExcelJS from 'exceljs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AcademicYear } from '../src/activities/entities/academic-year.entity';
import { AuditLog } from '../src/audit/entities/audit-log.entity';
import {
  HonorApplication,
  HonorCriterion,
  HonorCriterionEntry,
  HonorProfile,
  HonorTitle,
} from '../src/honors/entities';
import { as, createTestApp, login, makeUser, resetDb, Session, unitId } from './helpers';

describe('Tuyen duong CN 3 & CN 5 (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let admin: Session;
  let mgrCntt: Session;
  let y2425Id: string;
  let y2526Id: string;
  let titleSv5tId: string;
  let cnttId: string;
  let ktId: string;
  let appApprovedId: string;

  beforeAll(async () => {
    app = await createTestApp();
    ds = await resetDb(app);

    await makeUser(ds, { email: 'admin@tdc.edu.vn', role: 'SCHOOL_ADMIN', unit: 'DTN' });
    await makeUser(ds, { email: 'cntt@tdc.edu.vn', role: 'FACULTY_MANAGER', unit: 'CNTT' });
    admin = await login(app, 'admin@tdc.edu.vn');
    mgrCntt = await login(app, 'cntt@tdc.edu.vn');

    cnttId = await unitId(ds, 'CNTT');
    ktId = await unitId(ds, 'KT');

    y2425Id = randomUUID();
    y2526Id = randomUUID();
    await ds.getRepository(AcademicYear).save([
      { id: y2425Id, name: '2024-2025', startDate: '2024-09-01', endDate: '2025-08-31', planDeadline: null, reportDeadline: null, lockedAt: null },
      { id: y2526Id, name: '2025-2026', startDate: '2025-09-01', endDate: '2026-08-31', planDeadline: null, reportDeadline: null, lockedAt: null },
    ]);

    const titleOldId = randomUUID();
    titleSv5tId = randomUUID();
    await ds.getRepository(HonorTitle).save([
      { id: titleOldId, academicYearId: y2425Id, code: 'SV5T', name: 'Sinh viên 5 tốt', description: null, submissionOpenAt: null, submissionCloseAt: null, reviewCloseAt: null, lockedAt: null, lockedBy: null },
      { id: titleSv5tId, academicYearId: y2526Id, code: 'SV5T', name: 'Sinh viên 5 tốt', description: null, submissionOpenAt: null, submissionCloseAt: null, reviewCloseAt: null, lockedAt: null, lockedBy: null },
    ]);

    const c1Id = randomUUID();
    const c2Id = randomUUID();
    await ds.getRepository(HonorCriterion).save([
      { id: c1Id, titleId: titleSv5tId, sortOrder: 1, name: 'Đạo đức tốt', description: null, isRequired: true, isHard: true, maxFiles: 3 },
      { id: c2Id, titleId: titleSv5tId, sortOrder: 2, name: 'Học tập tốt', description: null, isRequired: true, isHard: false, maxFiles: 3 },
    ]);

    const p1 = randomUUID();
    const p2 = randomUUID();
    const p3 = randomUUID();
    await ds.getRepository(HonorProfile).save([
      { id: p1, mssv: '24001IT0001', fullName: 'Nguyễn Văn An', className: 'CD24TT1', facultyUnitId: cnttId, portraitFileId: null, createdBy: admin.id },
      { id: p2, mssv: '24001IT0002', fullName: 'Trần Thị Bình', className: 'CD24TT1', facultyUnitId: cnttId, portraitFileId: null, createdBy: admin.id },
      { id: p3, mssv: '24001KT0001', fullName: '=Lê Văn C', className: 'CD24KT1', facultyUnitId: ktId, portraitFileId: null, createdBy: admin.id },
    ]);

    appApprovedId = randomUUID();
    const appNeedsInfoId = randomUUID();
    const appKtDraftId = randomUUID();
    const appOldApprovedId = randomUUID();
    await ds.getRepository(HonorApplication).save([
      {
        id: appApprovedId,
        profileId: p1,
        titleId: titleSv5tId,
        facultyUnitId: cnttId,
        className: 'CD24TT1',
        status: 'APPROVED',
        accessCodeHash: null,
        honorHighlight: 'Thủ khoa lập trình TDC 2026',
        decisionNote: null,
        submittedAt: new Date('2026-05-01T00:00:00Z'),
        reviewedBy: admin.id,
        reviewedAt: new Date('2026-05-10T00:00:00Z'),
        createdBy: admin.id,
      },
      {
        id: appNeedsInfoId,
        profileId: p2,
        titleId: titleSv5tId,
        facultyUnitId: cnttId,
        className: 'CD24TT1',
        status: 'NEEDS_INFO',
        accessCodeHash: null,
        honorHighlight: null,
        decisionNote: 'Cần bổ sung minh chứng học tập',
        submittedAt: new Date('2026-05-02T00:00:00Z'),
        reviewedBy: admin.id,
        reviewedAt: null,
        createdBy: admin.id,
      },
      {
        id: appKtDraftId,
        profileId: p3,
        titleId: titleSv5tId,
        facultyUnitId: ktId,
        className: 'CD24KT1',
        status: 'DRAFT',
        accessCodeHash: null,
        honorHighlight: null,
        decisionNote: null,
        submittedAt: null,
        reviewedBy: null,
        reviewedAt: null,
        createdBy: admin.id,
      },
      {
        id: appOldApprovedId,
        profileId: p1,
        titleId: titleOldId,
        facultyUnitId: cnttId,
        className: 'CD23TT1',
        status: 'APPROVED',
        accessCodeHash: null,
        honorHighlight: 'Thành tích năm 2024-2025',
        decisionNote: null,
        submittedAt: new Date('2025-05-01T00:00:00Z'),
        reviewedBy: admin.id,
        reviewedAt: new Date('2025-05-10T00:00:00Z'),
        createdBy: admin.id,
      },
    ]);

    await ds.getRepository(HonorCriterionEntry).save([
      { id: randomUUID(), applicationId: appApprovedId, criterionId: c1Id, content: 'ĐRL 95', achievedPeriod: 'HK1-HK2', confirmingUnit: 'Khoa CNTT', note: null, reviewStatus: 'PASSED', reviewNote: null, reviewedBy: admin.id, reviewedAt: new Date() },
      { id: randomUUID(), applicationId: appApprovedId, criterionId: c2Id, content: 'GPA 3.8', achievedPeriod: '2025-2026', confirmingUnit: 'Phòng Đào tạo', note: null, reviewStatus: 'PASSED', reviewNote: null, reviewedBy: admin.id, reviewedAt: new Date() },
      { id: randomUUID(), applicationId: appNeedsInfoId, criterionId: c1Id, content: 'ĐRL 88', achievedPeriod: '2025-2026', confirmingUnit: 'Khoa CNTT', note: null, reviewStatus: 'PASSED', reviewNote: null, reviewedBy: admin.id, reviewedAt: new Date() },
      { id: randomUUID(), applicationId: appNeedsInfoId, criterionId: c2Id, content: null, achievedPeriod: null, confirmingUnit: null, note: null, reviewStatus: 'NEEDS_INFO', reviewNote: 'Thiếu bảng điểm', reviewedBy: admin.id, reviewedAt: new Date() },
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('chan truy cap khi chua dang nhap (401)', async () => {
    await request(app.getHttpServer()).get('/api/admin/honor-reports/applications').expect(401);
    await request(app.getHttpServer()).get('/api/admin/honor-reports/stats').expect(401);
  });

  it('CN 3: loc theo pham vi don vi, 6 nhom trang thai va xem nhanh chi tiet', async () => {
    // Doan truong thay du 3 ho so nam 2025-2026
    const allRes = await as(app, admin)
      .get(`/api/admin/honor-reports/applications?academicYearId=${y2526Id}`)
      .expect(200);
    expect(allRes.body.total).toBe(3);
    expect(allRes.body.counts).toMatchObject({ all: 3, completed: 2, needsInfo: 1, approved: 1, draft: 1 });

    // Quan ly khoa CNTT chi thay 2 ho so cua CNTT, bi 404 neu loc khoa KT
    const cnttRes = await as(app, mgrCntt)
      .get(`/api/admin/honor-reports/applications?academicYearId=${y2526Id}`)
      .expect(200);
    expect(cnttRes.body.total).toBe(2);
    await as(app, mgrCntt)
      .get(`/api/admin/honor-reports/applications?facultyUnitId=${ktId}`)
      .expect(404);

    // Xem nhanh chi tiet ho so Dat
    const prevRes = await as(app, mgrCntt)
      .get(`/api/admin/honor-reports/applications/${appApprovedId}/preview`)
      .expect(200);
    expect(prevRes.body.honorHighlight).toBe('Thủ khoa lập trình TDC 2026');
    expect(prevRes.body.criteria).toHaveLength(2);
  });

  it('CN 3: xuat Excel 5 Sheet dong (chong formula injection) va ghi audit log HONOR_EXPORT', async () => {
    const res = await as(app, admin)
      .get(`/api/admin/honor-reports/applications/export.xlsx?academicYearId=${y2526Id}&titleId=${titleSv5tId}`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c) => chunks.push(Buffer.from(c)));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Tổng hợp',
      'Đạt danh hiệu',
      'Chưa hoàn thiện',
      'Thống kê theo khoa',
      'Nội dung vinh danh',
    ]);

    const ws1 = wb.getWorksheet('Tổng hợp')!;
    const headers = (ws1.getRow(1).values as unknown[]).slice(1);
    expect(headers).toContain('[Cứng] Đạo đức tốt');
    expect(headers).toContain('Học tập tốt');

    // Kiem tra chong formula injection cho "=Lê Văn C"
    const names: string[] = [];
    ws1.eachRow((row, idx) => {
      if (idx > 1) names.push(String(row.getCell(2).value ?? ''));
    });
    expect(names).toContain("'=Lê Văn C");

    const auditRow = await ds.getRepository(AuditLog).findOne({
      where: { action: 'HONOR_EXPORT', entity: 'honor_application' },
      order: { id: 'DESC' },
    });
    expect(auditRow).toBeTruthy();

    // Quan ly khoa CNTT chi xuat duoc ho so CNTT va bi 404 neu yeu cau xuat khoa KT
    await as(app, mgrCntt)
      .get(`/api/admin/honor-reports/applications/export.xlsx?academicYearId=${y2526Id}&facultyUnitId=${ktId}`)
      .expect(404);
    const cnttXlsx = await as(app, mgrCntt)
      .get(`/api/admin/honor-reports/applications/export.xlsx?academicYearId=${y2526Id}`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c) => chunks.push(Buffer.from(c)));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const cnttWb = new ExcelJS.Workbook();
    await cnttWb.xlsx.load(cnttXlsx.body);
    const cnttWs1 = cnttWb.getWorksheet('Tổng hợp')!;
    expect(cnttWs1.rowCount).toBe(3); // 1 dong tieu de + 2 ho so CNTT
    const cnttWs4 = cnttWb.getWorksheet('Thống kê theo khoa')!;
    expect(cnttWs4.rowCount).toBe(2); // 1 dong tieu de + 1 khoa CNTT
  });

  it('CN 5: thong ke KPI, theo khoa (du 9 khoa), theo danh hieu va xu huong qua cac nam hoc', async () => {
    const res = await as(app, admin)
      .get(`/api/admin/honor-reports/stats?academicYearId=${y2526Id}`)
      .expect(200);

    expect(res.body.kpi).toMatchObject({
      registered: 3,
      completed: 2,
      approved: 1,
      needsInfo: 1,
      draft: 1,
      passRate: 50,
    });
    expect(res.body.byFaculty.length).toBeGreaterThanOrEqual(9);
    expect(res.body.byYear).toHaveLength(2);
    expect(res.body.byYear[0]).toMatchObject({ academicYearName: '2024-2025', approved: 1 });
    expect(res.body.byYear[1]).toMatchObject({ academicYearName: '2025-2026', registered: 3, approved: 1 });

    // Quan ly khoa CNTT chi thay 1 khoa trong byFaculty
    const facRes = await as(app, mgrCntt)
      .get(`/api/admin/honor-reports/stats?academicYearId=${y2526Id}`)
      .expect(200);
    expect(facRes.body.byFaculty).toHaveLength(1);
    expect(facRes.body.byFaculty[0].facultyCode).toBe('CNTT');
  });
});
