export type HonorLayout = 'PORTRAIT_4_5' | 'SQUARE_1_1' | 'LANDSCAPE_16_9' | 'A4_PRINT';
export type HonorType = 'CERTIFICATE' | 'AVATAR_FRAME' | 'BANNER' | 'ROSTER_POSTER';
export type CanvasBox = { x: number; y: number; w: number; h: number; fontSize?: number; align?: CanvasTextAlign; color?: string; bold?: boolean; maxLines?: number; shape?: 'RECT' | 'CIRCLE' };
export type HonorCanvasStudent = { mssv: string; fullName: string; className: string; faculty: string; awardTitle: string; academicYear?: string; achievementContent: string; photoUrl?: string };
export type HonorCanvasTemplate = {
  type: HonorType;
  layout: HonorLayout;
  config: {
    font: { family: string };
    colors: { primary: string; text: string; accent: string };
    fields: Record<string, CanvasBox | undefined>;
    signature: { enabled: boolean; label?: string; signerName?: string; signerTitle?: string; box?: CanvasBox };
  };
};

const HD_SIZE: Record<HonorLayout, [number, number]> = {
  PORTRAIT_4_5: [2400, 3000], SQUARE_1_1: [3000, 3000], LANDSCAPE_16_9: [3840, 2160], A4_PRINT: [2480, 3508],
};

export function getHonorCanvasSize(layout: HonorLayout): { width: number; height: number } {
  const [width, height] = HD_SIZE[layout];
  return { width, height };
}

export function wrapCanvasText(ctx: CanvasRenderingContext2D, value: string, maxWidth: number): string[] {
  const paragraphs = value.split(/\r?\n/);
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      if (ctx.measureText(word).width > maxWidth) {
        let part = '';
        for (const char of word) {
          if (part && ctx.measureText(part + char).width > maxWidth) { lines.push(part); part = char; }
          else part += char;
        }
        line = part;
      } else line = word;
    }
    if (line) lines.push(line);
    if (!paragraph) lines.push('');
  }
  return lines;
}

export function fitCanvasText(ctx: CanvasRenderingContext2D, value: string, box: CanvasBox, pageWidth: number, pageHeight: number): { lines: string[]; fontSize: number; lineHeight: number } {
  const width = box.w * pageWidth;
  const height = box.h * pageHeight;
  const maxLines = Math.max(1, box.maxLines ?? 8);
  const initial = Math.max(8, ((box.fontSize ?? 4) / 100) * pageHeight);
  for (let size = initial; size >= 8; size *= 0.92) {
    ctx.font = `${box.bold ? '700' : '400'} ${size}px \"Open Sans\", sans-serif`;
    const wrapped = wrapCanvasText(ctx, value, width);
    const lineHeight = size * 1.2;
    const rows = Math.max(1, Math.min(maxLines, Math.floor(height / lineHeight)));
    if (wrapped.length <= rows) return { lines: wrapped, fontSize: size, lineHeight };
  }
  const size = 8;
  ctx.font = `400 ${size}px \"Open Sans\", sans-serif`;
  const lineHeight = size * 1.2;
  const rows = Math.max(1, Math.min(maxLines, Math.floor(height / lineHeight)));
  const lines = wrapCanvasText(ctx, value, width);
  if (lines.length > rows) {
    const shown = lines.slice(0, rows);
    shown[shown.length - 1] = `${shown[shown.length - 1].replace(/\s+$/, '')}…`;
    return { lines: shown, fontSize: size, lineHeight };
  }
  return { lines, fontSize: size, lineHeight };
}

export function loadHonorImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Không tải được ảnh nền hoặc ảnh sinh viên.'));
    image.src = src;
  });
}

function coverImage(ctx: CanvasRenderingContext2D, image: CanvasImageSource, x: number, y: number, width: number, height: number) {
  const source = image as CanvasImageSource & { width: number; height: number };
  if (!source.width || !source.height) { ctx.drawImage(image, x, y, width, height); return; }
  const scale = Math.max(width / source.width, height / source.height);
  const cropWidth = width / scale; const cropHeight = height / scale;
  const sx = (source.width - cropWidth) / 2; const sy = (source.height - cropHeight) / 2;
  ctx.drawImage(image, sx, sy, cropWidth, cropHeight, x, y, width, height);
}

function containImage(ctx: CanvasRenderingContext2D, image: CanvasImageSource, x: number, y: number, width: number, height: number) {
  const source = image as CanvasImageSource & { width: number; height: number };
  if (!source.width || !source.height) { ctx.drawImage(image, x, y, width, height); return; }
  const scale = Math.min(width / source.width, height / source.height);
  const drawWidth = source.width * scale; const drawHeight = source.height * scale;
  ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
}

function drawText(ctx: CanvasRenderingContext2D, value: string, box: CanvasBox | undefined, width: number, height: number, fallbackColor: string, bold = false) {
  if (!box || !value) return;
  const x = box.x * width; const y = box.y * height;
  const fit = fitCanvasText(ctx, value, { ...box, bold: bold || box.bold }, width, height);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, box.w * width, box.h * height); ctx.clip();
  ctx.font = `${bold || box.bold ? '700' : '400'} ${fit.fontSize}px \"Open Sans\", sans-serif`;
  ctx.fillStyle = box.color ?? fallbackColor;
  ctx.textAlign = box.align ?? 'left'; ctx.textBaseline = 'top';
  const tx = box.align === 'center' ? x + box.w * width / 2 : box.align === 'right' ? x + box.w * width : x;
  fit.lines.forEach((line, index) => ctx.fillText(line, tx, y + index * fit.lineHeight, box.w * width));
  ctx.restore();
}

function drawDecoration(ctx: CanvasRenderingContext2D, template: HonorCanvasTemplate, width: number, height: number) {
  const { primary, accent } = template.config.colors;
  ctx.save();
  if (template.type === 'CERTIFICATE') {
    ctx.strokeStyle = accent; ctx.lineWidth = Math.max(8, width * .006);
    ctx.strokeRect(width * .018, height * .018, width * .964, height * .964);
    ctx.strokeStyle = primary; ctx.lineWidth = Math.max(3, width * .002);
    ctx.strokeRect(width * .035, height * .035, width * .93, height * .93);
    ctx.fillStyle = primary; ctx.fillRect(width * .04, height * .04, width * .92, height * .105);
    ctx.fillStyle = accent; ctx.fillRect(width * .04, height * .137, width * .92, height * .009);
    ctx.fillStyle = accent;
    for (const [x, y] of [[.052,.052],[.932,.052],[.052,.105],[.932,.105]]) {
      ctx.fillRect(width*x,height*y,width*.016,height*.016);
      ctx.fillRect(width*x,height*y,width*.038,height*.004);
      ctx.fillRect(width*x,height*y,width*.004,height*.038);
    }
    const medalX=width*.9, medalY=height*.091, medalR=Math.min(width,height)*.034;
    ctx.fillStyle=accent;ctx.beginPath();ctx.ellipse(medalX,medalY,medalR,medalR,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff8e7';ctx.beginPath();ctx.ellipse(medalX,medalY,medalR*.77,medalR*.77,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=primary;ctx.beginPath();ctx.ellipse(medalX,medalY,medalR*.59,medalR*.59,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=accent;ctx.beginPath();ctx.ellipse(medalX,medalY,medalR*.18,medalR*.18,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=accent;ctx.fillRect(medalX-medalR*.52,medalY+medalR*.68,medalR*.42,medalR*.9);ctx.fillRect(medalX+medalR*.1,medalY+medalR*.68,medalR*.42,medalR*.9);
    ctx.font = `700 ${Math.max(22,height*.032)}px \"Open Sans\", sans-serif`; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('VINH DANH', width * .49, height * .084, width * .58);
    ctx.font=`400 ${Math.max(10,height*.012)}px \"Open Sans\", sans-serif`;ctx.fillStyle='#f2d890';ctx.fillText('GHI NHẬN THÀNH TÍCH XUẤT SẮC',width*.49,height*.119,width*.58);
    ctx.fillStyle=accent;ctx.fillRect(width*.25,height*.375,width*.5,height*.002);
    ctx.beginPath();ctx.ellipse(width*.25,height*.376,width*.006,height*.006,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.ellipse(width*.75,height*.376,width*.006,height*.006,0,0,Math.PI*2);ctx.fill();
  } else if (template.type === 'AVATAR_FRAME') {
    ctx.strokeStyle = primary; ctx.lineWidth = Math.max(8, width * .012); ctx.strokeRect(width*.025,height*.025,width*.95,height*.95);
    ctx.strokeStyle = accent; ctx.lineWidth = Math.max(5, width * .006); ctx.strokeRect(width*.045,height*.045,width*.91,height*.91);
    ctx.fillStyle=primary;ctx.fillRect(width*.3,height*.035,width*.4,height*.055);
    ctx.fillStyle=accent;ctx.fillRect(width*.34,height*.09,width*.32,height*.008);
  } else if (template.type === 'BANNER') {
    ctx.fillStyle = primary; ctx.fillRect(0, 0, width * .035, height); ctx.fillRect(width * .965, 0, width * .035, height);
    ctx.fillStyle = accent; ctx.fillRect(width * .035, height * .045, width * .93, height * .014);ctx.fillRect(width*.035,height*.94,width*.93,height*.014);
    ctx.fillStyle=primary;ctx.fillRect(width*.035,height*.06,width*.012,height*.88);ctx.fillRect(width*.953,height*.06,width*.012,height*.88);
  } else {
    ctx.strokeStyle=accent;ctx.lineWidth=Math.max(6,width*.005);ctx.strokeRect(width*.025,height*.02,width*.95,height*.96);
    ctx.fillStyle = primary; ctx.fillRect(width*.025, height*.02, width*.95, height * .16);
    ctx.fillStyle = accent; ctx.fillRect(width*.025, height * .18, width*.95, height * .012);
  }
  ctx.restore();
}

function drawPhoto(ctx: CanvasRenderingContext2D, box: CanvasBox | undefined, width: number, height: number, photo?: CanvasImageSource, frameColor = '#c99a32') {
  if (!box) return;
  const x = box.x * width; const y = box.y * height; const w = box.w * width; const h = box.h * height;
  ctx.save();
  ctx.beginPath();
  if (box.shape === 'CIRCLE') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else ctx.rect(x, y, w, h);
  ctx.clip();
  if (photo) coverImage(ctx, photo, x, y, w, h);
  else { ctx.fillStyle = '#e6eaf0'; ctx.fillRect(x, y, w, h); }
  ctx.restore();
  ctx.save(); ctx.strokeStyle = frameColor; ctx.lineWidth = Math.max(5, width * .004);
  ctx.beginPath();
  if (box.shape === 'CIRCLE') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else ctx.rect(x, y, w, h);
  ctx.stroke();
  if(box.shape!=='CIRCLE'){ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(2,width*.0015);ctx.strokeRect(x+width*.004,y+width*.004,w-width*.008,h-width*.008);}
  ctx.restore();
}


function drawRibbon(ctx:CanvasRenderingContext2D, box:CanvasBox, width:number, height:number, primary:string, accent:string) {
  const x=box.x*width, y=box.y*height, w=box.w*width, h=box.h*height;
  const unit=Math.min(width,height)/1080, ext=44*unit, tail=52*unit, off=16*unit;
  const left=x-ext, right=x+w+ext;
  ctx.save();
  ctx.shadowColor='rgba(0,0,0,.22)'; ctx.shadowBlur=8*unit; ctx.shadowOffsetY=6*unit;
  ctx.fillStyle=primary;
  ctx.beginPath(); ctx.moveTo(left-tail,y+off); ctx.lineTo(left+24*unit,y+off); ctx.lineTo(left+24*unit,y+h+off); ctx.lineTo(left-tail,y+h+off); ctx.lineTo(left-tail+30*unit,y+h/2+off); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(right+tail,y+off); ctx.lineTo(right-24*unit,y+off); ctx.lineTo(right-24*unit,y+h+off); ctx.lineTo(right+tail,y+h+off); ctx.lineTo(right+tail-30*unit,y+h/2+off); ctx.closePath(); ctx.fill();
  ctx.shadowColor='transparent'; ctx.fillStyle=accent;
  ctx.fillRect(left,y,w+2*ext,h); ctx.strokeStyle='#fff2c6'; ctx.lineWidth=Math.max(2,2.5*unit); ctx.strokeRect(left+8*unit,y+8*unit,w+2*ext-16*unit,h-16*unit);
  ctx.restore();
}

function drawStudent(ctx: CanvasRenderingContext2D, template: HonorCanvasTemplate, student: HonorCanvasStudent, width: number, height: number, photo?: CanvasImageSource) {
  const f = template.config.fields;
  drawPhoto(ctx, f.studentPhoto, width, height, photo, template.config.colors.accent);
  if (template.type === 'CERTIFICATE' && f.awardTitle) drawRibbon(ctx, f.awardTitle, width, height, template.config.colors.primary, template.config.colors.accent);
  drawText(ctx, student.awardTitle, f.awardTitle, width, height, template.config.colors.accent, true);
  drawText(ctx, student.fullName, f.fullName, width, height, template.config.colors.text, true);
  if (f.mssv) {
    drawText(ctx, `MSSV: ${student.mssv}`, f.mssv, width, height, template.config.colors.text);
    drawText(ctx, `L\u1edbp: ${student.className}`, f.className, width, height, template.config.colors.text);
  } else {
    const identity = [student.mssv ? `MSSV: ${student.mssv}` : '', student.className ? `L\u1edbp: ${student.className}` : ''].filter(Boolean).join(' \u00b7 ');
    drawText(ctx, identity, f.className, width, height, template.config.colors.text);
  }
  drawText(ctx, student.faculty, f.faculty, width, height, template.config.colors.text);
  drawText(ctx, student.achievementContent, f.achievementContent, width, height, template.config.colors.text);
  drawText(ctx, student.academicYear ?? '', f.academicYear, width, height, template.config.colors.text);
  const signature = template.config.signature;
  if (signature.enabled && signature.box) {
    drawText(ctx, [signature.label, signature.signerName, signature.signerTitle].filter(Boolean).join('\n'), { ...signature.box, fontSize: signature.box.fontSize ?? signature.box.h * 20, align: signature.box.align ?? 'center', maxLines:3 }, width, height, template.config.colors.text);
  }
}

function drawRoster(ctx: CanvasRenderingContext2D, template: HonorCanvasTemplate, students: HonorCanvasStudent[], width: number, height: number) {
  const title = students[0]?.awardTitle ?? 'DANH SÁCH VINH DANH';
  const year = academicYearLabel(students[0]?.academicYear ?? '');
  ctx.save(); ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.max(36, height * .055)}px \"Open Sans\", sans-serif`;
  ctx.fillText(title, width * .5, height * .07, width * .86);
  ctx.font = `400 ${Math.max(20, height * .024)}px \"Open Sans\", sans-serif`;
  if (year) ctx.fillText(year, width * .5, height * .125, width * .86);
  ctx.restore();
  const top = height * .22; const usable = height * .72; const count = Math.max(1, Math.min(students.length, 36));
  const rowHeight = usable / count;
  students.slice(0, count).forEach((student, index) => {
    const y = top + index * rowHeight;
    if (index % 2 === 0) { ctx.fillStyle = '#f2f5f9'; ctx.fillRect(width * .07, y, width * .86, rowHeight); }
    ctx.fillStyle = template.config.colors.primary; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.min(rowHeight * .36, height * .025)}px \"Open Sans\", sans-serif`;
    ctx.fillText(`${index + 1}. ${student.fullName}`, width * .1, y + rowHeight * .32, width * .55);
    ctx.font = `400 ${Math.min(rowHeight * .25, height * .018)}px \"Open Sans\", sans-serif`;
    ctx.fillText(`${student.mssv} · ${student.className} · ${student.faculty}`, width * .13, y + rowHeight * .7, width * .75);
  });
}

function academicYearLabel(value:string) { return value && !value.toLowerCase().startsWith('\u006e\u0103m h\u1ecdc ') ? `\u004e\u0103m h\u1ecdc ${value}` : value; }

export async function renderHonorCanvas(
  ctx: CanvasRenderingContext2D,
  template: HonorCanvasTemplate,
  students: HonorCanvasStudent[],
  options: { background?: CanvasImageSource; photos?: Map<string, CanvasImageSource>; logo?: CanvasImageSource } = {},
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    await Promise.all([document.fonts.load('400 16px \"Open Sans\"'), document.fonts.load('700 16px \"Open Sans\"')]);
  }
  const { width, height } = getHonorCanvasSize(template.layout);
  const canvas = ctx.canvas;
  canvas.width = width; canvas.height = height;
  ctx.fillStyle = '#fbf8ef'; ctx.fillRect(0, 0, width, height);
  if (options.background) coverImage(ctx, options.background, 0, 0, width, height);
  else drawDecoration(ctx, template, width, height);
  if (options.logo) containImage(ctx, options.logo, width * .065, height * .065, width * .075, height * .05);
  if (template.type === 'ROSTER_POSTER') drawRoster(ctx, template, students, width, height);
  else if (students[0]) drawStudent(ctx, template, students[0], width, height, options.photos?.get(students[0].mssv));
}

export function canvasToBlob(canvas: HTMLCanvasElement, format: 'PNG' | 'JPG'): Promise<Blob> {
  const mime = format === 'PNG' ? 'image/png' : 'image/jpeg';
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Không xuất được ảnh từ Canvas.')), mime, .96));
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
