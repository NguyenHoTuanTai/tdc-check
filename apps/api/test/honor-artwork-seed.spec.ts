import { readFileSync } from 'fs';
import { join } from 'path';
import { ARTWORK_TEMPLATES } from '../src/database/migrations/1795400000000-seed-honor-artwork-templates';
import { MAX_BACKGROUND_BYTES, TEMPLATE_LAYOUTS, TEMPLATE_TYPES } from '../src/honor-templates/honor-templates.constants';
import { assertConfigGeometry } from '../src/honor-templates/honor-templates.service';

describe('4 mau thiet ke nap san', () => {
  it('co 4 mau, id khac nhau, type/layout hop le', () => {
    expect(ARTWORK_TEMPLATES).toHaveLength(4);
    expect(new Set(ARTWORK_TEMPLATES.map((t) => t.id)).size).toBe(4);
    for (const t of ARTWORK_TEMPLATES) {
      expect(TEMPLATE_TYPES).toContain(t.type);
      expect(TEMPLATE_LAYOUTS).toContain(t.layout);
    }
  });

  it.each(ARTWORK_TEMPLATES.map((t) => [t.name, t] as const))('%s: anh nen <= 500KB, khung nam trong trang', (_n, t) => {
    const size = readFileSync(join(__dirname, '..', 'assets', 'honor-templates', t.file)).length;
    expect(size).toBeLessThanOrEqual(MAX_BACKGROUND_BYTES);
    expect(() => assertConfigGeometry(t.config as never)).not.toThrow();
    expect(t.config.artwork).toBe(true);
  });
});
