import { describe, expect, it } from 'vitest';
import { parseCffFont } from '../../src/pdf/cff-font.js';
import { createPdfDocumentCore } from '../../src/pdf/document-core.js';
import { buildCffOpenType, privateGlyphCode } from '../../src/pdf/font-container.js';
import { miniatureCidCff, miniatureNameKeyedCff } from './cmap-cff-fixture.js';
import { options, simplePdf, stream } from './fixtures.js';

function documentWithCff(program, subtype, codes) {
  const [first, second] = codes;
  return simplePdf(`BT /F1 12 Tf 1 Tr <${first}${second}> Tj ET`, {
    font: '/Type /Font /Subtype /Type0 /BaseFont /Embedded /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 9 0 R',
    extra: [
      '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /Embedded /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 7 0 R /DW 600 >>',
      '<< /Type /FontDescriptor /FontName /Embedded /FontFile3 8 0 R >>',
      stream(program, `/Subtype /${subtype}`),
      stream(`begincmap 2 beginbfchar <${first}> <0058> <${second}> <0059> endbfchar endcmap`),
    ],
  });
}

async function payload(data) {
  const core = await createPdfDocumentCore(data, options);
  try { return await core.pagePayload(1); } finally { core.destroy(); }
}

function wrap(cff) {
  return buildCffOpenType(parseCffFont(cff), [0, 600, 700]);
}

describe('OpenType-wrapped PDF CID CFF', () => {
  it.each(['OpenType', 'CIDFontType0C'])('uses the CFF charset with an %s stream declaration', async subtype => {
    const actual = await payload(documentWithCff(wrap(miniatureCidCff()), subtype, ['1ecf', '0108']));
    expect(actual.items.map(item => item.str).join('')).toBe('XY');
    const glyphs = actual.commands.find(command => command.op === 'text').glyphs;
    expect(glyphs.map(glyph => glyph.renderText)).toEqual([2, 1].map(gid => String.fromCodePoint(privateGlyphCode(gid))));
    expect(glyphs.map(glyph => glyph.outline[0].points)).toEqual([[200, 100], [100, 0]]);
  });

  it('uses the GID directly for name-keyed CFF and reads the separate ToUnicode text', async () => {
    const actual = await payload(documentWithCff(wrap(miniatureNameKeyedCff()), 'OpenType', ['0002', '0001']));
    expect(actual.items.map(item => item.str).join('')).toBe('XY');
    const glyphs = actual.commands.find(command => command.op === 'text').glyphs;
    expect(glyphs.map(glyph => glyph.renderText)).toEqual([2, 1].map(gid => String.fromCodePoint(privateGlyphCode(gid))));
    expect(glyphs.map(glyph => glyph.outline[0].points)).toEqual([[300, 0], [100, 0]]);
  });

  it('rejects a CFF table that runs beyond its OpenType container', async () => {
    const program = wrap(miniatureCidCff());
    const view = new DataView(program.buffer);
    expect(new TextDecoder().decode(program.subarray(12, 16))).toBe('CFF ');
    view.setUint32(24, program.length);
    await expect(payload(documentWithCff(program, 'CIDFontType0C', ['1ecf', '0108'])))
      .rejects.toMatchObject({ code: 'pdf_corrupt' });
  });
});
