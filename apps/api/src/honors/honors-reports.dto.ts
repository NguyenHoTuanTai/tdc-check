// DTO & kieu du lieu cho CN 3 (Tong hop & Xuat Excel 5 Sheet) va CN 5 (Thong ke - Bao cao)
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginationQuery } from '../common/dto/pagination.dto';
import { HONOR_APPLICATION_STATUSES, HonorApplicationStatus, HonorCriterionStatus } from './entities';

export const HONOR_BUCKETS = [
  'ALL',
  'COMPLETED',
  'PENDING_REVIEW',
  'NEEDS_INFO',
  'APPROVED',
  'REJECTED',
] as const;
export type HonorBucket = (typeof HONOR_BUCKETS)[number];

export class HonorMetaQuery {
  @IsOptional()
  @IsUUID(undefined, { message: 'academicYearId phải là UUID hợp lệ' })
  academicYearId?: string;
}

export class HonorSummaryQuery extends PaginationQuery {
  @IsOptional()
  @IsUUID(undefined, { message: 'academicYearId phải là UUID hợp lệ' })
  academicYearId?: string;

  @IsOptional()
  @IsUUID(undefined, { message: 'titleId phải là UUID hợp lệ' })
  titleId?: string;

  @IsOptional()
  @IsUUID(undefined, { message: 'facultyUnitId phải là UUID hợp lệ' })
  facultyUnitId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  className?: string;

  @IsOptional()
  @IsIn(HONOR_APPLICATION_STATUSES, { message: 'Trạng thái hồ sơ không hợp lệ' })
  status?: HonorApplicationStatus;

  @IsOptional()
  @IsIn(HONOR_BUCKETS, { message: 'Nhóm danh sách không hợp lệ' })
  bucket?: HonorBucket;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class HonorStatsQuery {
  @IsOptional()
  @IsUUID(undefined, { message: 'academicYearId phải là UUID hợp lệ' })
  academicYearId?: string;

  @IsOptional()
  @IsUUID(undefined, { message: 'titleId phải là UUID hợp lệ' })
  titleId?: string;

  @IsOptional()
  @IsUUID(undefined, { message: 'facultyUnitId phải là UUID hợp lệ' })
  facultyUnitId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  className?: string;

  @IsOptional()
  @IsIn(HONOR_APPLICATION_STATUSES, { message: 'Trạng thái hồ sơ không hợp lệ' })
  status?: HonorApplicationStatus;
}

export interface HonorMetaResponse {
  academicYears: Array<{ id: string; name: string; lockedAt: string | null }>;
  titles: Array<{ id: string; academicYearId: string; code: string; name: string; lockedAt: string | null }>;
  faculties: Array<{ id: string; code: string; name: string }>;
  classes: string[];
}

export interface HonorCriteriaSummary {
  total: number;
  passed: number;
  failed: number;
  needsInfo: number;
  pending: number;
}

export interface HonorReferenceInfo {
  approvedAttendanceCount: number;
  totalDrl: number;
  hasFraudFlag: boolean;
}

export interface HonorSummaryItem {
  id: string;
  mssv: string;
  fullName: string;
  className: string;
  faculty: { id: string; code: string; name: string };
  academicYear: { id: string; name: string };
  title: { id: string; code: string; name: string; lockedAt: string | null };
  status: HonorApplicationStatus;
  honorHighlight: string | null;
  decisionNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  criteriaSummary: HonorCriteriaSummary;
  reference: HonorReferenceInfo;
}

export interface HonorBucketCounts {
  all: number;
  completed: number;
  pendingReview: number;
  needsInfo: number;
  approved: number;
  rejected: number;
  draft: number;
}

export interface HonorSummaryResponse {
  items: HonorSummaryItem[];
  total: number;
  page: number;
  limit: number;
  counts: HonorBucketCounts;
}

export interface HonorApplicationPreview extends HonorSummaryItem {
  criteria: Array<{
    criterionId: string;
    sortOrder: number;
    name: string;
    isRequired: boolean;
    isHard: boolean;
    content: string | null;
    achievedPeriod: string | null;
    confirmingUnit: string | null;
    note: string | null;
    reviewStatus: HonorCriterionStatus;
    reviewNote: string | null;
  }>;
}

export interface HonorStatsKpi {
  registered: number;
  completed: number;
  pendingReview: number;
  needsInfo: number;
  approved: number;
  rejected: number;
  draft: number;
  passRate: number | null;
}

export interface HonorFacultyStatRow {
  facultyId: string;
  facultyCode: string;
  facultyName: string;
  registered: number;
  completed: number;
  pendingReview: number;
  needsInfo: number;
  approved: number;
  rejected: number;
  passRate: number | null;
}

export interface HonorTitleStatRow {
  titleId: string;
  titleCode: string;
  titleName: string;
  academicYearId: string;
  academicYearName: string;
  registered: number;
  completed: number;
  approved: number;
  rejected: number;
  needsInfo: number;
  passRate: number | null;
}

export interface HonorYearTrendRow {
  academicYearId: string;
  academicYearName: string;
  registered: number;
  completed: number;
  approved: number;
  rejected: number;
  needsInfo: number;
  passRate: number | null;
}

export interface HonorStatsResponse {
  kpi: HonorStatsKpi;
  byStatus: Record<HonorApplicationStatus, number>;
  byFaculty: HonorFacultyStatRow[];
  byTitle: HonorTitleStatRow[];
  byYear: HonorYearTrendRow[];
}
