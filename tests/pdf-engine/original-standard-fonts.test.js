import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createPdfDocumentCore } from '../../src/pdf/document-core.js';
import { simplePdf, options } from './fixtures.js';
import { readAfmGlyphs } from '../../tooling/scripts/lib/symbol-canvas.mjs';
import { hasAdobeCore14 } from '../../tooling/scripts/lib/adobe-core14.mjs';
import { standardFontPaths, retiredStandardFontFiles } from '../../tooling/scripts/lib/standard-font-assets.mjs';

const fonts = { 'Times-Roman': 'PageNarratorSerif-Roman.cff', 'Times-Bold': 'PageNarratorSerif-Bold.cff', 'Times-Italic': 'PageNarratorSerif-Italic.cff',
  'Times-BoldItalic': 'PageNarratorSerif-BoldItalic.cff', Symbol: 'PageNarratorSymbol.cff', ZapfDingbats: 'PageNarratorDingbats.cff' };
const payload = async (font, content) => {
  const core = await createPdfDocumentCore(simplePdf(content, { font: `/Type /Font /Subtype /Type1 /BaseFont /${font}` }), options);
  try { return await core.pagePayload(1); } finally { core.destroy(); }
};

describe('original standard fonts', () => {
  it('ships exactly the original assets and none of the retired programs', () => {
    const manifest = JSON.parse(readFileSync('engines/vendor/pdf-data/manifest.json', 'utf8')).files.map(file => file.path);
    for (const path of standardFontPaths) expect(manifest).toContain(path);
    for (const path of retiredStandardFontFiles) expect(manifest).not.toContain(path);
    for (const name of Object.values(fonts)) expect(standardFontPaths).toContain('standard_fonts/' + name);
    expect(standardFontPaths.filter(path => path.includes('PageNarratorSans-'))).toHaveLength(4);
  });
  // The AFMs are fetched build inputs (tooling/scripts/fetch-adobe-core14.mjs), absent from a fresh checkout.
  it.skipIf(!hasAdobeCore14()).each(Object.keys(fonts))('lays out every built-in %s code by its standard advance', async name => {
    // The AFM character codes are the font's built-in encoding; eight codes per line keeps items short.
    // Codes 128-141 (Dingbats bracket ornaments) are outside the engine's predefined encoding, as they were for the retired font.
    const encoded = [...readAfmGlyphs(name).values()].filter(glyph => glyph.code >= 32 && !(glyph.code >= 128 && glyph.code <= 141)).sort((a, b) => a.code - b.code);
    const lines = Array.from({ length: Math.ceil(encoded.length / 8) }, (_, i) => encoded.slice(i * 8, i * 8 + 8));
    const value = await payload(name, lines.map((line, i) => `BT /F1 10 Tf 1 0 0 1 20 ${780 - i * 14} Tm (${line.map(glyph => '\\' + glyph.code.toString(8).padStart(3, '0')).join('')}) Tj ET`).join('\n'));
    const painted = value.commands.filter(command => command.op === 'text');
    expect(painted.reduce((sum, command) => sum + command.glyphs.length, 0)).toBe(encoded.length);
    expect(value.inspection.unmappedGlyphs).toBe(0);
    for (const [i, command] of painted.entries()) {
      let x = 0;
      for (const [j, glyph] of command.glyphs.entries()) { expect(glyph.x).toBeCloseTo(x, 6); x += lines[i][j].advance / 1000; }
    }
  });
  it('decodes Symbol and Dingbats codes to their characters', async () => {
    expect((await payload('Symbol', 'BT /F1 10 Tf 1 0 0 1 20 700 Tm (ab) Tj ET')).items[0].str).toBe('αβ');
    expect((await payload('ZapfDingbats', 'BT /F1 10 Tf 1 0 0 1 20 700 Tm (4H) Tj ET')).items[0].str).toBe('✔★');
  });
});