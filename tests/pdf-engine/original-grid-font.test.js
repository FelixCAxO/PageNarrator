import { expect, it } from 'vitest';
import { buildGridFont, gridGlyph, renderGridLine } from '../../tooling/scripts/lib/original-grid-font.mjs';
import { parseCffFont } from '../../src/pdf/cff-font.js';
import { createPdfDocumentCore } from '../../src/pdf/document-core.js';
import { simplePdf, options } from './fixtures.js';

it('produces a deterministic parseable original font with independent ASCII glyphs', () => {
  const first = buildGridFont(), second = buildGridFont();
  expect(first).toEqual(second);
  const parsed = parseCffFont(first);
  expect(parsed.name).toBe('PageNarratorGridMono');
  expect(parsed.glyphs).toHaveLength(96);
  for (const name of ['A', 'a', 'zero', 'period', 'space']) expect(parsed.byName.has(name)).toBe(true);
  expect(gridGlyph('A')).not.toEqual(gridGlyph('B'));
  expect(() => gridGlyph('é')).toThrow(/unsupported/i);
});

it('renders selectable PDF text and original paint geometry using only its candidate font', async () => {
  const font = buildGridFont();
  const core = await createPdfDocumentCore(simplePdf('BT /F1 20 Tf 50 700 Td (Ab0.) Tj ET', {
    font: '/Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding',
  }), { ...options, loadAsset: async path => path === 'standard_fonts/PageNarratorCourier-Regular.cff' ? font : options.loadAsset(path) });
  try {
    const page = await core.pagePayload(1);
    expect(page.items[0].str).toBe('Ab0.');
    expect(page.items[0].width).toBeCloseTo(48, 6);
    expect(page.commands.find(command => command.op === 'text').glyphs).toHaveLength(4);
    expect(page.inspection.unmappedGlyphs).toBe(0);
  } finally { core.destroy(); }
});

it('creates synthetic line pixels without system fonts or a model', () => {
  const raster = renderGridLine('A B', { scale: 2 });
  expect(raster.width).toBe(36); expect(raster.height).toBe(16);
  expect(raster.data).toHaveLength(36 * 16);
  expect([...new Set(raster.data)]).toEqual(expect.arrayContaining([0, 255]));
  expect(raster.boxes.map(box => box.text)).toEqual(['A', ' ', 'B']);
});
