import { BadRequestException, Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { join } from 'path';
import { tmpdir } from 'os';
import { mkdir } from 'fs/promises';
import fontkit from 'fontkit';
import { HonorTemplateConfig, TemplateTextField } from '../honor-templates/honor-template.entity';

export interface HonorRenderStudent { mssv: string; fullName: string; className: string; faculty: string; awardTitle: string; academicYear?: string; achievementContent: string; photoData?: string | null }
export type HonorRenderFormat = 'PDF' | 'PNG' | 'JPG';

const academicYearLabel = (value:string) => value && !value.toLowerCase().startsWith('\u006e\u0103m h\u1ecdc ') ? `\u004e\u0103m h\u1ecdc ${value}` : value;

function fitText(font: any, value: string, box: TemplateTextField, pageWidth: number, pageHeight: number) {
  const width = box.w * pageWidth;
  const height = box.h * pageHeight;
  const maxLines = Math.max(1, box.maxLines ?? 8);
  const wrap = (fontSize: number) => {
    const lines: string[] = [];
    const measure = (text: string) => font.layout(text).advanceWidth * fontSize / font.unitsPerEm;
    for (const paragraph of value.split(/\r?\n/)) {
      let current = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const candidate = current ? `${current} ${word}` : word;
        if (measure(candidate) <= width) { current = candidate; continue; }
        if (current) lines.push(current);
        let piece = '';
        for (const char of Array.from(word)) {
          if (piece && measure(piece + char) > width) { lines.push(piece); piece = char; }
          else piece += char;
        }
        current = piece;
      }
      if (current || !paragraph) lines.push(current);
    }
    return lines;
  };
  const initial = Math.max(8, (box.fontSize / 100) * pageHeight);
  for (let fontSize = initial; fontSize >= 8; fontSize *= .92) {
    const lines = wrap(fontSize);
    const rows = Math.max(1, Math.min(maxLines, Math.floor(height / (fontSize * 1.2))));
    if (lines.length <= rows) return { lines, fontSize };
  }
  const fontSize = 8;
  const rows = Math.max(1, Math.min(maxLines, Math.floor(height / (fontSize * 1.2))));
  const wrapped = wrap(fontSize);
  const lines = wrapped.slice(0, rows);
  if (wrapped.length > rows && lines.length) {
    let last = lines[lines.length - 1].trimEnd();
    while (last && font.layout(`${last}…`).advanceWidth * fontSize / font.unitsPerEm > width) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last}…`;
  }
  return { lines, fontSize };
}

async function loadSharp() {
  const cache = join(tmpdir(), 'honor-fontconfig-cache');
  await mkdir(cache, { recursive: true });
  process.env.XDG_CACHE_HOME ??= cache;
  return (await import('sharp')).default;
}

@Injectable()
export class HonorPdfService {
  async renderOutput(config: HonorTemplateConfig, layout: string, students: HonorRenderStudent[], format: HonorRenderFormat, background?: { mimeType: string; data: Buffer } | null, templateType?: string): Promise<Buffer> {
    const sharp = await loadSharp();
    if (format !== 'PDF' && templateType === 'ROSTER_POSTER' && students.length > 36) throw new BadRequestException('Poster PNG/JPG hỗ trợ tối đa 36 sinh viên mỗi ảnh.');
    if (format === 'PDF') {
      const normalizedBackground = background && !['image/png', 'image/jpeg'].includes(background.mimeType)
        ? { mimeType: 'image/png', data: await sharp(background.data).png().toBuffer() } : background;
      const normalizedStudents = await Promise.all(students.map(async (s) => {
        if (!s.photoData) return s;
        const [header, encoded] = s.photoData.split(',');
        if (header === 'data:image/png;base64' || header === 'data:image/jpeg;base64') return s;
        const png = await sharp(Buffer.from(encoded, 'base64')).png().toBuffer();
        return { ...s, photoData: `data:image/png;base64,${png.toString('base64')}` };
      }));
      return this.render(config, layout, normalizedStudents, normalizedBackground, templateType);
    }
    if (students.length > 1 && templateType !== 'ROSTER_POSTER') throw new BadRequestException('Xuất PNG/JPG cá nhân chỉ nhận một sinh viên mỗi lần; xuất hàng loạt dùng PDF nhiều trang hoặc chọn mẫu poster danh sách.');
    const [width, height] = layout === 'LANDSCAPE_16_9' ? [3200, 1800] : layout === 'SQUARE_1_1' ? [2400, 2400] : layout === 'PORTRAIT_4_5' ? [2400, 3000] : [2480, 3508];
    const fontDir = join(__dirname, '..', '..', 'assets', 'fonts');
    const logo = (await import('node:fs/promises')).readFile(join(__dirname, '..', '..', 'assets', 'brand', 'cum3logo.png'));
    const [regularFont, boldFont, logoData] = await Promise.all([
      Promise.resolve(fontkit.openSync(join(fontDir, 'OpenSans-Regular.ttf'))),
      Promise.resolve(fontkit.openSync(join(fontDir, 'OpenSans-Bold.ttf'))), logo,
    ]);
    const normalizedBackground = background && background.mimeType !== 'image/png'
      ? { mimeType: 'image/png', data: await sharp(background.data).png().toBuffer() } : background;
    const normalizedStudents = await Promise.all(students.map(async (s) => {
      if (!s.photoData || s.photoData.startsWith('data:image/png;base64,')) return s;
      const bytes = Buffer.from(s.photoData.split(',')[1], 'base64'); const png = await sharp(bytes).png().toBuffer();
      return { ...s, photoData: `data:image/png;base64,${png.toString('base64')}` };
    }));
    const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
    const image = (mime: string, data: Buffer) => `data:${mime};base64,${data.toString('base64')}`;
    const outlineLine = (text: string, font: any, x: number, baseline: number, size: number, color: string, anchor: 'start' | 'middle' | 'end') => {
      const run = font.layout(text); const scale = size / font.unitsPerEm;
      let cursor = x - (anchor === 'middle' ? run.advanceWidth * scale / 2 : anchor === 'end' ? run.advanceWidth * scale : 0);
      return run.glyphs.map((glyph: any, i: number) => {
        const position = run.positions[i]; const gx = cursor + position.xOffset * scale; const gy = baseline - position.yOffset * scale;
        cursor += position.xAdvance * scale;
        return `<path d="${glyph.path.toSVG()}" transform="translate(${gx} ${gy}) scale(${scale} ${-scale})" fill="${esc(color)}"/>`;
      }).join('');
    };
    const rosterSvg = () => {
      const items: string[] = [];
      if (normalizedBackground) items.push(`<image href="${image(normalizedBackground.mimeType, normalizedBackground.data)}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"/>`);
      items.push(`<rect x="${width*.025}" y="${height*.02}" width="${width*.95}" height="${height*.96}" fill="none" stroke="${esc(config.colors.accent)}" stroke-width="${Math.max(6,width*.005)}"/>`);
      items.push(`<rect x="0" y="0" width="${width}" height="${height * .16}" fill="${esc(config.colors.primary)}"/><rect x="0" y="${height * .16}" width="${width}" height="${height * .012}" fill="${esc(config.colors.accent)}"/>`);
      const first = normalizedStudents[0];
      const title = first?.awardTitle ?? 'DANH SÁCH VINH DANH';
      items.push(outlineLine(title, boldFont, width * .5, height * .09, height * .05, '#ffffff', 'middle'));
      if (first?.academicYear) items.push(outlineLine(academicYearLabel(first.academicYear), regularFont, width * .5, height * .14, height * .025, '#ffffff', 'middle'));
      const shown = normalizedStudents.slice(0, 36); const top = height * .22; const rowHeight = height * .72 / Math.max(1, shown.length);
      shown.forEach((s, index) => {
        const y = top + index * rowHeight;
        if (index % 2 === 0) items.push(`<rect x="${width * .07}" y="${y}" width="${width * .86}" height="${rowHeight}" fill="#f2f5f9"/>`);
        const primary = config.colors.primary;
        items.push(outlineLine(`${index + 1}. ${s.fullName}`, boldFont, width * .1, y + rowHeight * .42, Math.min(rowHeight * .36, height * .025), primary, 'start'));
        items.push(outlineLine(`${s.mssv} · ${s.className} · ${s.faculty}`, regularFont, width * .13, y + rowHeight * .8, Math.min(rowHeight * .25, height * .018), primary, 'start'));
      });
      items.push(`<image href="${image('image/png', logoData)}" x="${width * 0.065}" y="${height * 0.065}" width="${width * 0.075}" height="${height * 0.05}" preserveAspectRatio="xMidYMid slice"/>`);
      return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fbf8ef"/>${items.join('')}</svg>`;
    };
    const pages = templateType === 'ROSTER_POSTER' ? [rosterSvg()] : normalizedStudents.map((s) => {
      const items: string[] = [];
      if (normalizedBackground) items.push(`<image href="${image(normalizedBackground.mimeType, normalizedBackground.data)}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"/>`);
      if (!normalizedBackground && templateType === 'CERTIFICATE') {
        items.push(`<rect x="${width*.018}" y="${height*.018}" width="${width*.964}" height="${height*.964}" fill="none" stroke="${esc(config.colors.accent)}" stroke-width="${Math.max(8,width*.006)}"/><rect x="${width*.035}" y="${height*.035}" width="${width*.93}" height="${height*.93}" fill="none" stroke="${esc(config.colors.primary)}" stroke-width="${Math.max(3,width*.002)}"/>`);
        items.push(`<rect x="${width*.04}" y="${height*.04}" width="${width*.92}" height="${height*.105}" fill="${esc(config.colors.primary)}"/><rect x="${width*.04}" y="${height*.137}" width="${width*.92}" height="${height*.009}" fill="${esc(config.colors.accent)}"/>`);
        for (const [x,y] of [[.052,.052],[.932,.052],[.052,.105],[.932,.105]]) items.push(`<rect x="${width*x}" y="${height*y}" width="${width*.038}" height="${height*.004}" fill="${esc(config.colors.accent)}"/><rect x="${width*x}" y="${height*y}" width="${width*.004}" height="${height*.038}" fill="${esc(config.colors.accent)}"/>`);
        const medalX=width*.9,medalY=height*.091,medalR=Math.min(width,height)*.034;
        items.push(`<circle cx="${medalX}" cy="${medalY}" r="${medalR}" fill="${esc(config.colors.accent)}"/><circle cx="${medalX}" cy="${medalY}" r="${medalR*.77}" fill="#fff8e7"/><circle cx="${medalX}" cy="${medalY}" r="${medalR*.59}" fill="${esc(config.colors.primary)}"/><circle cx="${medalX}" cy="${medalY}" r="${medalR*.18}" fill="${esc(config.colors.accent)}"/><rect x="${medalX-medalR*.52}" y="${medalY+medalR*.68}" width="${medalR*.42}" height="${medalR*.9}" fill="${esc(config.colors.accent)}"/><rect x="${medalX+medalR*.1}" y="${medalY+medalR*.68}" width="${medalR*.42}" height="${medalR*.9}" fill="${esc(config.colors.accent)}"/>`);
        items.push(outlineLine('VINH DANH',boldFont,width*.49,height*.084,height*.032,'#ffffff','middle'));
        items.push(outlineLine('GHI NHẬN THÀNH TÍCH XUẤT SẮC',regularFont,width*.49,height*.126,height*.012,'#f2d890','middle'));
        items.push(`<rect x="${width*.25}" y="${height*.375}" width="${width*.5}" height="${height*.002}" fill="${esc(config.colors.accent)}"/><circle cx="${width*.25}" cy="${height*.376}" r="${width*.006}" fill="${esc(config.colors.accent)}"/><circle cx="${width*.75}" cy="${height*.376}" r="${width*.006}" fill="${esc(config.colors.accent)}"/>`);
      } else if (!background && templateType === 'AVATAR_FRAME') {
        items.push(`<rect x="${width*.025}" y="${height*.025}" width="${width*.95}" height="${height*.95}" fill="none" stroke="${esc(config.colors.primary)}" stroke-width="${Math.max(8,width*.012)}"/><rect x="${width*.045}" y="${height*.045}" width="${width*.91}" height="${height*.91}" fill="none" stroke="${esc(config.colors.accent)}" stroke-width="${Math.max(5,width*.006)}"/><rect x="${width*.3}" y="${height*.035}" width="${width*.4}" height="${height*.055}" fill="${esc(config.colors.primary)}"/><rect x="${width*.34}" y="${height*.09}" width="${width*.32}" height="${height*.008}" fill="${esc(config.colors.accent)}"/>`);
      } else if (!normalizedBackground && templateType === 'BANNER') items.push(`<rect x="0" y="0" width="${width*.035}" height="${height}" fill="${esc(config.colors.primary)}"/><rect x="${width*.965}" y="0" width="${width*.035}" height="${height}" fill="${esc(config.colors.primary)}"/><rect x="${width*.035}" y="${height*.045}" width="${width*.93}" height="${height*.014}" fill="${esc(config.colors.accent)}"/><rect x="${width*.035}" y="${height*.94}" width="${width*.93}" height="${height*.014}" fill="${esc(config.colors.accent)}"/><rect x="${width*.035}" y="${height*.06}" width="${width*.012}" height="${height*.88}" fill="${esc(config.colors.primary)}"/><rect x="${width*.953}" y="${height*.06}" width="${width*.012}" height="${height*.88}" fill="${esc(config.colors.primary)}"/>`);
      if (config.fields.studentPhoto && s.photoData) {
        const b = config.fields.studentPhoto; const x = b.x * width; const y = b.y * height; const w = b.w * width; const h = b.h * height;
        const clipId = `photo-${Math.random().toString(36).slice(2)}`;
        if (b.shape === 'CIRCLE') items.push(`<defs><clipPath id="${clipId}"><ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}"/></clipPath></defs>`);
        items.push(`<image href="${esc(s.photoData)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" ${b.shape === 'CIRCLE' ? `clip-path="url(#${clipId})"` : ''}/>`);
        if (b.shape === 'CIRCLE') items.push(`<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}" fill="none" stroke="${esc(config.colors.accent)}" stroke-width="${Math.max(5,width*.004)}"/>`);
        else items.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${esc(config.colors.accent)}" stroke-width="${Math.max(5,width*.004)}"/><rect x="${x+width*.004}" y="${y+width*.004}" width="${w-width*.008}" height="${h-width*.008}" fill="none" stroke="#ffffff" stroke-width="${Math.max(2,width*.0015)}"/>`);
      }
      if (!normalizedBackground && templateType === 'CERTIFICATE' && config.fields.awardTitle) {
        const b=config.fields.awardTitle, x=b.x*width, y=b.y*height, boxW=b.w*width, boxH=b.h*height;
        const unit=Math.min(width,height)/1080, ext=44*unit, tail=52*unit, off=16*unit, left=x-ext, right=x+boxW+ext;
        items.push(`<polygon points="${left-tail},${y+off} ${left+24*unit},${y+off} ${left+24*unit},${y+boxH+off} ${left-tail},${y+boxH+off} ${left-tail+30*unit},${y+boxH/2+off}" fill="${esc(config.colors.primary)}"/><polygon points="${right+tail},${y+off} ${right-24*unit},${y+off} ${right-24*unit},${y+boxH+off} ${right+tail},${y+boxH+off} ${right+tail-30*unit},${y+boxH/2+off}" fill="${esc(config.colors.primary)}"/><rect x="${left}" y="${y}" width="${boxW+2*ext}" height="${boxH}" fill="${esc(config.colors.accent)}"/><rect x="${left+8*unit}" y="${y+8*unit}" width="${boxW+2*ext-16*unit}" height="${boxH-16*unit}" fill="none" stroke="#fff2c6" stroke-width="${2.5*unit}"/>`);
      }
      const hasMssvBox = !!config.fields.mssv;
      const classText = hasMssvBox ? `L\u1edbp: ${s.className}` : [s.mssv ? `MSSV: ${s.mssv}` : '', s.className ? `L\u1edbp: ${s.className}` : ''].filter(Boolean).join(' \u00b7 ');
      const fields: Array<[keyof HonorTemplateConfig['fields'], string, boolean]> = [
        ['awardTitle', s.awardTitle, true], ['fullName', s.fullName, true],
        ['mssv', hasMssvBox ? `MSSV: ${s.mssv}` : '', false], ['className', classText, false],
        ['faculty', s.faculty, false], ['achievementContent', s.achievementContent, false], ['academicYear', academicYearLabel(s.academicYear ?? ''), false],
      ];
      for (const [name, value, bold] of fields) {
        const b = config.fields[name] as any; if (!b || !value) continue;
        const x = b.x * width; const y = b.y * height; const w = b.w * width;
        const font = bold || b.bold ? boldFont : regularFont;
        const fitted = fitText(font, value, b, width, height);
        const lineHeight = fitted.fontSize * 1.2;
        const anchor = b.align === 'center' ? 'middle' : b.align === 'right' ? 'end' : 'start';
        const tx = b.align === 'center' ? x + w / 2 : b.align === 'right' ? x + w : x;
        fitted.lines.forEach((t, i) => items.push(outlineLine(t, font, tx, y + fitted.fontSize + i * lineHeight, fitted.fontSize, b.color ?? config.colors.text, anchor)));
      }
      if (config.signature.enabled && config.signature.box) {
        const b = config.signature.box; const tx = (b.x + b.w / 2) * width; const top = b.y * height;
        const text = [config.signature.label, config.signature.signerName, config.signature.signerTitle].filter(Boolean).join('\n');
        const fitted = fitText(regularFont, text, { ...b, fontSize:b.h*20, align:'center', color:config.colors.text, maxLines:3 }, width, height);
        fitted.lines.forEach((line, i) => items.push(outlineLine(line, regularFont, tx, top + fitted.fontSize + i * fitted.fontSize * 1.2, fitted.fontSize, config.colors.text, 'middle')));
      }
      items.push(`<image href="${image('image/png', logoData)}" x="${width * 0.065}" y="${height * 0.065}" width="${width * 0.075}" height="${height * 0.05}" preserveAspectRatio="xMidYMid slice"/>`);
      return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fbf8ef"/>${items.join('')}</svg>`;
    });
    const buffers = await Promise.all(pages.map(async (svg) => {
      const raster = sharp(Buffer.from(svg)).resize(width, height);
      return format === 'PNG' ? raster.png({ compressionLevel: 9 }).toBuffer() : raster.jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer();
    }));
    return buffers[0];
  }

  async render(config: HonorTemplateConfig, layout: string, students: HonorRenderStudent[], background?: { mimeType: string; data: Buffer } | null, templateType?: string): Promise<Buffer> {
    const size: Record<string, [number, number] | string> = { PORTRAIT_4_5: [800, 1000], SQUARE_1_1: [1000, 1000], LANDSCAPE_16_9: [1200, 675], A4_PRINT: 'A4' };
    const doc = new PDFDocument({ size: size[layout] ?? 'A4', margin: 0, autoFirstPage: false, info: { Title: 'Honor publication' } });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
    const fontDir = join(__dirname, '..', '..', 'assets', 'fonts');
    const logoPath = join(__dirname, '..', '..', 'assets', 'brand', 'cum3logo.png');
    const regularFontPath = join(fontDir, 'OpenSans-Regular.ttf');
    const boldFontPath = join(fontDir, 'OpenSans-Bold.ttf');
    const regularFont = fontkit.openSync(regularFontPath);
    const boldFont = fontkit.openSync(boldFontPath);
    doc.registerFont('OpenSans', regularFontPath);
    doc.registerFont('OpenSans-Bold', boldFontPath);
    const pageGroups: HonorRenderStudent[][] = templateType === 'ROSTER_POSTER' && students.length > 1
      ? Array.from({ length: Math.ceil(students.length / 36) }, (_, i) => students.slice(i * 36, (i + 1) * 36))
      : students.map((student) => [student]);
    for (const pageStudents of pageGroups) {
      const student = pageStudents[0];
      doc.addPage({ size: size[layout] ?? 'A4', margin: 0 });
      const w = doc.page.width; const h = doc.page.height;
      doc.save().fillColor('#fbf8ef').rect(0, 0, w, h).fill().restore();
      if (background) doc.image(background.data, 0, 0, { cover: [w, h], align: 'center', valign: 'center' });
      if (!background && templateType === 'CERTIFICATE') {
        doc.save().lineWidth(Math.max(2, w * .006)).strokeColor(config.colors.accent).rect(w * .018, h * .018, w * .964, h * .964).stroke();
        doc.lineWidth(Math.max(1, w * .002)).strokeColor(config.colors.primary).rect(w * .035, h * .035, w * .93, h * .93).stroke();
        doc.fillColor(config.colors.primary).rect(w * .04, h * .04, w * .92, h * .105).fill();
        doc.fillColor(config.colors.accent).rect(w * .04, h * .137, w * .92, h * .009).fill();
        for (const [x, y] of [[.052,.052],[.932,.052],[.052,.105],[.932,.105]]) doc.rect(w*x,h*y,w*.038,h*.004).rect(w*x,h*y,w*.004,h*.038).fill();
        const medalX=w*.9,medalY=h*.091,medalR=Math.min(w,h)*.034;
        doc.fillColor(config.colors.accent).circle(medalX,medalY,medalR).fill();
        doc.fillColor('#fff8e7').circle(medalX,medalY,medalR*.77).fill();
        doc.fillColor(config.colors.primary).circle(medalX,medalY,medalR*.59).fill();
        doc.fillColor(config.colors.accent).circle(medalX,medalY,medalR*.18).fill();
        doc.rect(medalX-medalR*.52,medalY+medalR*.68,medalR*.42,medalR*.9).rect(medalX+medalR*.1,medalY+medalR*.68,medalR*.42,medalR*.9).fill();
        doc.font('OpenSans-Bold').fontSize(Math.max(18,h*.032)).fillColor('#ffffff').text('VINH DANH',w*.2,h*.065,{width:w*.58,height:h*.04,align:'center'});
        doc.font('OpenSans').fontSize(Math.max(8,h*.012)).fillColor('#f2d890').text('GHI NHẬN THÀNH TÍCH XUẤT SẮC',w*.2,h*.112,{width:w*.58,height:h*.025,align:'center'});
        doc.fillColor(config.colors.accent).rect(w*.25,h*.375,w*.5,h*.002).fill().circle(w*.25,h*.376,w*.006).fill().circle(w*.75,h*.376,w*.006).fill().restore();
      } else if (!background && templateType === 'AVATAR_FRAME') {
        doc.save().lineWidth(Math.max(4, w * .012)).strokeColor(config.colors.primary).rect(w*.025,h*.025,w*.95,h*.95).stroke();
        doc.lineWidth(Math.max(2,w*.006)).strokeColor(config.colors.accent).rect(w*.045,h*.045,w*.91,h*.91).stroke();
        doc.fillColor(config.colors.primary).rect(w*.3,h*.035,w*.4,h*.055).fill();
        doc.fillColor(config.colors.accent).rect(w*.34,h*.09,w*.32,h*.008).fill().restore();
      } else if (!background && templateType === 'BANNER') {
        doc.save().fillColor(config.colors.primary).rect(0, 0, w * .06, h).rect(w * .94, 0, w * .06, h).fill();
        doc.fillColor(config.colors.accent).rect(w*.035,h*.045,w*.93,h*.014).rect(w*.035,h*.94,w*.93,h*.014).fill();
        doc.fillColor(config.colors.primary).rect(w*.035,h*.06,w*.012,h*.88).rect(w*.953,h*.06,w*.012,h*.88).fill().restore();
      } else if (templateType === 'ROSTER_POSTER') {
        doc.save().lineWidth(Math.max(2,w*.005)).strokeColor(config.colors.accent).rect(w*.025,h*.02,w*.95,h*.96).stroke();
        doc.fillColor(config.colors.primary).rect(w*.025, h * .02, w*.95, h * .16).fill();
        doc.fillColor(config.colors.accent).rect(0, h * .16, w, h * .012).fill();
        doc.font('OpenSans-Bold').fontSize(Math.max(20, h * .05)).fillColor('#ffffff').text(students[0].awardTitle, w * .07, h * .045, { width: w * .86, align: 'center', ellipsis: true });
        if (students[0].academicYear) doc.font('OpenSans').fontSize(Math.max(12, h * .025)).text(academicYearLabel(students[0].academicYear), w * .07, h * .115, { width: w * .86, align: 'center' });
        const shown = pageStudents; const top = h * .22; const rowHeight = h * .72 / Math.max(1, shown.length);
        shown.forEach((s, i) => {
          const y = top + i * rowHeight;
          if (i % 2 === 0) doc.fillColor('#f2f5f9').rect(w * .07, y, w * .86, rowHeight).fill();
          doc.font('OpenSans-Bold').fontSize(Math.min(rowHeight * .36, h * .025)).fillColor(config.colors.primary).text(`${i + 1}. ${s.fullName}`, w * .1, y + rowHeight * .12, { width: w * .8, height: rowHeight * .42, ellipsis: true });
          doc.font('OpenSans').fontSize(Math.min(rowHeight * .25, h * .018)).text(`${s.mssv} · ${s.className} · ${s.faculty}`, w * .13, y + rowHeight * .57, { width: w * .75, height: rowHeight * .3, ellipsis: true });
        });
        doc.image(logoPath, w * .065, h * .065, { fit: [w * .075, h * .05] });
        continue;
      }
      const box = (name: keyof HonorTemplateConfig['fields']) => config.fields[name] as any;
      const draw = (name: keyof HonorTemplateConfig['fields'], text: string, bold = false) => {
        const b = box(name); if (!b || !text) return;
        const font = bold || b.bold ? boldFont : regularFont;
        const fitted = fitText(font, text, b, w, h);
        doc.font(bold || b.bold ? 'OpenSans-Bold' : 'OpenSans').fontSize(fitted.fontSize).fillColor(b.color ?? config.colors.text)
          .text(fitted.lines.join('\n'), b.x * w, b.y * h, { width: b.w * w, height: b.h * h, align: b.align ?? 'left', ellipsis: true, lineBreak: false });
      };
      if (!background && templateType === 'CERTIFICATE' && config.fields.awardTitle) {
        const b=config.fields.awardTitle, x=b.x*w, y=b.y*h, bw=b.w*w, bh=b.h*h;
        const unit=Math.min(w,h)/1080, ext=44*unit, tail=52*unit, off=16*unit, left=x-ext, right=x+bw+ext;
        doc.save().fillColor(config.colors.primary);
        doc.moveTo(left-tail,y+off).lineTo(left+24*unit,y+off).lineTo(left+24*unit,y+bh+off).lineTo(left-tail,y+bh+off).lineTo(left-tail+30*unit,y+bh/2+off).closePath().fill();
        doc.moveTo(right+tail,y+off).lineTo(right-24*unit,y+off).lineTo(right-24*unit,y+bh+off).lineTo(right+tail,y+bh+off).lineTo(right+tail-30*unit,y+bh/2+off).closePath().fill();
        doc.fillColor(config.colors.accent).rect(left,y,bw+2*ext,bh).fill();
        doc.lineWidth(Math.max(1,2.5*unit)).strokeColor('#fff2c6').rect(left+8*unit,y+8*unit,bw+2*ext-16*unit,bh-16*unit).stroke().restore();
      }
      if (config.fields.studentPhoto && student.photoData) {
        const b = config.fields.studentPhoto; const bytes = Buffer.from(student.photoData.split(',')[1], 'base64');
        if (b.shape === 'CIRCLE') {
          doc.save().circle((b.x + b.w / 2) * w, (b.y + b.h / 2) * h, Math.min(b.w * w, b.h * h) / 2).clip();
        }
        doc.image(bytes, b.x * w, b.y * h, { cover: [b.w * w, b.h * h], align: 'center', valign: 'center' });
        if (b.shape === 'CIRCLE') doc.restore();
        doc.save().lineWidth(Math.max(2,w*.004)).strokeColor(config.colors.accent);
        if (b.shape === 'CIRCLE') doc.circle((b.x+b.w/2)*w,(b.y+b.h/2)*h,Math.min(b.w*w,b.h*h)/2).stroke().restore();
        else doc.rect(b.x*w,b.y*h,b.w*w,b.h*h).stroke().lineWidth(Math.max(1,w*.0015)).strokeColor('#ffffff').rect((b.x+.004)*w,(b.y+.004)*h,(b.w-.008)*w,(b.h-.008)*h).stroke().restore();
      }
      draw('awardTitle', student.awardTitle, true); draw('fullName', student.fullName, true); draw('mssv', student.mssv);
      draw('className', config.fields.mssv ? `L\u1edbp: ${student.className}` : [student.mssv ? `MSSV: ${student.mssv}` : '', student.className ? `L\u1edbp: ${student.className}` : ''].filter(Boolean).join(' \u00b7 ')); draw('faculty', student.faculty); draw('achievementContent', student.achievementContent); draw('academicYear', academicYearLabel(student.academicYear ?? ''));
      const sig = config.signature;
      if (sig.enabled && sig.box) {
        const b = sig.box;
        const signatureText = [sig.label, sig.signerName, sig.signerTitle].filter(Boolean).join('\n');
        const fitted = fitText(regularFont, signatureText, { ...b, fontSize:b.h*20, align:'center', color:config.colors.text, maxLines:3 }, w, h);
        doc.font('OpenSans').fontSize(fitted.fontSize).fillColor(config.colors.text).text(fitted.lines.join('\n'), b.x * w, b.y * h, { width: b.w * w, height: b.h * h, align: 'center', ellipsis:true, lineBreak:false });
      }
      doc.image(logoPath, w * .065, h * .065, { fit: [w * .075, h * .05] });
    }
    doc.end(); return done;
  }
}
