import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildOriginalCourier, courierGlyphs } from '../../tooling/scripts/lib/original-courier-font.mjs';
import { mergeCourierOutlines } from '../../tooling/scripts/lib/courier-outline.mjs';
import { rectangle, ring, compactStroke, pathBounds } from '../../tooling/scripts/lib/courier-geometry.mjs';
import { parseCffFont, readCffWidths } from '../../src/pdf/cff-font.js';
import { NativePdfReader } from '../../src/pdf/native-reader.js';
import { createPdfDocumentCore } from '../../src/pdf/document-core.js';
import { simplePdf, options } from './fixtures.js';

const styles = [
  ['Regular', 'Courier', 'FoxitFixed.pfb', {}],
  ['Bold', 'Courier-Bold', 'FoxitFixedBold.pfb', { bold: true }],
  ['Oblique', 'Courier-Oblique', 'FoxitFixedItalic.pfb', { italic: true }],
  ['BoldOblique', 'Courier-BoldOblique', 'FoxitFixedBoldItalic.pfb', { bold: true, italic: true }],
];
const referenceFont = file => parseCffFont(readFileSync('node_modules/pdfjs-dist/standard_fonts/' + file));

it.each(styles)('covers every existing Courier glyph and advance with independent %s outlines', async (_style, _base, file, settings) => {
  const reference = referenceFont(file), bytes = buildOriginalCourier(settings), font = parseCffFont(bytes);
  expect([...reference.byName.keys()].filter(name => !font.byName.has(name))).toEqual([]);
  expect(font.glyphs).toHaveLength(244);
  expect(bytes).toEqual(buildOriginalCourier(settings));
  const reader = await NativePdfReader.create(simplePdf(''), options);
  try {
    const actual = readCffWidths(reader, font), expected = readCffWidths(reader, reference);
    for (const [name, gid] of reference.byName) expect(actual[font.byName.get(name)], name).toBe(expected[gid]);
    for (const name of ['Aacute', 'aacute', 'gcaron', 'fi', 'Euro', 'prescription', 'onequarter', 'arrowboth'])
      expect(courierGlyphs(settings).find(glyph => glyph.name === name).path.length, name).toBeGreaterThan(0);
  } finally { reader.destroy(); }
});

it.each(styles)('preserves all glyph decoding, PDF advances and paint sources for %s', async (_style, base, file, settings) => {
  const reference = referenceFont(file);
  const names = [...reference.byName.keys()].filter(name => name !== '.notdef');
  const differences = names.map((name, index) => index + ' /' + name).join(' ');
  const source = Buffer.from(names.map((_, index) => index)).toString('hex');
  const bytes = simplePdf('BT /F1 12 Tf 50 700 Td <' + source + '> Tj ET', {
    font: '/Type /Font /Subtype /Type1 /BaseFont /' + base + ' /Encoding << /Differences [' + differences + '] >>',
  });
  const payload = async candidate => {
    const asset = 'standard_fonts/PageNarratorCourier-' + _style + '.cff';
    const core = await createPdfDocumentCore(bytes, { ...options,
      loadAsset: async path => {
        if (/standard_fonts\/FoxitFixed/.test(path)) throw new Error('Retired Courier asset requested');
        return path === asset ? candidate || readFileSync('node_modules/pdfjs-dist/standard_fonts/' + file) : options.loadAsset(path);
      } });
    try { return await core.pagePayload(1); } finally { core.destroy(); }
  };
  const [actual, expected] = await Promise.all([payload(buildOriginalCourier(settings)), payload(null)]);
  const selectable = item => ({ str: item.str, width: item.width, height: item.height, transform: item.transform });
  expect(actual.items.map(selectable)).toEqual(expected.items.map(selectable));
  expect(actual.fonts.map(font => [font.ascent, font.descent])).toEqual(expected.fonts.map(font => [font.ascent, font.descent]));
  expect(actual.inspection.unmappedGlyphs).toBe(expected.inspection.unmappedGlyphs);
  const positions = result => result.commands.filter(command => command.op === 'text')
    .flatMap(command => command.glyphs.map(glyph => ({ x: glyph.x, y: glyph.y })));
  expect(positions(actual)).toEqual(positions(expected));
});

it('uses independently drawn scalable curves, real counters and distinct accent components', () => {
  const glyphs = courierGlyphs(), find = name => glyphs.find(glyph => glyph.name === name);
  expect(find('space').path).toEqual([]);
  expect(find('O').path.filter(command => command[0] === 'M')).toHaveLength(2);
  expect(find('O').path.some(command => command[0] === 'C')).toBe(true);
  expect(find('eacute').path).not.toEqual(find('egrave').path);
  expect(find('dotlessi').path.length).toBeLessThan(find('i').path.length);
  expect(find('A').path).not.toEqual(find('a').path);
});

it('merges touching stems before CFF rendering while preserving curved counters', () => {
  const [cross, bowl] = mergeCourierOutlines([
    { name: 'cross', path: [...rectangle(0, 0, 100, 300), ...rectangle(-100, 100, 300, 100)] },
    { name: 'bowl', path: ring(300, 300, 200, 250, 50) },
  ]);
  expect(cross.path.filter(command => command[0] === 'M')).toHaveLength(1);
  expect(bowl.path.filter(command => command[0] === 'M')).toHaveLength(2);
  expect(bowl.path.some(command => command[0] === 'C')).toBe(true);
});

it('retains stroke weight when fitting original components into ligatures', () => {
  const path = compactStroke(rectangle(100, 0, 56, 600), .62, 56);
  const [glyph] = mergeCourierOutlines([{ name: 'stem', path }]);
  const bounds = pathBounds(glyph.path);
  expect(bounds[2] - bounds[0]).toBeCloseTo(56, 4);
});

it('bounds curved accent anchors using the actual curve extrema', () => {
  expect(pathBounds([['M', 0, 0], ['C', 0, 100, 100, 100, 100, 0]])).toEqual([0, 0, 100, 75]);
});

it.each(styles)('keeps pointed %s letters on the baseline and the i dot visible', (_style, _base, _file, settings) => {
  const glyphs = courierGlyphs(settings), find = name => glyphs.find(glyph => glyph.name === name);
  for (const name of ['V', 'W', 'v', 'w']) expect(pathBounds(find(name).path)[1], name).toBeGreaterThanOrEqual(-1);
  const path = find('i').path, at = path.findLastIndex(command => command[0] === 'M');
  const dot = pathBounds(path.slice(at));
  expect(dot[3] - dot[1]).toBeGreaterThan(65);
});

it.each(styles)('keeps detached lowercase accents distinct from their %s letter bodies', (_style, _base, _file, settings) => {
  const glyphs = mergeCourierOutlines(courierGlyphs(settings));
  const contours = name => glyphs.find(glyph => glyph.name === name).path.filter(command => command[0] === 'M').length;
  for (const base of ['a', 'e', 'o']) {
    for (const mark of ['acute', 'grave', 'circumflex', 'dieresis'])
      expect(contours(base + mark), base + mark).toBe(contours(base) + (mark === 'dieresis' ? 2 : 1));
  }
});
