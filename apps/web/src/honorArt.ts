// Kieu du lieu + do chu dung chung cho trinh chinh mau. Moi mau vinh danh deu dua tren anh nen (xem canvas-renderer.ts).
export type HonorLayout = 'PORTRAIT_4_5' | 'SQUARE_1_1' | 'LANDSCAPE_16_9' | 'A4_PRINT' | 'PORTRAIT_3_4' | 'LANDSCAPE_BANNER';
export type HonorType = 'CERTIFICATE' | 'AVATAR_FRAME' | 'BANNER' | 'ROSTER_POSTER';

export interface HonorTextField { x: number; y: number; w: number; h: number; fontSize: number; align: 'left' | 'center' | 'right'; color: string }
export interface HonorPhotoField { x: number; y: number; w: number; h: number; shape: 'RECT' | 'CIRCLE' }
export interface HonorConfig {
  font: { family: string };
  colors: { primary: string; text: string; accent: string };
  fields: {
    awardTitle: HonorTextField; fullName: HonorTextField; className: HonorTextField; faculty: HonorTextField; achievementContent: HonorTextField;
    mssv?: HonorTextField; academicYear?: HonorTextField; studentPhoto?: HonorPhotoField;
  };
  artwork?: boolean;
  signature: { enabled: boolean; label?: string; signerName?: string; signerTitle?: string; box?: { x: number; y: number; w: number; h: number } };
}
export interface HonorData {
  fullName: string; className: string; faculty: string; awardTitle: string; achievementContent: string;
  mssv?: string; academicYear?: string; photoUrl?: string | null;
}

export const LAYOUT_SIZE: Record<HonorLayout, { w: number; h: number }> = {
  PORTRAIT_4_5: { w: 1080, h: 1350 },
  SQUARE_1_1: { w: 1080, h: 1080 },
  LANDSCAPE_16_9: { w: 1920, h: 1080 },
  A4_PRINT: { w: 1240, h: 1754 },
  PORTRAIT_3_4: { w: 1080, h: 1440 },
  LANDSCAPE_BANNER: { w: 1408, h: 735 },
};


export const SAMPLE: HonorData = {
  fullName: 'NGUYỄN VĂN A', className: 'CĐ26A', mssv: '123456', faculty: 'Khoa Công nghệ thông tin', awardTitle: 'SINH VIÊN 5 TỐT',
  achievementContent: 'Đạt danh hiệu Sinh viên 5 tốt: Đạo đức tốt, Học tập tốt, Thể lực tốt, Tình nguyện tốt, Hội nhập tốt.',
  academicYear: 'Năm học 2026–2027',
};

// ---------- vi tri chu mac dinh cho kho giay chua co anh nen (giay tron) ----------
type Row = [number, number, number, number, number]; // x, y, w, h, co chu (px)
interface Spec { photo: { cx: number; cy: number; r: number }; name: Row; klass: Row; faculty: Row; award: Row; content: Row; year: Row }
const PORTRAIT: Spec = {
  photo: { cx: 540, cy: 520, r: 150 },
  name: [90, 700, 900, 100, 72], klass: [90, 806, 900, 52, 34], faculty: [90, 862, 900, 46, 30],
  award: [190, 945, 700, 100, 50], content: [140, 1075, 800, 110, 28], year: [90, 1218, 900, 46, 30],
};
const LANDSCAPE: Spec = {
  photo: { cx: 400, cy: 640, r: 215 },
  name: [790, 400, 960, 100, 70], klass: [790, 506, 960, 52, 34], faculty: [790, 562, 960, 46, 30],
  award: [880, 650, 780, 100, 50], content: [790, 780, 960, 110, 28], year: [790, 925, 960, 46, 30],
};
function scaled(b: Spec, sx: number, sy: number, sf: number): Spec {
  const f = (a: Row): Row => [a[0] * sx, a[1] * sy, a[2] * sx, a[3] * sy, a[4] * sf];
  return { photo: { cx: b.photo.cx * sx, cy: b.photo.cy * sy, r: b.photo.r * sf }, name: f(b.name), klass: f(b.klass), faculty: f(b.faculty), award: f(b.award), content: f(b.content), year: f(b.year) };
}
function specFor(layout: HonorLayout): Spec {
  switch (layout) {
    case 'PORTRAIT_4_5': return PORTRAIT;
    case 'PORTRAIT_3_4': return scaled(PORTRAIT, 1, 1440 / 1350, 1);
    case 'SQUARE_1_1': return scaled(PORTRAIT, 1, 0.8, 0.8);
    case 'A4_PRINT': return scaled(PORTRAIT, 1240 / 1080, 1754 / 1350, 1240 / 1080);
    case 'LANDSCAPE_16_9': return LANDSCAPE;
    case 'LANDSCAPE_BANNER': return scaled(LANDSCAPE, 1408 / 1920, 735 / 1080, 735 / 1080);
  }
}
const round = (n: number, d = 4) => Number(n.toFixed(d));

// Cau hinh khoi dau cho kho giay chua co mau nao dung san: chi dat vi tri chu/anh, khong co trang tri (anh nen do nguoi dung tai len).
export function blankConfig(layout: HonorLayout): HonorConfig {
  const { w: W, h: H } = LAYOUT_SIZE[layout];
  const s = specFor(layout);
  const ink = '#14357a';
  const txt = (a: Row, color: string): HonorTextField => ({ x: round(a[0] / W), y: round(a[1] / H), w: round(a[2] / W), h: round(a[3] / H), fontSize: round((a[4] / H) * 100, 2), align: 'center', color });
  const p = s.photo;
  return {
    font: { family: 'OpenSans' },
    colors: { primary: ink, text: '#202020', accent: '#c99a32' },
    fields: {
      fullName: txt(s.name, ink), className: txt(s.klass, '#202020'), faculty: txt(s.faculty, '#202020'),
      awardTitle: txt(s.award, '#9b1c1c'), achievementContent: txt(s.content, '#202020'), academicYear: txt(s.year, ink),
      studentPhoto: { x: round((p.cx - p.r) / W), y: round((p.cy - p.r) / H), w: round((2 * p.r) / W), h: round((2 * p.r) / H), shape: 'CIRCLE' },
    },
    signature: { enabled: false, box: { x: 0.25, y: 0.89, w: 0.5, h: 0.07 } },
  };
}

// ---------- chu ----------

// do rong gan dung cua Open Sans (the hien tren moi may, khong can do bang canvas)
export function textWidth(text: string, size: number, bold: boolean): number {
  let w = 0;
  for (const ch of text) {
    const upper = ch !== ch.toLowerCase();
    w += ch === ' ' ? 0.27 : upper ? (bold ? 0.72 : 0.68) : /[iljt.,:;!|'’]/.test(ch) ? 0.3 : bold ? 0.62 : 0.57;
  }
  return w * size;
}

export function wrapLines(text: string, maxWidth: number, size: number, bold: boolean): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (textWidth(next, size, bold) <= maxWidth) { cur = next; continue; }
    if (cur) lines.push(cur);
    cur = '';
    for (const ch of Array.from(word)) {
      if (cur && textWidth(cur + ch, size, bold) > maxWidth) {
        lines.push(cur);
        cur = ch;
      } else cur += ch;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// thu nho co chu cho vua khung; het cach thi cat va them "…"
export function fitText(text: string, boxW: number, boxH: number, size: number, bold: boolean, maxLines: number): { lines: string[]; size: number } {
  for (let k = 1; k >= 0.5; k -= 0.05) {
    const sz = size * k;
    const lines = wrapLines(text, boxW, sz, bold);
    const cap = Math.min(maxLines, Math.max(1, Math.floor(boxH / (sz * 1.25))));
    if (lines.length <= cap && lines.every((l) => textWidth(l, sz, bold) <= boxW)) return { lines, size: sz };
  }
  const sz = size * 0.5;
  const cap = Math.min(maxLines, Math.max(1, Math.floor(boxH / (sz * 1.25))));
  const lines = wrapLines(text, boxW, sz, bold).slice(0, cap);
  if (lines.length) {
    let last = lines[lines.length - 1].trimEnd();
    while (last && textWidth(`${last}…`, sz, bold) > boxW) last = Array.from(last).slice(0, -1).join('');
    lines[lines.length - 1] = textWidth('…', sz, bold) <= boxW ? `${last}…` : '';
  }
  return { lines, size: sz };
}
