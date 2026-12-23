// Kiem thu rang buoc trang thai cho reviewCriterion va decideApplication (khong cho cham/chot sai trang thai, ghi log tu doi status)
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { as, createTestApp, Session } from './helpers';
import { at, setupWorld, World } from './public-helpers';

const DAY = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('Rang buoc trang thai xet duyet tuyen duong (reviewCriterion & decideApplication)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let w: World;
  let admin: Session;
  let cntt: Session;
  let titleId: string;
  let cHard: string;
  let cSoft: string;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    w = await setupWorld(app);
    ds = w.ds;
    admin = w.admin;
    cntt = w.cntt;

    const yearId = (
      await as(app, admin)
        .post('/api/admin/academic-years')
        .send({ name: '2026-2027', startDate: ymd(Date.now() - 30 * DAY), endDate: ymd(Date.now() + 300 * DAY) })
        .expect(201)
    ).body.id as string;

    const title = (
      await as(app, admin)
        .post('/api/admin/honors')
        .send({
          academicYearId: yearId,
          code: 'SV5T_GUARD',
          name: 'Sinh viên 5 tốt',
          submissionOpenAt: at(-DAY),
          submissionCloseAt: at(10 * DAY),
          criteria: [
            { name: 'Học tập tốt', isRequired: true, isHard: true, maxFiles: 5, sortOrder: 1 },
            { name: 'Thể lực tốt', isRequired: true, isHard: false, maxFiles: 5, sortOrder: 2 },
          ],
        })
        .expect(201)
    ).body;
    titleId = title.id as string;
    cHard = title.criteria[0].id as string;
    cSoft = title.criteria[1].id as string;
  });

  async function createApp(opts: { mssv: string; asDraft?: boolean }) {
    const res = await as(app, admin)
      .post('/api/admin/honors/applications')
      .send({
        titleId,
        mssv: opts.mssv,
        fullName: 'Sinh viên Kiểm thử',
        facultyUnitId: w.faculty,
        asDraft: opts.asDraft ?? false,
        criteria: [
          { criterionId: cHard, content: 'GPA 3.6', achievedPeriod: 'HK1', confirmingUnit: 'Phòng ĐT' },
          { criterionId: cSoft, content: 'Thanh niên khỏe', achievedPeriod: 'HK1', confirmingUnit: 'Đoàn trường' },
        ],
      })
      .expect(201);
    return { id: res.body.application.id as string, accessCode: res.body.accessCode as string };
  }

  async function appLogs(appId: string) {
    return ds.query(
      'SELECT criterion_id, actor_id, from_status, to_status, comment FROM honor_review_logs WHERE application_id = ? AND criterion_id IS NULL ORDER BY created_at ASC, id ASC',
      [appId],
    );
  }

  async function allLogsCount(appId: string) {
    const [r] = await ds.query('SELECT COUNT(*) AS cnt FROM honor_review_logs WHERE application_id = ?', [appId]);
    return Number(r.cnt);
  }

  async function auditCount() {
    const [r] = await ds.query("SELECT COUNT(*) AS cnt FROM audit_logs WHERE action IN ('HONOR_CRITERION_REVIEW', 'HONOR_APPLICATION_DECIDE')");
    return Number(r.cnt);
  }

  it('reviewCriterion chan 409 voi ho so DRAFT, APPROVED, REJECTED va khong doi gi', async () => {
    const draft = await createApp({ mssv: '24211TM3001', asDraft: true });
    const approved = await createApp({ mssv: '24211TM3002' });
    const rejected = await createApp({ mssv: '24211TM3003' });

    await as(app, cntt).post(`/api/admin/honors/applications/${approved.id}/criteria/${cHard}/review`).send({ status: 'PASSED' }).expect(200);
    await as(app, admin).post(`/api/admin/honors/applications/${approved.id}/decide`).send({ decision: 'APPROVED' }).expect(200);
    await as(app, admin).post(`/api/admin/honors/applications/${rejected.id}/decide`).send({ decision: 'REJECTED', note: 'Thiếu minh chứng' }).expect(200);

    for (const [id, expectedStatus] of [
      [draft.id, 'DRAFT'],
      [approved.id, 'APPROVED'],
      [rejected.id, 'REJECTED'],
    ] as const) {
      const beforeLogs = await allLogsCount(id);
      const beforeAudits = await auditCount();
      const [beforeEntry] = await ds.query(
        'SELECT review_status FROM honor_criterion_entries WHERE application_id = ? AND criterion_id = ?',
        [id, cSoft],
      );

      const res = await as(app, cntt)
        .post(`/api/admin/honors/applications/${id}/criteria/${cSoft}/review`)
        .send({ status: 'NEEDS_INFO', reviewNote: 'Thử chấm lại' })
        .expect(409);
      expect(res.body.code).toBe('APPLICATION_NOT_REVIEWABLE');

      const [afterApp] = await ds.query('SELECT status FROM honor_applications WHERE id = ?', [id]);
      const [afterEntry] = await ds.query(
        'SELECT review_status FROM honor_criterion_entries WHERE application_id = ? AND criterion_id = ?',
        [id, cSoft],
      );
      expect(afterApp.status).toBe(expectedStatus);
      expect(afterEntry.review_status).toBe(beforeEntry.review_status);
      expect(await allLogsCount(id)).toBe(beforeLogs);
      expect(await auditCount()).toBe(beforeAudits);
    }
  });

  it('reviewCriterion ghi them log criterion_id=null khi status ho so tu doi SUBMITTED -> NEEDS_INFO -> SUBMITTED', async () => {
    const { id } = await createApp({ mssv: '24211TM3004' });

    // Cham tieu chi 1 -> NEEDS_INFO: ho so tu doi SUBMITTED -> NEEDS_INFO va ghi them log cap ho so
    await as(app, cntt)
      .post(`/api/admin/honors/applications/${id}/criteria/${cHard}/review`)
      .send({ status: 'NEEDS_INFO', reviewNote: 'Cần ảnh rõ hơn' })
      .expect(200);

    let logs = await appLogs(id);
    expect(logs.some((l: any) => l.from_status === 'SUBMITTED' && l.to_status === 'NEEDS_INFO' && l.actor_id === cntt.id)).toBe(true);
    const countAfterFirst = logs.length;

    // Cham them tieu chi 2 -> NEEDS_INFO khi ho so da la NEEDS_INFO: khong ghi them log trung cap ho so
    await as(app, cntt)
      .post(`/api/admin/honors/applications/${id}/criteria/${cSoft}/review`)
      .send({ status: 'NEEDS_INFO', reviewNote: 'Thiếu xác nhận' })
      .expect(200);
    logs = await appLogs(id);
    expect(logs.length).toBe(countAfterFirst);

    // Cham tieu chi 1 -> PASSED (con tieu chi 2 NEEDS_INFO): chua doi trang thai ho so
    await as(app, cntt)
      .post(`/api/admin/honors/applications/${id}/criteria/${cHard}/review`)
      .send({ status: 'PASSED' })
      .expect(200);
    logs = await appLogs(id);
    expect(logs.length).toBe(countAfterFirst);

    // Cham tieu chi 2 -> PASSED: het NEEDS_INFO, ho so tu doi NEEDS_INFO -> SUBMITTED va ghi log cap ho so
    const back = await as(app, cntt)
      .post(`/api/admin/honors/applications/${id}/criteria/${cSoft}/review`)
      .send({ status: 'PASSED' })
      .expect(200);
    expect(back.body.status).toBe('SUBMITTED');
    logs = await appLogs(id);
    expect(logs.length).toBe(countAfterFirst + 1);
    expect(logs[logs.length - 1]).toMatchObject({
      criterion_id: null,
      actor_id: cntt.id,
      from_status: 'NEEDS_INFO',
      to_status: 'SUBMITTED',
    });
  });

  it('sinh vien bo sung xong tieu chi NEEDS_INFO cuoi cung thi ghi log criterion_id=null, actor_id=null khi tu doi ve SUBMITTED', async () => {
    const mssv = '24211TM3005';
    const { id, accessCode } = await createApp({ mssv });

    await as(app, cntt)
      .post(`/api/admin/honors/applications/${id}/criteria/${cHard}/review`)
      .send({ status: 'NEEDS_INFO', reviewNote: 'Bổ sung bảng điểm' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/public/honors/applications/${id}/criteria/${cHard}`)
      .send({
        mssv,
        accessCode,
        content: 'GPA 3.6 (bổ sung rõ nét)',
        achievedPeriod: 'HK1',
        confirmingUnit: 'Phòng ĐT',
      })
      .expect(200);

    const [afterApp] = await ds.query('SELECT status FROM honor_applications WHERE id = ?', [id]);
    expect(afterApp.status).toBe('SUBMITTED');

    const logs = await appLogs(id);
    expect(logs[logs.length - 1]).toMatchObject({
      criterion_id: null,
      actor_id: null,
      from_status: 'NEEDS_INFO',
      to_status: 'SUBMITTED',
    });
  });

  it('decideApplication chan 409 voi DRAFT, APPROVED, REJECTED va chan APPROVED khi NEEDS_INFO', async () => {
    const draft = await createApp({ mssv: '24211TM3011', asDraft: true });
    const needsInfo = await createApp({ mssv: '24211TM3012' });
    const submitted = await createApp({ mssv: '24211TM3013' });
    const facultyReviewed = await createApp({ mssv: '24211TM3014' });
    const rejected = await createApp({ mssv: '24211TM3015' });

    // DRAFT -> 409 cho moi decision
    for (const decision of ['APPROVED', 'REJECTED', 'NEEDS_INFO'] as const) {
      const r = await as(app, admin)
        .post(`/api/admin/honors/applications/${draft.id}/decide`)
        .send({ decision, note: 'Thử trên bản nháp' })
        .expect(409);
      expect(r.body.code).toBe('APPLICATION_NOT_DECIDABLE');
    }

    // NEEDS_INFO (du tieu chi cung da PASSED) -> chan APPROVED (409), van cho NEEDS_INFO / REJECTED
    await as(app, cntt).post(`/api/admin/honors/applications/${needsInfo.id}/criteria/${cHard}/review`).send({ status: 'PASSED' }).expect(200);
    await as(app, cntt).post(`/api/admin/honors/applications/${needsInfo.id}/criteria/${cSoft}/review`).send({ status: 'NEEDS_INFO', reviewNote: 'Thiếu dấu' }).expect(200);

    const beforeNeedsInfoLogs = await allLogsCount(needsInfo.id);
    const blockedApprove = await as(app, admin)
      .post(`/api/admin/honors/applications/${needsInfo.id}/decide`)
      .send({ decision: 'APPROVED' })
      .expect(409);
    expect(blockedApprove.body.code).toBe('APPLICATION_NEEDS_INFO');
    expect(await allLogsCount(needsInfo.id)).toBe(beforeNeedsInfoLogs);

    await as(app, admin)
      .post(`/api/admin/honors/applications/${needsInfo.id}/decide`)
      .send({ decision: 'NEEDS_INFO', note: 'Nhắc bổ sung lại' })
      .expect(200);
    await as(app, admin)
      .post(`/api/admin/honors/applications/${needsInfo.id}/decide`)
      .send({ decision: 'REJECTED', note: 'Hết hạn bổ sung' })
      .expect(200);

    // SUBMITTED -> APPROVED (van giu kiem tra isHard)
    await as(app, admin)
      .post(`/api/admin/honors/applications/${submitted.id}/decide`)
      .send({ decision: 'APPROVED' })
      .expect(409);
    await as(app, cntt).post(`/api/admin/honors/applications/${submitted.id}/criteria/${cHard}/review`).send({ status: 'PASSED' }).expect(200);
    await as(app, admin)
      .post(`/api/admin/honors/applications/${submitted.id}/decide`)
      .send({ decision: 'APPROVED' })
      .expect(200);

    // FACULTY_REVIEWED -> APPROVED
    await as(app, cntt).post(`/api/admin/honors/applications/${facultyReviewed.id}/criteria/${cHard}/review`).send({ status: 'PASSED' }).expect(200);
    await as(app, cntt).post(`/api/admin/honors/applications/${facultyReviewed.id}/faculty-review`).send({ result: 'RECOMMEND_APPROVE' }).expect(200);
    await as(app, admin)
      .post(`/api/admin/honors/applications/${facultyReviewed.id}/decide`)
      .send({ decision: 'APPROVED' })
      .expect(200);

    // REJECTED / APPROVED -> 409 khi decide lai
    await as(app, admin).post(`/api/admin/honors/applications/${rejected.id}/decide`).send({ decision: 'REJECTED', note: 'Lần 1' }).expect(200);
    for (const id of [submitted.id, rejected.id]) {
      const before = await allLogsCount(id);
      const r = await as(app, admin)
        .post(`/api/admin/honors/applications/${id}/decide`)
        .send({ decision: 'NEEDS_INFO', note: 'Thử đổi quyết định cuối' })
        .expect(409);
      expect(r.body.code).toBe('APPLICATION_NOT_DECIDABLE');
      expect(await allLogsCount(id)).toBe(before);
    }
  });

  it('facultyReview chan 409 voi DRAFT, APPROVED, REJECTED va khong doi status/log', async () => {
    const draft = await createApp({ mssv: '24211TM3021', asDraft: true });
    const approved = await createApp({ mssv: '24211TM3022' });
    const rejected = await createApp({ mssv: '24211TM3023' });

    await as(app, cntt).post(`/api/admin/honors/applications/${approved.id}/criteria/${cHard}/review`).send({ status: 'PASSED' }).expect(200);
    await as(app, admin).post(`/api/admin/honors/applications/${approved.id}/decide`).send({ decision: 'APPROVED' }).expect(200);
    await as(app, admin).post(`/api/admin/honors/applications/${rejected.id}/decide`).send({ decision: 'REJECTED', note: 'Không đạt' }).expect(200);

    for (const [id, expectedStatus] of [
      [draft.id, 'DRAFT'],
      [approved.id, 'APPROVED'],
      [rejected.id, 'REJECTED'],
    ] as const) {
      const before = await allLogsCount(id);
      const res = await as(app, cntt)
        .post(`/api/admin/honors/applications/${id}/faculty-review`)
        .send({ result: 'RECOMMEND_APPROVE', note: 'Thử rà soát' })
        .expect(409);
      expect(res.body.code).toBe('APPLICATION_NOT_REVIEWABLE');
      const [row] = await ds.query('SELECT status FROM honor_applications WHERE id = ?', [id]);
      expect(row.status).toBe(expectedStatus);
      expect(await allLogsCount(id)).toBe(before);
    }
  });

  it('duong di: con tieu chi NEEDS_INFO -> Khoa ra soat RECOMMEND_APPROVE -> Doan truong chot APPROVED bi tu choi 409', async () => {
    const { id } = await createApp({ mssv: '24211TM3030' });

    await as(app, cntt).post(`/api/admin/honors/applications/${id}/criteria/${cHard}/review`).send({ status: 'PASSED' }).expect(200);
    await as(app, cntt).post(`/api/admin/honors/applications/${id}/criteria/${cSoft}/review`).send({ status: 'NEEDS_INFO', reviewNote: 'Thiếu xác nhận' }).expect(200);

    // Khoa ra soat van chuyen duoc sang FACULTY_REVIEWED
    const facRes = await as(app, cntt)
      .post(`/api/admin/honors/applications/${id}/faculty-review`)
      .send({ result: 'RECOMMEND_APPROVE', note: 'Khoa đề xuất' })
      .expect(200);
    expect(facRes.body.status).toBe('FACULTY_REVIEWED');

    // Doan truong chot APPROVED phai bi chan 409 vi van con tieu chi NEEDS_INFO
    const before = await allLogsCount(id);
    const decideRes = await as(app, admin)
      .post(`/api/admin/honors/applications/${id}/decide`)
      .send({ decision: 'APPROVED' })
      .expect(409);
    expect(decideRes.body.code).toBe('CRITERION_NEEDS_INFO');
    const [row] = await ds.query('SELECT status FROM honor_applications WHERE id = ?', [id]);
    expect(row.status).toBe('FACULTY_REVIEWED');
    expect(await allLogsCount(id)).toBe(before);
  });

  it('cong sinh vien chan 409 (upsert, upload, replace, delete) khi ho so da APPROVED hoac REJECTED', async () => {
    for (const [mssv, decision] of [
      ['24211TM3041', 'APPROVED'],
      ['24211TM3042', 'REJECTED'],
    ] as const) {
      const { id, accessCode } = await createApp({ mssv });
      // SV tai 1 anh luc ho so con SUBMITTED (cSoft van PENDING)
      const up = await request(app.getHttpServer())
        .post(`/api/public/honors/applications/${id}/criteria/${cSoft}/evidence`)
        .field('mssv', mssv)
        .field('accessCode', accessCode)
        .attach('file', VALID_PNG, 'mc.png')
        .expect(201);
      const evId = up.body.id as string;

      if (decision === 'APPROVED') {
        await as(app, cntt).post(`/api/admin/honors/applications/${id}/criteria/${cHard}/review`).send({ status: 'PASSED' }).expect(200);
      }
      await as(app, admin)
        .post(`/api/admin/honors/applications/${id}/decide`)
        .send({ decision, ...(decision === 'REJECTED' ? { note: 'Chưa đạt' } : {}) })
        .expect(200);

      // 1. upsertCriterionEntry
      const rUpsert = await request(app.getHttpServer())
        .patch(`/api/public/honors/applications/${id}/criteria/${cSoft}`)
        .send({ mssv, accessCode, content: 'Sửa lén', achievedPeriod: 'HK1', confirmingUnit: 'Khoa' })
        .expect(409);
      expect(rUpsert.body.code).toBe('APPLICATION_FINALIZED');

      // 2. uploadEvidence
      const rUpload = await request(app.getHttpServer())
        .post(`/api/public/honors/applications/${id}/criteria/${cSoft}/evidence`)
        .field('mssv', mssv)
        .field('accessCode', accessCode)
        .attach('file', VALID_PNG, 'new.png')
        .expect(409);
      expect(rUpload.body.code).toBe('APPLICATION_FINALIZED');

      // 3. replaceEvidence
      const rReplace = await request(app.getHttpServer())
        .post(`/api/public/honors/evidence/${evId}/replace`)
        .field('mssv', mssv)
        .field('accessCode', accessCode)
        .attach('file', VALID_PNG, 'rep.png')
        .expect(409);
      expect(rReplace.body.code).toBe('APPLICATION_FINALIZED');

      // 4. deleteEvidence
      const rDel = await request(app.getHttpServer())
        .delete(`/api/public/honors/evidence/${evId}`)
        .send({ mssv, accessCode })
        .expect(409);
      expect(rDel.body.code).toBe('APPLICATION_FINALIZED');
    }
  });
});
