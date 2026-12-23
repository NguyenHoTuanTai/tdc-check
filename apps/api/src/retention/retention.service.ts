// Ha tang luu tru du lieu:
// 1. Sau data_retention_months thang: xoa du lieu dinh vi / mang cua luot diem danh (giu MSSV, ho ten, ket qua duyet).
// 2. Sau honor_evidence_retention_months thang (mac dinh 24 thang = 2 nam): xoa anh minh chung tuyen duong qua han.
// 3. Sau HONOR_RETENTION_MONTHS (24 thang = 2 nam): xoa ban ghi phat hanh an pham vinh danh (honor_publications) va tep dinh kem.
import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { APP_ENV } from '../config/app-config.module';
import { AppEnv } from '../config/env';
import { HonorCriterionStatus, HonorReviewLog } from '../honors/entities';
import { SettingsService } from '../settings/settings.service';

const BATCH = 1000;
const HONOR_RETENTION_MONTHS = 24;
const FIRST_RUN_MS = 5 * 60_000;
const EVERY_MS = 24 * 3600_000;
export const DEFAULT_HONOR_EVIDENCE_RETENTION_MONTHS = 24;

interface ExpiredEvidenceRow {
  evidenceId: string;
  fileId: string;
  caption: string | null;
  logicalPath: string | null;
  applicationId: string;
  criterionId: string;
  reviewStatus: HonorCriterionStatus;
}

// lui "months" thang theo UTC (31/8 lui 1 thang -> 1/8 + ... dung Date.UTC de khong tran thang)
export function monthsAgo(now: Date, months: number): Date {
  const d = new Date(now.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

@Injectable()
export class RetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Retention');
  private first: NodeJS.Timeout | null = null;
  private every: NodeJS.Timeout | null = null;
  private running: Promise<unknown> = Promise.resolve();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @Inject(APP_ENV) private readonly env: AppEnv,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    if (!this.env.flagWorkerEnabled) return; // cung co bat / tat voi cac tac vu nen khac; test tat va tu goi run()
    const tick = () => {
      this.running = this.running
        .then(async () => {
          const att = await this.purgeAttendanceLocations();
          if (att > 0) this.log.log(`Da xoa du lieu dinh vi cua ${att} luot diem danh qua han luu tru`);
          const pub = await this.deleteExpiredHonorPublications(new Date());
          if (pub > 0) this.log.log(`Da xoa ${pub} ban ghi phat hanh vinh danh qua han luu tru`);
          const ev = await this.purgeExpiredHonorEvidences();
          if (ev > 0) this.log.log(`Da tu dong xoa ${ev} anh minh chung tuyen duong qua han luu tru`);
        })
        .catch((e) => this.log.error(String(e)));
    };
    this.first = setTimeout(tick, FIRST_RUN_MS);
    this.every = setInterval(tick, EVERY_MS);
    this.first.unref();
    this.every.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.first) clearTimeout(this.first);
    if (this.every) clearInterval(this.every);
    await this.running;
  }

  // Tra so ban ghi diem danh + phat hanh vinh danh da don (dong thoi don anh minh chung qua han). Chay lai nhieu lan van an toan.
  async run(now = new Date()): Promise<number> {
    let total = 0;
    try {
      total += await this.purgeAttendanceLocations(now);
    } catch (error) {
      this.log.error(`Khong the don du lieu vi tri diem danh: ${String(error)}`);
    }
    total += await this.deleteExpiredHonorPublications(now);
    await this.purgeExpiredHonorEvidences(now);
    return total;
  }

  private async purgeAttendanceLocations(now = new Date()): Promise<number> {
    const months = Number(await this.settings.get('data_retention_months'));
    if (!Number.isInteger(months) || months < 1) return 0; // cau hinh hong: khong xoa gi
    const cutoff = monthsAgo(now, months);
    let total = 0;
    for (;;) {
      const r = await this.ds.query(
        `UPDATE attendances SET lat = NULL, lng = NULL, distance_m = NULL, ip = NULL, user_agent = NULL
         WHERE checkin_at < ? AND (lat IS NOT NULL OR lng IS NOT NULL OR distance_m IS NOT NULL OR ip IS NOT NULL OR user_agent IS NOT NULL)
         ORDER BY checkin_at LIMIT ${BATCH}`,
        [cutoff],
      );
      const n = Number(r.affectedRows ?? 0);
      total += n;
      if (n < BATCH) return total;
    }
  }

  // Keep published honor products and their snapshots for exactly two calendar years.
  // Cascading foreign keys remove the stored output and portrait snapshots with each row.
  private async deleteExpiredHonorPublications(now: Date): Promise<number> {
    const cutoff = monthsAgo(now, HONOR_RETENTION_MONTHS);
    let total = 0;
    for (;;) {
      const result = await this.ds.query(
        `DELETE FROM honor_publications
         WHERE created_at < ?
         ORDER BY created_at
         LIMIT ${BATCH}`,
        [cutoff],
      );
      const count = Number(result.affectedRows ?? 0);
      total += count;
      if (count < BATCH) return total;
    }
  }

  // Tu dong xoa anh minh chung (honor_evidences + honor_files) qua honor_evidence_retention_months thang (mac dinh 24 thang = 2 nam).
  // Giu nguyen anh chan dung (honor_profiles) va phoi mau (honor_templates).
  async purgeExpiredHonorEvidences(now = new Date()): Promise<number> {
    const raw = await this.settings.getOrDefault<unknown>(
      'honor_evidence_retention_months',
      DEFAULT_HONOR_EVIDENCE_RETENTION_MONTHS,
    );
    const months = Number(raw);
    if (!Number.isInteger(months) || months < 1) return 0;
    const cutoff = monthsAgo(now, months);
    let total = 0;

    for (;;) {
      const rows = (await this.ds.query(
        `SELECT e.id AS evidenceId, e.file_id AS fileId, e.caption AS caption,
                f.logical_path AS logicalPath,
                en.application_id AS applicationId, en.criterion_id AS criterionId, en.review_status AS reviewStatus
         FROM honor_evidences e
         JOIN honor_files f ON f.id = e.file_id
         JOIN honor_criterion_entries en ON en.id = e.entry_id
         WHERE f.created_at < ?
         ORDER BY f.created_at ASC, e.id ASC
         LIMIT ${BATCH}`,
        [cutoff],
      )) as ExpiredEvidenceRow[];

      if (rows.length === 0) break;

      const evidenceIds = rows.map((r) => r.evidenceId);
      const fileIds = [...new Set(rows.map((r) => r.fileId))];
      const evPh = evidenceIds.map(() => '?').join(',');
      const filePh = fileIds.map(() => '?').join(',');

      let deletedCount = 0;
      await this.ds.transaction(async (m) => {
        const delEv = await m.query(`DELETE FROM honor_evidences WHERE id IN (${evPh})`, evidenceIds);
        deletedCount = Number(delEv.affectedRows ?? 0);

        await m.query(
          `DELETE FROM honor_files
           WHERE id IN (${filePh})
             AND NOT EXISTS (SELECT 1 FROM honor_evidences he WHERE he.file_id = honor_files.id)
             AND NOT EXISTS (SELECT 1 FROM honor_profiles hp WHERE hp.portrait_file_id = honor_files.id)
             AND NOT EXISTS (SELECT 1 FROM honor_templates ht WHERE ht.background_file_id = honor_files.id)`,
          fileIds,
        );

        const logs = rows.map((r) =>
          m.create(HonorReviewLog, {
            id: randomUUID(),
            applicationId: r.applicationId,
            criterionId: r.criterionId,
            actorId: null,
            fromStatus: r.reviewStatus,
            toStatus: r.reviewStatus,
            comment: `Tự động xóa ảnh minh chứng quá hạn ${months} tháng: ${r.caption || r.logicalPath?.split('/').pop() || 'minh-chung'}`.slice(0, 1000),
            createdAt: now,
          }),
        );
        if (logs.length) await m.save(logs);
      });

      total += deletedCount;
      if (rows.length < BATCH || deletedCount === 0) break;
    }

    if (total > 0) {
      await this.audit.log({ id: null }, 'HONOR_EVIDENCE_RETENTION_PURGE', 'honor_evidence', null, {
        after: { deletedCount: total, retentionMonths: months, cutoff: cutoff.toISOString() },
      });
    }
    return total;
  }
}
