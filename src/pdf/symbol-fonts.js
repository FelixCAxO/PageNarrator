// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { glyphNameText } from './type1-font.js';

/**
 * Identify pictograms in the two icon font families seen in LaTeX-made PDFs, by rule rather than
 * by a table of each font's glyphs. Font Awesome holds only icons, so every glyph is nontext
 * unless its name is a standard letter or digit. MarVoSym mixes icons with real text symbols
 * such as the euro sign, so only names the standard glyph list cannot resolve are nontext.
 */
export function recognizedPdfSymbol(fontName, glyphName) {
  if (typeof fontName !== 'string' || fontName.length > 256 || typeof glyphName !== 'string' || glyphName.length > 256) return null;
  const family = fontName.replace(/^[A-Z]{6}\+/, ''), stem = glyphName.split('.', 1)[0];
  if (!stem || stem === '.notdef' || glyphName.startsWith('.')) return null;
  const standard = glyphNameText(stem);
  if (family.startsWith('FontAwesome')) {
    if (standard && /^[\p{L}\p{N}]+$/u.test(standard)) return null;
    // A uniXXXX name in the Private Use Area states its own code point; other icons become an object.
    const point = /^(?:uni|u)([0-9A-Fa-f]{4})$/.exec(stem), code = point ? parseInt(point[1], 16) : 0;
    const unicode = code >= 0xe000 && code <= 0xf8ff ? point[1].toLowerCase() : null;
    return { kind: 'nontext', fontFamily: family, glyphName, name: stem, unicode, text: unicode ? String.fromCodePoint(code) : '￼' };
  }
  if (family !== 'MarVoSym' || standard) return null;
  return { kind: 'nontext', fontFamily: family, glyphName, name: stem, unicode: null, text: '￼' };
}
/** Keep source text/selectable geometry intact; mask only independently identifiable nontext ranges. */
export function pdfNarrationSource(item) {
  const text = String(item?.str ?? ''), ranges = item?.recognizedSymbols;
  if (!Array.isArray(ranges) || !ranges.length || ranges.length > text.length) return text;
  const output = text.split(''); let previous = 0;
  for (const range of ranges) {
    if (!range || !Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.length) || range.start < previous || range.length < 1 || range.start + range.length > text.length) continue;
    const symbol = recognizedPdfSymbol(range.fontFamily, range.glyphName);
    if (!symbol || range.kind !== 'nontext' || range.name !== symbol.name || range.unicode !== symbol.unicode
      || text.slice(range.start, range.start + range.length) !== symbol.text) continue;
    output.fill(' ', range.start, range.start + range.length); previous = range.start + range.length;
  }
  return output.join('');
}
