// CN 5: Dashboard Thong ke - Bao cao tuyen duong theo Nam hoc & Doan - Hoi khoa (/tuyen-duong/thong-ke)
// 3 bieu do SVG thuan (Cot theo khoa, Tron ty le trang thai, Duong qua cac nam hoc) - khong dung thu vien chart ngoai.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  api,
  ApiError,
  download,
  HonorApplicationStatus,
  HonorMeta,
  HonorStatsResponse,
  qs,
} from '../api';
import { HonorFacultyBarChart, HonorStatusDonutChart, HonorYearLineChart } from '../components/HonorCharts';
import { HONOR_STATUS } from '../format';

export function HonorStats() {
  const [meta, setMeta] = useState<HonorMeta | null>(null);
  const [academicYearId, setAcademicYearId] = useState('');
  const [titleId, setTitleId] = useState('');
  const [facultyUnitId, setFacultyUnitId] = useState('');
  const [className, setClassName] = useState('');
  const [status, setStatus] = useState<'' | HonorApplicationStatus>('');

  const [data, setData] = useState<HonorStatsResponse | null>(null);
  const [error, setError] = useState('');
  const [busyExport, setBusyExport] = useState(false);

  useEffect(() => {
    api<HonorMeta>('GET', `/admin/honor-reports/meta${qs({ academicYearId: academicYearId || undefined })}`)
      .then((m) => {
        setMeta(m);
        if (titleId && !m.titles.some((t) => t.id === titleId)) setTitleId('');
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academicYearId]);

  const params = {
    academicYearId: academicYearId || undefined,
    titleId: titleId || undefined,
    facultyUnitId: facultyUnitId || undefined,
    className: className || undefined,
    status: status || undefined,
  };

  useEffect(() => {
    setError('');
    api<HonorStatsResponse>('GET', `/admin/honor-reports/stats${qs(params)}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Không tải được thống kê tuyên dương.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academicYearId, titleId, facultyUnitId, className, status]);

  async function exportXlsx() {
    setBusyExport(true);
    try {
      await download(`/admin/honor-reports/applications/export.xlsx${qs(params)}`, 'tong-hop-tuyen-duong.xlsx');
      setError('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không xuất được tệp Excel.');
    } finally {
      setBusyExport(false);
    }
  }

  const k = data?.kpi;

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
        <div>
          <h1>Thống kê – Báo cáo tuyên dương</h1>
          <p className="sub">
            Số liệu xét chọn danh hiệu theo năm học và Đoàn – Hội khoa trong phạm vi quản lý.{' '}
            <Link to="/tuyen-duong/tong-hop">Xem danh sách tổng hợp</Link>
          </p>
        </div>
        <button className="btn primary" disabled={busyExport || !data} onClick={exportXlsx}>
          {busyExport ? 'Đang xuất…' : 'Xuất Excel (5 Sheet)'}
        </button>
      </div>

      <div className="card" style={{ paddingBottom: 12 }}>
        <div className="filters">
          <label className="field">
            <span>Năm học</span>
            <select
              value={academicYearId}
              onChange={(e) => {
                setAcademicYearId(e.target.value);
                setTitleId('');
              }}
            >
              <option value="">Tất cả năm học</option>
              {meta?.academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Danh hiệu</span>
            <select value={titleId} onChange={(e) => setTitleId(e.target.value)}>
              <option value="">Tất cả danh hiệu</option>
              {meta?.titles.map((t) => {
                const yr = !academicYearId ? meta.academicYears.find((y) => y.id === t.academicYearId)?.name : null;
                return (
                  <option key={t.id} value={t.id}>
                    {yr ? `${t.name} (${yr})` : t.name}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="field">
            <span>Đoàn – Hội khoa</span>
            <select value={facultyUnitId} onChange={(e) => setFacultyUnitId(e.target.value)}>
              <option value="">Tất cả khoa trong phạm vi</option>
              {meta?.faculties.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Lớp</span>
            <select value={className} onChange={(e) => setClassName(e.target.value)}>
              <option value="">Tất cả lớp</option>
              {meta?.classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Trạng thái hồ sơ</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as '' | HonorApplicationStatus)}>
              <option value="">Tất cả trạng thái</option>
              {Object.entries(HONOR_STATUS).map(([key, [label]]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {!data && !error && <p>Đang tải…</p>}

      {data && k && (
        <>
          <div className="stats six">
            <div className="stat">
              <b>{k.registered.toLocaleString('vi-VN')}</b>
              <span>Tổng hồ sơ đăng ký</span>
              <small>{k.draft} hồ sơ nháp</small>
            </div>
            <div className="stat">
              <b>{k.completed.toLocaleString('vi-VN')}</b>
              <span>Hồ sơ đã hoàn thiện</span>
              <small>{k.pendingReview} đang chờ xét duyệt</small>
            </div>
            <div className="stat">
              <b style={{ color: 'var(--ok-fg)' }}>{k.approved.toLocaleString('vi-VN')}</b>
              <span>Sinh viên đạt danh hiệu</span>
            </div>
            <div className="stat">
              <b>{k.passRate === null ? '—' : `${k.passRate}%`}</b>
              <span>Tỷ lệ đạt</span>
              <small>Trên {k.completed} hồ sơ đã hoàn thiện</small>
            </div>
            <div className="stat">
              <b style={{ color: 'var(--wait-fg)' }}>{k.needsInfo.toLocaleString('vi-VN')}</b>
              <span>Chờ bổ sung thông tin</span>
            </div>
            <div className="stat">
              <b style={{ color: 'var(--err-fg)' }}>{k.rejected.toLocaleString('vi-VN')}</b>
              <span>Chưa đạt</span>
            </div>
          </div>

          <div className="cols2">
            <div className="card">
              <h2>So sánh sinh viên đạt danh hiệu giữa các khoa</h2>
              <HonorFacultyBarChart rows={data.byFaculty} />
            </div>
            <div className="card">
              <h2>Tỷ lệ hồ sơ theo trạng thái</h2>
              <HonorStatusDonutChart byStatus={data.byStatus} />
            </div>
          </div>

          <div className="card">
            <h2>Xu hướng kết quả xét danh hiệu qua các năm học</h2>
            <HonorYearLineChart rows={data.byYear} />
          </div>

          <div className="card">
            <h2>Thống kê theo Đoàn – Hội khoa</h2>
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Đơn vị</th>
                    <th>Đăng ký</th>
                    <th>Đã hoàn thiện</th>
                    <th>Đạt</th>
                    <th>Chưa đạt</th>
                    <th>Chờ bổ sung</th>
                    <th>Tỷ lệ đạt</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byFaculty.map((f) => (
                    <tr key={f.facultyId}>
                      <td>
                        <b>{f.facultyName}</b>
                      </td>
                      <td>{f.registered}</td>
                      <td>{f.completed}</td>
                      <td style={{ color: 'var(--ok-fg)', fontWeight: 600 }}>{f.approved}</td>
                      <td style={{ color: 'var(--err-fg)' }}>{f.rejected}</td>
                      <td style={{ color: 'var(--wait-fg)' }}>{f.needsInfo}</td>
                      <td>{f.passRate === null ? '—' : `${f.passRate}%`}</td>
                    </tr>
                  ))}
                  {data.byFaculty.length === 0 && (
                    <tr>
                      <td colSpan={7} className="sub">
                        Chưa có dữ liệu đơn vị.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h2>Số lượng theo từng danh hiệu</h2>
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>Năm học</th>
                    <th>Danh hiệu</th>
                    <th>Đăng ký</th>
                    <th>Đã hoàn thiện</th>
                    <th>Đạt</th>
                    <th>Chưa đạt</th>
                    <th>Cần bổ sung</th>
                    <th>Tỷ lệ đạt</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byTitle.map((t) => (
                    <tr key={t.titleId}>
                      <td className="nowrap">{t.academicYearName}</td>
                      <td>
                        <b>{t.titleName}</b> <small className="mono">({t.titleCode})</small>
                      </td>
                      <td>{t.registered}</td>
                      <td>{t.completed}</td>
                      <td style={{ color: 'var(--ok-fg)', fontWeight: 600 }}>{t.approved}</td>
                      <td>{t.rejected}</td>
                      <td>{t.needsInfo}</td>
                      <td>{t.passRate === null ? '—' : `${t.passRate}%`}</td>
                    </tr>
                  ))}
                  {data.byTitle.length === 0 && (
                    <tr>
                      <td colSpan={8} className="sub">
                        Chưa có hồ sơ danh hiệu nào khớp bộ lọc.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
