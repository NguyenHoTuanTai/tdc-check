import { BadRequestException } from '@nestjs/common';
import { HonorPdfService, HonorRenderStudent } from '../src/honor-publications/honor-pdf.service';
import { HonorTemplateConfig } from '../src/honor-templates/honor-template.entity';

const field = (y: number) => ({ x: 0.1, y, w: 0.8, h: 0.1, fontSize: 5, align: 'center' as const, color: '#111111' });
const config: HonorTemplateConfig = {
  font: { family: 'OpenSans' }, colors: { primary: '#123456', text: '#111111', accent: '#ffaa00' },
  fields: { awardTitle: field(0.2), fullName: field(0.35), className: field(0.48), faculty: field(0.58), achievementContent: field(0.68) },
  signature: { enabled: false },
};
const student: HonorRenderStudent = { mssv: '12345', fullName: 'Nguyen Van A', className: 'CNTT22A', faculty: 'CNTT', awardTitle: 'Sinh viên 5 tốt', achievementContent: 'Thành tích nổi bật' };

describe('Honor product rendering', () => {
  const service = new HonorPdfService();

  it('exports valid PDF output', async () => {
    const pdf = await service.renderOutput(config, 'PORTRAIT_4_5', [student], 'PDF');
    expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(100);
  });

  it('rejects PNG and JPG rendering on the server', async () => {
    await expect(service.renderOutput(config, 'PORTRAIT_4_5', [student], 'PNG')).rejects.toThrow(BadRequestException);
    await expect(service.renderOutput(config, 'PORTRAIT_4_5', [student], 'JPG')).rejects.toThrow(BadRequestException);
  });
});
