// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadSimplePdfFont } from '../../src/pdf/fonts.js';
import { afmPath, hasAdobeCore14 } from '../../tooling/scripts/lib/adobe-core14.mjs';

const root = new URL('../../', import.meta.url);
const loadAsset = async asset => new Uint8Array(readFileSync(new URL(`engines/vendor/pdf-data/${asset}`, root)));
// Adobe's per-code widths, read from the fetched build-time AFM inputs (tooling/scripts/fetch-adobe-core14.mjs).
function adobeWidths(name) {
  const byCode = new Map(), byName = new Map();
  for (const line of readFileSync(afmPath(name), 'latin1').split(/\r?\n/)) {
    const match = /^C (-?\d+) ; WX (\d+) ; N (\S+) ;/.exec(line); if (!match) continue;
    byName.set(match[3], Number(match[2])); if (match[1] !== '-1') byCode.set(Number(match[1]), Number(match[2]));
  }
  return { byCode, byName };
}
function unembeddedFont(base, differences = []) {
  const name = value => ({ kind: 'name', value }), number = value => ({ kind: 'number', number: value });
  const font = { kind: 'dictionary', fields: { Subtype: name('Type1'), BaseFont: name(base), Encoding: { kind: 'dictionary', fields: {
    BaseEncoding: name('WinAnsiEncoding'), Differences: { kind: 'array', values: differences.flatMap(([code, glyph]) => [number(code), name(glyph)]) } } } } };
  const resolve = id => id === 1 ? font : id;
  return { field: (id, key) => resolve(id)?.fields?.[key] ?? 0, node: resolve, name: id => resolve(id)?.value ?? '', text: node => node.value,
    number: (id, fallback = 0) => resolve(id)?.kind === 'number' ? resolve(id).number : fallback, array: id => resolve(id).values };
}

describe.skipIf(!hasAdobeCore14())('unembedded Helvetica-family fonts take Adobe advances from the original fallback fonts', () => {
  it.each([['Helvetica', 'Helvetica'], ['Helvetica-Bold', 'Helvetica-Bold'], ['Helvetica-Oblique', 'Helvetica-Oblique'], ['Helvetica-BoldOblique', 'Helvetica-BoldOblique'], ['ArialMT', 'Helvetica']])(
    '%s matches the %s AFM for every standard-encoded code and non-WinAnsi glyph names', async (base, afm) => {
      const { byName } = adobeWidths(afm);
      const extra = ['lessequal', 'notequal', 'summation', 'partialdiff', 'Delta', 'radical', 'lozenge', 'dcaron', 'lcaron', 'tcaron', 'commaaccent'];
      const font = await loadSimplePdfFont(unembeddedFont(base, extra.map((glyph, i) => [0x80 + i, glyph])), 1, loadAsset);
      const codes = Array.from({ length: 95 }, (_, i) => 32 + i), decoded = font.decode(Uint8Array.from(codes));
      // WinAnsi codes 32-126 match StandardEncoding except 39 and 96 (quotesingle and grave).
      const winAnsi = { 39: 'quotesingle', 96: 'grave' };
      expect(decoded.map(glyph => glyph.width)).toEqual(codes.map(code => winAnsi[code] ? byName.get(winAnsi[code]) : adobeWidths(afm).byCode.get(code)));
      expect(font.decode(Uint8Array.from(extra.map((_, i) => 0x80 + i))).map(glyph => glyph.width)).toEqual(extra.map(glyph => byName.get(glyph)));
    });
});
