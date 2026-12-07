// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Paired engine check: an unembedded, widthless standard font must decode and
// position every code identically with a reference asset and an original one.
// usage: node probe-original-standard-fonts.mjs REFERENCE_DIR [REPORT.json]
//   REFERENCE_DIR holds the font programs being replaced (evaluation input only).
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { compareTimesLayouts } from './lib/times-metric-gate.mjs';
import { createPdfDocumentCore } from '../../src/pdf/document-core.js';
import { simplePdf, options } from '../../tests/pdf-engine/fixtures.js';
import { SERIF_STYLES, serifAssetName, buildOriginalSerif } from './lib/original-serif-font.mjs';
import { SYMBOL_FONTS, buildOriginalSymbolFont } from './lib/original-symbol-fonts.mjs';
import { sansAssetName, buildOriginalSans } from './lib/original-sans-font.mjs';

const [referenceDirectory, reportPath] = process.argv.slice(2);
if (!referenceDirectory) throw new Error('Usage: node probe-original-standard-fonts.mjs REFERENCE_DIR [REPORT.json]');
const references = { 'Times-Roman': 'FoxitSerif.pfb', 'Times-Bold': 'FoxitSerifBold.pfb', 'Times-Italic': 'FoxitSerifItalic.pfb',
  'Times-BoldItalic': 'FoxitSerifBoldItalic.pfb', Symbol: 'FoxitSymbol.pfb', ZapfDingbats: 'FoxitDingbats.pfb',
  Helvetica: 'LiberationSans-Regular.ttf', 'Helvetica-Bold': 'LiberationSans-Bold.ttf', 'Helvetica-Oblique': 'LiberationSans-Italic.ttf', 'Helvetica-BoldOblique': 'LiberationSans-BoldItalic.ttf' };
const sansStyles = { Helvetica: 'Regular', 'Helvetica-Bold': 'Bold', 'Helvetica-Oblique': 'Italic', 'Helvetica-BoldOblique': 'BoldItalic' };
const candidates = new Map([...SERIF_STYLES.map(style => [style, { asset: serifAssetName(style), bytes: () => buildOriginalSerif(style) }]),
  ...Object.entries(SYMBOL_FONTS).map(([name, { asset }]) => [name, { asset, bytes: () => buildOriginalSymbolFont(name) }]),
  ...Object.entries(sansStyles).map(([name, style]) => [name, { asset: sansAssetName(style), bytes: () => buildOriginalSans(style) }])]);
const octal = code => '\\' + code.toString(8).padStart(3, '0');
// Sixteen codes per line keeps each text item short; every code from 32 to 255 is shown once.
// WinAnsi code 128 (Euro) is left out: the original fonts use the Adobe standard width (500, 500, 500, 500)
// where three of the replaced Times programs use 722. That is the one intentional metric difference.
// Helvetica in MacRoman has 16 codes the engine maps to no glyph (math symbols outside the Helvetica metrics); they take the
// missing-glyph advance, which is the standard space width in the original font and was 365 in the retired one.
const unmappedMacRoman = [0x7f, 0xad, 0xb0, 0xb2, 0xb3, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xbd, 0xc3, 0xc5, 0xc6, 0xd7, 0xf0];
const content = skip => Array.from({ length: 14 }, (_, row) => `BT /F1 12 Tf 1 0 0 1 36 ${760 - row * 20} Tm (${Array.from({ length: 16 }, (_, i) => 32 + row * 16 + i).filter(code => !skip.includes(code)).map(octal).join('')}) Tj ET`).join('\n');
async function payload(baseFont, encoding, loadAsset) {
  const bytes = simplePdf(content(encoding === 'WinAnsiEncoding' ? [128] : encoding === 'MacRomanEncoding' && baseFont.startsWith('Helvetica') ? unmappedMacRoman : []), { font: `/Type /Font /Subtype /Type1 /BaseFont /${baseFont}${encoding ? ' /Encoding /' + encoding : ''}` });
  const core = await createPdfDocumentCore(bytes, { ...options, loadAsset });
  try { return await core.pagePayload(1); } finally { core.destroy(); }
}
const report = { comparison: 'Exact text, selection geometry and paint positions for codes 32-255; no tolerance', fonts: [] };
for (const [baseFont, candidate] of candidates) {
  const referenceBytes = await readFile(join(referenceDirectory, references[baseFont])), candidateBytes = candidate.bytes();
  // Serve the candidate under whichever asset name the engine asks for, so this works before and after routing changes.
  const serve = bytes => async path => /^standard_fonts\/(?:Foxit|Liberation|PageNarrator(?:Serif|Sans|Symbol|Dingbats))/.test(path) ? bytes : options.loadAsset(path);
  // The engine does not decode non-ASCII codes of Helvetica's built-in encoding, so that family is probed in the two named encodings.
  for (const encoding of baseFont.startsWith('Times') ? [null, 'WinAnsiEncoding', 'MacRomanEncoding'] : baseFont.startsWith('Helvetica') ? ['WinAnsiEncoding', 'MacRomanEncoding'] : [null]) {
    const expected = await payload(baseFont, encoding, serve(referenceBytes)), actual = await payload(baseFont, encoding, serve(candidateBytes));
    const glyphs = expected.commands.filter(command => command.op === 'text').reduce((sum, command) => sum + command.glyphs.length, 0);
    let result;
    try { result = compareTimesLayouts(actual, expected, glyphs); } catch (error) { result = { passed: false, error: error.message }; }
    report.fonts.push({ baseFont, encoding: encoding || 'built-in', glyphs, ...result });
    console.log(JSON.stringify({ baseFont, encoding: encoding || 'built-in', glyphs, passed: result.passed, changedPaintPositions: result.changedPaintPositions, textEqual: result.textEqual, itemGeometryEqual: result.itemGeometryEqual, unmappedGlyphsEqual: result.unmappedGlyphsEqual, error: result.error }));
  }
}
report.passed = report.fonts.every(font => font.passed);
if (reportPath) await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
if (!report.passed) process.exitCode = 1;
