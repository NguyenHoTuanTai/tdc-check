// CN 3: Tong hop danh sach tuyen duong danh hieu & xuat Excel 5 Sheet dong (/tuyen-duong)
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  api,
  ApiError,
  download,
  HonorApplicationPreview,
  HonorApplicationStatus,
  HonorBucket,
  HonorMeta,
  HonorSummaryResponse,
  qs,
} from '../api';
import { fmt, HONOR_STATUS, HonorCriterionBadge, HonorStatusBadge } from '../format';

const LIMIT = 20;

const BUCKET_TABS: Array<{ key: HonorBucket; label: string; countKey: keyof HonorSummaryResponse['counts'] }> = [
  { key: 'ALL', label: 'Tất cả đăng ký', countKey: 'all' },
  { key: 'COMPLETED', label: 'Đã hoàn thiện', countKey: 'completed' },
  { key: 'PENDING_REVIEW', label: 'Chờ xét duyệt', countKey: 'pendingReview' },
  { key: 'NEEDS_INFO', label: 'Cần bổ sung', countKey: 'needsInfo' },
  { key: 'APPROVED', label: 'Đạt danh hiệu', countKey: 'approved' },
  { key: 'REJECTED', label: 'Chưa đạt', countKey: 'rejected' },
];

export function HonorResultsSummary() {
  const [meta, setMeta] = useState<HonorMeta | null>(null);
  const [academicYearId, setAcademicYearId] = useState('');
  const [titleId, setTitleId] = useState('');
  const [facultyUnitId, setFacultyUnitId] = useState('');
  const [className, setClassName] = useState('');
  const [status, setStatus] = useState<'' | HonorApplicationStatus>('');
  const [bucket, setBucket] = useState<HonorBucket>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<HonorSummaryResponse | null>(null);
  const [error, setError] = useState('');
  const [busyExport, setBusyExport] = useState(false);

  const [preview, setPreview] = useState<HonorApplicationPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    api<HonorMeta>('GET', `/admin/honor-reports/meta${qs({ academicYearId: academicYearId || undefined })}`)
      .then((m) => {
        setMeta(m);
        if (titleId && !m.titles.some((t) => t.id === titleId)) setTitleId('');
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academicYearId]);

  const filterParams = {
    academicYearId: academicYearId || undefined,
    titleId: titleId || undefined,
    facultyUnitId: facultyUnitId || undefined,
    className: className || undefined,
    status: status || undefined,
    bucket: status ? undefined : bucket,
    q: search.trim() || undefined,
  };

  const load = useCallback(async () => {
    try {
      const res = await api<HonorSummaryResponse>(
        'GET',
        `/admin/honor-reports/applications${qs({ ...filterParams, page, limit: LIMIT })}`,
      );
      setData(res);
      setError('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không tải được danh sách tổng hợp tuyên dương.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academicYearId, titleId, facultyUnitId, className, status, bucket, search, page]);

  useEffect(() => {
    load();
  }, [load]);

  async function exportXlsx() {
    setBusyExport(true);
    try {
      await download(`/admin/honor-reports/applications/export.xlsx${qs(filterParams)}`, 'tong-hop-tuyen-duong.xlsx');
      setError('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không xuất được tệp Excel.');
    } finally {
      setBusyExport(false);
    }
  }

  async function openPreview(id: string) {
    setPreviewLoading(true);
    try {
      setPreview(await api<HonorApplicationPreview>('GET', `/admin/honor-reports/applications/${id}/preview`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không tải được chi tiết hồ sơ.');
    } finally {
      setPreviewLoading(false);
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
        <div>
          <h1>Tổng hợp tuyên dương danh hiệu</h1>
          <p className="sub">
            Theo dõi kết quả xét chọn và xuất Excel 5 Sheet động.{' '}
            <Link to="/tuyen-duong/thong-ke">Xem thống kê – báo cáo</Link>
          </p>
        </div>
        <button className="btn primary" disabled={busyExport || !data} onClick={exportXlsx}>
          {busyExport ? 'Đang xuất…' : 'Xuất Excel (5 Sheet)'}
        </button>
      </div>

      <div className="tabs" role="tablist" aria-label="Nhóm danh sách hồ sơ">
        {BUCKET_TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={!status && bucket === t.key}
            className={!status && bucket === t.key ? 'on' : ''}
            onClick={() => {
              setStatus('');
              setBucket(t.key);
              setPage(1);
            }}
          >
            {t.label}
            {data && <span className="tab-count">{data.counts[t.countKey]}</span>}
          </button>
        ))}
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
                setPage(1);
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
            <select
              value={titleId}
              onChange={(e) => {
                setTitleId(e.target.value);
                setPage(1);
              }}
            >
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
            <select
              value={facultyUnitId}
              onChange={(e) => {
                setFacultyUnitId(e.target.value);
                setPage(1);
              }}
            >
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
            <select
              value={className}
              onChange={(e) => {
                setClassName(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả lớp</option>
              {meta?.classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Trạng thái chi tiết</span>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as '' | HonorApplicationStatus);
                setPage(1);
              }}
            >
              <option value="">Theo tab đang chọn</option>
              {Object.entries(HONOR_STATUS).map(([k, [label]]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Tìm MSSV / Họ tên</span>
            <input
              type="search"
              placeholder="Nhập MSSV, họ tên hoặc lớp…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>

        <p className="hint" style={{ marginTop: 0 }}>
          {titleId
            ? 'Đang chọn 1 danh hiệu cụ thể: Xuất Excel sẽ tự động sinh đủ từng cột tiêu chí (gồm tiêu chí cứng) ở Sheet 1.'
            : 'Đang xem tất cả danh hiệu: Xuất Excel sẽ hiển thị cột Danh hiệu & Tiến độ tiêu chí ở Sheet 1. Chọn 1 danh hiệu nếu cần tách từng cột tiêu chí.'}
        </p>
      </div>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      <div className="card tablewrap">
        {!data && !error && <p>Đang tải…</p>}
        {data && data.items.length === 0 && (
          <p className="sub" style={{ margin: 0 }}>
            Chưa có hồ sơ tuyên dương nào khớp bộ lọc hiện tại.
          </p>
        )}
        {data && data.items.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>MSSV</th>
                <th>Họ tên</th>
                <th>Lớp</th>
                <th>Đoàn – Hội khoa</th>
                <th>Danh hiệu</th>
                <th>Tiêu chí</th>
                <th>Tham chiếu ĐRL</th>
                <th>Kết quả</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.id}>
                  <td className="mono">{item.mssv}</td>
                  <td>
                    <b>{item.fullName}</b>
                    {item.honorHighlight && (
                      <div className="hint" style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        ★ {item.honorHighlight}
                      </div>
                    )}
                  </td>
                  <td>{item.className}</td>
                  <td>{item.faculty.name}</td>
                  <td>
                    <div>{item.title.name}</div>
                    <small style={{ color: 'var(--muted)' }}>{item.academicYear.name}</small>
                  </td>
                  <td>
                    <b>
                      {item.criteriaSummary.passed}/{item.criteriaSummary.total}
                    </b>{' '}
                    <small style={{ color: 'var(--muted)' }}>Đạt</small>
                    {item.criteriaSummary.needsInfo > 0 && (
                      <div>
                        <span className="flag info">{item.criteriaSummary.needsInfo} cần bổ sung</span>
                      </div>
                    )}
                  </td>
                  <td>
                    <span>{item.reference.totalDrl} điểm</span>
                    <div className="hint" style={{ marginTop: 0 }}>
                      {item.reference.approvedAttendanceCount} lượt duyệt
                    </div>
                    {item.reference.hasFraudFlag && <span className="flag">Cảnh báo gian lận</span>}
                  </td>
                  <td>
                    <HonorStatusBadge status={item.status} />
                  </td>
                  <td>
                    <button className="link" onClick={() => openPreview(item.id)}>
                      Xem nhanh
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {data && (
          <div className="pager">
            <span>
              Tổng {data.total} hồ sơ · Trang {data.page} / {totalPages}
            </span>
            <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Trước
            </button>
            <button className="btn" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              Sau
            </button>
          </div>
        )}
      </div>

      {(preview || previewLoading) && (
        <div
          className="drawer-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết hồ sơ tuyên dương"
          onClick={() => {
            if (!previewLoading) setPreview(null);
          }}
        >
          <div className="drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <h2>{preview ? preview.fullName : 'Đang tải hồ sơ…'}</h2>
                {preview && (
                  <p className="sub" style={{ margin: '4px 0 0' }}>
                    <span className="mono">{preview.mssv}</span> · {preview.className} · {preview.faculty.name}
                  </p>
                )}
              </div>
              <button className="btn" onClick={() => setPreview(null)}>
                Đóng
              </button>
            </div>

            {previewLoading && <p>Đang tải chi tiết…</p>}
            {preview && !previewLoading && (
              <>
                <dl className="kv" style={{ marginTop: 12 }}>
                  <dt>Danh hiệu</dt>
                  <dd>
                    <b>{preview.title.name}</b> ({preview.academicYear.name})
                  </dd>
                  <dt>Trạng thái</dt>
                  <dd>
                    <HonorStatusBadge status={preview.status} />
                  </dd>
                  <dt>Tham chiếu</dt>
                  <dd>
                    {preview.reference.totalDrl} ĐRL ({preview.reference.approvedAttendanceCount} lượt đã duyệt)
                    {preview.reference.hasFraudFlag && (
                      <span className="flag" style={{ marginLeft: 8 }}>
                        Có cờ gian lận điểm danh
                      </span>
                    )}
                  </dd>
                  {preview.submittedAt && (
                    <>
                      <dt>Ngày nộp</dt>
                      <dd>{fmt(preview.submittedAt)}</dd>
                    </>
                  )}
                  {preview.reviewedAt && (
                    <>
                      <dt>Ngày duyệt</dt>
                      <dd>{fmt(preview.reviewedAt)}</dd>
                    </>
                  )}
                  {preview.decisionNote && (
                    <>
                      <dt>Nhận xét chung</dt>
                      <dd>{preview.decisionNote}</dd>
                    </>
                  )}
                </dl>

                {preview.honorHighlight && (
                  <>
                    <h3>Nội dung chọn vinh danh</h3>
                    <div className="highlight-box">{preview.honorHighlight}</div>
                  </>
                )}

                <h3>Kết quả từng tiêu chí ({preview.criteria.length})</h3>
                {preview.criteria.length === 0 ? (
                  <p className="sub">Danh hiệu chưa có tiêu chí nào.</p>
                ) : (
                  <ul className="history">
                    {preview.criteria.map((c) => (
                      <li key={c.criterionId}>
                        <div className="row" style={{ justifyContent: 'space-between' }}>
                          <b>
                            {c.isHard && <span className="flag info">Cứng</span>} {c.name}
                          </b>
                          <HonorCriterionBadge status={c.reviewStatus} />
                        </div>
                        {c.content && <div style={{ fontSize: 14, marginTop: 4 }}>{c.content}</div>}
                        {(c.achievedPeriod || c.confirmingUnit) && (
                          <div className="hint" style={{ marginTop: 2 }}>
                            {[c.achievedPeriod, c.confirmingUnit].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        {c.reviewNote && (
                          <div className="hint" style={{ color: 'var(--wait-fg)' }}>
                            Góp ý: {c.reviewNote}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
