// Unit & component test cho CN 3 (Tong hop) va CN 5 (Thong ke + 3 bieu do SVG thuan)
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HonorFacultyBarChart, HonorStatusDonutChart, HonorYearLineChart } from './components/HonorCharts';
import { HONOR_CRITERION_STATUS, HONOR_STATUS, HonorCriterionBadge, HonorStatusBadge } from './format';

vi.mock('./api', async () => {
  const actual = await vi.importActual<typeof import('./api')>('./api');
  return {
    ...actual,
    api: vi.fn(),
    download: vi.fn(),
  };
});

import * as apiMod from './api';
import { HonorResultsSummary } from './pages/HonorResultsSummary';
import { HonorStats } from './pages/HonorStats';

describe('Tuyen duong CN 3 & CN 5 (Web)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cac trang thai ho so & tieu chi deu co nhan tieng Viet va badge dung mau', () => {
    expect(Object.keys(HONOR_STATUS)).toHaveLength(6);
    expect(Object.keys(HONOR_CRITERION_STATUS)).toHaveLength(4);

    const { rerender } = render(<HonorStatusBadge status="APPROVED" />);
    expect(screen.getByText('Đạt').className).toContain('ok');
    rerender(<HonorStatusBadge status="NEEDS_INFO" />);
    expect(screen.getByText('Bổ sung thông tin').className).toContain('wait');

    const { unmount } = render(<HonorCriterionBadge status="FAILED" />);
    expect(screen.getByText('Chưa đạt').className).toContain('err');
    unmount();
  });

  it('3 bieu do SVG thuan render dung nhan va so lieu', () => {
    render(
      <div>
        <HonorFacultyBarChart
          rows={[
            {
              facultyId: 'f1',
              facultyCode: 'CNTT',
              facultyName: 'Khoa Công nghệ thông tin',
              registered: 20,
              completed: 18,
              pendingReview: 2,
              needsInfo: 3,
              approved: 12,
              rejected: 1,
              passRate: 66.7,
            },
          ]}
        />
        <HonorStatusDonutChart
          byStatus={{ DRAFT: 2, SUBMITTED: 2, FACULTY_REVIEWED: 0, NEEDS_INFO: 3, APPROVED: 12, REJECTED: 1 }}
        />
        <HonorYearLineChart
          rows={[
            { academicYearId: 'y1', academicYearName: '2024-2025', registered: 10, completed: 10, approved: 7, rejected: 3, needsInfo: 0, passRate: 70 },
            { academicYearId: 'y2', academicYearName: '2025-2026', registered: 20, completed: 18, approved: 12, rejected: 1, needsInfo: 3, passRate: 66.7 },
          ]}
        />
      </div>,
    );

    expect(screen.getByRole('img', { name: /Biểu đồ cột/i })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Biểu đồ tròn/i })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Biểu đồ đường/i })).toBeTruthy();
    expect(screen.getByText('CNTT')).toBeTruthy();
    expect(screen.getByText('2024-2025')).toBeTruthy();
    expect(screen.getByText('2025-2026')).toBeTruthy();
  });

  it('trang /tuyen-duong/tong-hop (HonorResultsSummary) tai 6 tab, bang tong hop va nut Xuat Excel', async () => {
    vi.mocked(apiMod.api).mockImplementation(async (_m, path) => {
      if (path.startsWith('/admin/honor-reports/meta')) {
        return {
          academicYears: [{ id: 'y1', name: '2025-2026', lockedAt: null }],
          titles: [{ id: 't1', academicYearId: 'y1', code: 'SV5T', name: 'Sinh viên 5 tốt', lockedAt: null }],
          faculties: [{ id: 'f1', code: 'CNTT', name: 'Khoa Công nghệ thông tin' }],
          classes: ['CD24TT1'],
        };
      }
      return {
        items: [
          {
            id: 'a1',
            mssv: '24001IT0001',
            fullName: 'Nguyễn Văn An',
            className: 'CD24TT1',
            faculty: { id: 'f1', code: 'CNTT', name: 'Khoa Công nghệ thông tin' },
            academicYear: { id: 'y1', name: '2025-2026' },
            title: { id: 't1', code: 'SV5T', name: 'Sinh viên 5 tốt', lockedAt: null },
            status: 'APPROVED',
            honorHighlight: 'Giải nhất Olympic Tin học',
            decisionNote: null,
            submittedAt: '2026-05-01T00:00:00Z',
            reviewedAt: '2026-05-10T00:00:00Z',
            criteriaSummary: { total: 5, passed: 5, failed: 0, needsInfo: 0, pending: 0 },
            reference: { approvedAttendanceCount: 6, totalDrl: 30, hasFraudFlag: false },
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        counts: { all: 1, completed: 1, pendingReview: 0, needsInfo: 0, approved: 1, rejected: 0, draft: 0 },
      };
    });

    render(
      <MemoryRouter>
        <HonorResultsSummary />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText('Nguyễn Văn An')).toBeTruthy());
    expect(screen.getByText('24001IT0001')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Xuất Excel \(5 Sheet\)/i })).toBeTruthy();
  });

  it('trang /tuyen-duong/thong-ke (HonorStats) hien thi KPI, 3 bieu do SVG va bang theo khoa', async () => {
    vi.mocked(apiMod.api).mockImplementation(async (_m, path) => {
      if (path.startsWith('/admin/honor-reports/meta')) {
        return { academicYears: [], titles: [], faculties: [], classes: [] };
      }
      return {
        kpi: { registered: 15, completed: 12, pendingReview: 2, needsInfo: 1, approved: 8, rejected: 1, draft: 3, passRate: 66.7 },
        byStatus: { DRAFT: 3, SUBMITTED: 2, FACULTY_REVIEWED: 0, NEEDS_INFO: 1, APPROVED: 8, REJECTED: 1 },
        byFaculty: [
          {
            facultyId: 'f1',
            facultyCode: 'CNTT',
            facultyName: 'Khoa Công nghệ thông tin',
            registered: 15,
            completed: 12,
            pendingReview: 2,
            needsInfo: 1,
            approved: 8,
            rejected: 1,
            passRate: 66.7,
          },
        ],
        byTitle: [
          {
            titleId: 't1',
            titleCode: 'SV5T',
            titleName: 'Sinh viên 5 tốt',
            academicYearId: 'y1',
            academicYearName: '2025-2026',
            registered: 15,
            completed: 12,
            approved: 8,
            rejected: 1,
            needsInfo: 1,
            passRate: 66.7,
          },
        ],
        byYear: [
          { academicYearId: 'y1', academicYearName: '2025-2026', registered: 15, completed: 12, approved: 8, rejected: 1, needsInfo: 1, passRate: 66.7 },
        ],
      };
    });

    render(
      <MemoryRouter>
        <HonorStats />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText('Khoa Công nghệ thông tin')).toBeTruthy());
    expect(screen.getAllByText('66.7%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('img', { name: /Biểu đồ cột/i })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Biểu đồ tròn/i })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Biểu đồ đường/i })).toBeTruthy();
  });
});
