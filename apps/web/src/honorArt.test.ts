// Kiem tra do chu: tach dong, thu nho co chu, cat '...'
import { describe, expect, it } from 'vitest';
import { blankConfig, fitText, HonorLayout, LAYOUT_SIZE, textWidth, wrapLines } from './honorArt';

const layouts = Object.keys(LAYOUT_SIZE) as HonorLayout[];

describe('blankConfig (giay tron)', () => {
  it.each(layouts)('%s: moi khung nam trong trang, co chu 1..20', (layout) => {
    const c = blankConfig(layout);
    for (const b of Object.values(c.fields)) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(1 + 1e-6);
      expect(b.y + b.h).toBeLessThanOrEqual(1 + 1e-6);
      if ('fontSize' in b) {
        expect(b.fontSize).toBeGreaterThanOrEqual(1);
        expect(b.fontSize).toBeLessThanOrEqual(20);
      }
    }
    expect(c.artwork).toBeUndefined();
  });
});

describe('xu ly chu', () => {
  it('wrapLines tach dong theo do rong, khong dong nao vuot qua', () => {
    const lines = wrapLines('Đạt danh hiệu Sinh viên 5 tốt cấp trường năm học 2026–2027', 400, 28, false);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(textWidth(l, 28, false)).toBeLessThanOrEqual(400);
  });
  it('wrapLines tach ca MSSV/tu dai khong co khoang trang', () => {
    const lines = wrapLines('A'.repeat(80), 200, 20, true);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(textWidth(l, 20, true)).toBeLessThanOrEqual(200);
  });
  it('fitText thu nho co chu cho ten dai ve mot dong', () => {
    const r = fitText('NGUYỄN THỊ HOÀNG KIM NGỌC ANH THƯ', 900, 100, 72, true, 1);
    expect(r.lines).toHaveLength(1);
    expect(r.size).toBeLessThan(72);
    expect(textWidth(r.lines[0], r.size, true)).toBeLessThanOrEqual(900);
  });
  it('fitText cat va them dau ... khi qua dai', () => {
    const r = fitText('x'.repeat(40) + ' ' + 'y'.repeat(200), 300, 40, 30, false, 1);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0].endsWith('…')).toBe(true);
    expect(textWidth(r.lines[0], r.size, false)).toBeLessThanOrEqual(300);
  });
});
