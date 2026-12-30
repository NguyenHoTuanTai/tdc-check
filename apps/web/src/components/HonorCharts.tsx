// 3 bieu do SVG thuan cho Dashboard Thong ke Tuyen duong (CN 5) - khong dung thu vien chart ngoai
import type { HonorApplicationStatus, HonorFacultyStatRow, HonorYearTrendRow } from '../api';

// 1. Bieu do cot: So sanh so luong sinh vien dang ky & dat danh hieu giua cac khoa
export function HonorFacultyBarChart({ rows }: { rows: HonorFacultyStatRow[] }) {
  if (rows.length === 0) return <p className="sub" style={{ margin: 0 }}>Chưa có dữ liệu đơn vị.</p>;

  const maxVal = Math.max(1, ...rows.map((r) => Math.max(r.registered, r.approved)));
  const w = Math.max(520, rows.length * 76 + 64);
  const h = 250;
  const padL = 42;
  const padR = 16;
  const padT = 22;
  const padB = 56;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const step = plotW / rows.length;
  const barW = Math.min(22, Math.max(10, step * 0.28));
  const ticks = [0, Math.ceil(maxVal / 2), maxVal];

  return (
    <div className="tablewrap">
      <div className="legend">
        <span><i style={{ background: '#9ab9eb' }} />Đăng ký</span>
        <span><i style={{ background: '#1c6b45' }} />Đạt danh hiệu</span>
      </div>
      <svg
        className="chart-svg"
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label="Biểu đồ cột so sánh số lượng sinh viên đạt danh hiệu giữa các khoa"
      >
        {ticks.map((t) => {
          const y = padT + plotH - (t / maxVal) * plotH;
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#eaeef4" strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#5b6678">{t}</text>
            </g>
          );
        })}

        {rows.map((r, i) => {
          const cx = padL + step * i + step / 2;
          const regH = (r.registered / maxVal) * plotH;
          const appH = (r.approved / maxVal) * plotH;
          const regY = padT + plotH - regH;
          const appY = padT + plotH - appH;
          const shortLabel = r.facultyCode || r.facultyName.replace(/^Khoa\s+/i, '').slice(0, 10);

          return (
            <g key={r.facultyId}>
              <rect x={cx - barW - 2} y={regY} width={barW} height={regH} rx={4} fill="#9ab9eb">
                <title>{`${r.facultyName}: ${r.registered} đăng ký`}</title>
              </rect>
              {r.registered > 0 && (
                <text x={cx - barW / 2 - 2} y={regY - 4} textAnchor="middle" fontSize="11" fill="#5b6678">
                  {r.registered}
                </text>
              )}
              <rect x={cx + 2} y={appY} width={barW} height={appH} rx={4} fill="#1c6b45">
                <title>{`${r.facultyName}: ${r.approved} đạt danh hiệu`}</title>
              </rect>
              {r.approved > 0 && (
                <text x={cx + barW / 2 + 2} y={appY - 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#1c6b45">
                  {r.approved}
                </text>
              )}
              <text x={cx} y={h - padB + 18} textAnchor="middle" fontSize="12" fill="#13213c">
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// 2. Bieu do tron (Donut): Ty le ho so Dat, Chua dat, Can bo sung, Cho xet, Nhap
export function HonorStatusDonutChart({ byStatus }: { byStatus: Record<HonorApplicationStatus, number> }) {
  const segments = [
    { key: 'APPROVED', label: 'Đạt danh hiệu', count: byStatus.APPROVED ?? 0, color: '#1c6b45' },
    { key: 'REJECTED', label: 'Chưa đạt', count: byStatus.REJECTED ?? 0, color: '#a12a2a' },
    { key: 'NEEDS_INFO', label: 'Cần bổ sung', count: byStatus.NEEDS_INFO ?? 0, color: '#d98a1c' },
    {
      key: 'PENDING',
      label: 'Đang chờ xét duyệt',
      count: (byStatus.SUBMITTED ?? 0) + (byStatus.FACULTY_REVIEWED ?? 0),
      color: '#1f66d1',
    },
    { key: 'DRAFT', label: 'Nháp', count: byStatus.DRAFT ?? 0, color: '#9aa5b8' },
  ];

  const total = segments.reduce((sum, s) => sum + s.count, 0);
  const r = 64;
  const cx = 86;
  const cy = 86;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="donut-wrap">
      <svg
        width="172"
        height="172"
        viewBox="0 0 172 172"
        role="img"
        aria-label="Biểu đồ tròn tỷ lệ hồ sơ theo trạng thái xét duyệt"
      >
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#eef1f5" strokeWidth={24} />
        {total > 0 &&
          segments
            .filter((s) => s.count > 0)
            .map((s) => {
              const frac = s.count / total;
              const dash = frac * circumference;
              const currentOffset = offset;
              offset += dash;
              return (
                <circle
                  key={s.key}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={24}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-currentOffset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                >
                  <title>{`${s.label}: ${s.count} (${Math.round(frac * 1000) / 10}%)`}</title>
                </circle>
              );
            })}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize="24" fontWeight="700" fill="#0b3a86">
          {total}
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize="12" fill="#5b6678">
          hồ sơ
        </text>
      </svg>

      <ul className="donut-legend">
        {segments.map((s) => {
          const pct = total > 0 ? Math.round((s.count / total) * 1000) / 10 : 0;
          return (
            <li key={s.key}>
              <span>
                <i className="donut-dot" style={{ background: s.color }} />
                {s.label}
              </span>
              <b>
                {s.count} <small style={{ color: '#5b6678', fontWeight: 400 }}>({pct}%)</small>
              </b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// 3. Bieu do duong: Theo doi ket qua dang ky va dat danh hieu qua cac nam hoc
export function HonorYearLineChart({ rows }: { rows: HonorYearTrendRow[] }) {
  if (rows.length === 0) return <p className="sub" style={{ margin: 0 }}>Chưa có dữ liệu năm học.</p>;

  const w = 640;
  const h = 240;
  const padL = 44;
  const padR = 28;
  const padT = 24;
  const padB = 42;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const maxVal = Math.max(1, ...rows.map((r) => Math.max(r.registered, r.approved)));
  const ticks = [0, Math.ceil(maxVal / 2), maxVal];

  const xOf = (i: number) => (rows.length === 1 ? padL + plotW / 2 : padL + (i / (rows.length - 1)) * plotW);
  const yOf = (v: number) => padT + plotH - (v / maxVal) * plotH;

  const regPoints = rows.map((r, i) => `${xOf(i)},${yOf(r.registered)}`).join(' ');
  const appPoints = rows.map((r, i) => `${xOf(i)},${yOf(r.approved)}`).join(' ');

  return (
    <div className="tablewrap">
      <div className="legend">
        <span><i style={{ background: '#1f66d1' }} />Tổng đăng ký</span>
        <span><i style={{ background: '#1c6b45' }} />Đạt danh hiệu</span>
      </div>
      <svg
        className="chart-svg"
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label="Biểu đồ đường theo dõi kết quả xét danh hiệu qua các năm học"
      >
        {ticks.map((t) => {
          const y = yOf(t);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#eaeef4" strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#5b6678">{t}</text>
            </g>
          );
        })}

        {rows.length > 1 && (
          <>
            <polyline fill="none" stroke="#1f66d1" strokeWidth={2.5} points={regPoints} />
            <polyline fill="none" stroke="#1c6b45" strokeWidth={2.5} points={appPoints} />
          </>
        )}

        {rows.map((r, i) => {
          const x = xOf(i);
          const yReg = yOf(r.registered);
          const yApp = yOf(r.approved);
          return (
            <g key={r.academicYearId}>
              <circle cx={x} cy={yReg} r={4.5} fill="#1f66d1">
                <title>{`${r.academicYearName} — Đăng ký: ${r.registered}`}</title>
              </circle>
              <text x={x} y={yReg - 9} textAnchor="middle" fontSize="11" fill="#1f66d1">
                {r.registered}
              </text>
              <circle cx={x} cy={yApp} r={4.5} fill="#1c6b45">
                <title>{`${r.academicYearName} — Đạt: ${r.approved}`}</title>
              </circle>
              <text x={x} y={Math.min(h - padB - 4, yApp + 16)} textAnchor="middle" fontSize="11" fontWeight="700" fill="#1c6b45">
                {r.approved}
              </text>
              <text x={x} y={h - 14} textAnchor="middle" fontSize="12" fill="#13213c">
                {r.academicYearName}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
