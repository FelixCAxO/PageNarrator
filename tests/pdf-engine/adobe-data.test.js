// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createPdfDocumentCore } from '../../src/pdf/document-core.js';
import { ADOBE_DATA_PINS, fetchAdobeData, withAdobeData } from '../../src/pdf/adobe-data.js';
import { glyphNameCharacters, glyphNameState, ownGlyphNameScheme } from '../../src/pdf/glyph-names.js';
import { pdfLatinGlyphName } from '../../src/pdf/latin-encodings.js';
import { predefinedPdfGlyphNames } from '../../src/pdf/predefined-encodings.js';
import { standardGlyphName } from '../../src/pdf/type1-font.js';
import { loadAsset, options, show, simplePdf } from './fixtures.js';

const firstText = async font => {
  const core = await createPdfDocumentCore(simplePdf(show('AB'), { font }), options);
  try { return (await core.pagePayload(1)).items.map(item => item.str).join(''); } finally { core.destroy(); }
};

describe('Adobe PDF data is downloaded, not distributed', () => {
  it('keeps no Adobe mapping data or notice in the repository', () => {
    expect(existsSync('engines/vendor/pdf-glyphs')).toBe(false);
    expect(existsSync('extension/public/legal/Adobe-BSD-3-Clause-LICENSE.txt')).toBe(false);
    expect(readdirSync('engines/vendor/pdf-cmaps').sort()).toEqual(['README.md', 'manifest.json']);
    expect([...ADOBE_DATA_PINS.values()].every(file => /^https:\/\/raw\.githubusercontent\.com\/adobe-type-tools\/[a-z-]+\/[0-9a-f]{40}\//.test(file.source))).toBe(true);
  });

  it('names every glyph of the built-in PDF encodings by original rules alone', () => {
    const names = new Set(predefinedPdfGlyphNames('Symbol').values());
    for (let code = 32; code < 256; code++) for (const name of [standardGlyphName(code), pdfLatinGlyphName('WinAnsiEncoding', code), pdfLatinGlyphName('MacRomanEncoding', code)]) names.add(name);
    names.delete('.notdef');
    const before = glyphNameState();
    for (const name of names) expect(glyphNameCharacters(name), name).not.toBeNull();
    for (const name of predefinedPdfGlyphNames('ZapfDingbats').values()) expect(glyphNameCharacters(name, true), name).not.toBeNull();
    expect(glyphNameState()).toEqual(before);
    expect(['Aogonek', 'Scommaaccent', 'Lcommaaccent', 'Omegatonos', 'iotadieresistonos', 'Ohornacute', 'alpha', 'Omega', 'Odblacute', 'Udieresisbelow'].map(name => glyphNameCharacters(name)).join(''))
      .toBe('ĄȘĻΏΐỚαΩŐṲ');
    expect(['a1', 'a20', 'a71', 'a120', 'a161'].map(name => glyphNameCharacters(name, true)).join('')).toBe('✁✔●①→');
  });

  it('verifies a download against its pin and names the missing connection', async () => {
    const cached = await loadAsset('../pdf-cmaps/UniJIS-UCS2-H');
    const served = await fetchAdobeData('../pdf-cmaps/UniJIS-UCS2-H', { cacheStorage: null, fetcher: async url => {
      expect(url).toBe(ADOBE_DATA_PINS.get('../pdf-cmaps/UniJIS-UCS2-H').source); return new Response(cached);
    } });
    expect(served).toEqual(cached);
    await expect(fetchAdobeData('../pdf-cmaps/UniJIS-UCS2-H', { cacheStorage: null, fetcher: async () => new Response('altered') }))
      .rejects.toMatchObject({ code: 'pdf_network' });
    await expect(fetchAdobeData('../pdf-cmaps/../../secret', { cacheStorage: null })).rejects.toMatchObject({ code: 'pdf_configuration' });
    const packaged = vi.fn(async () => new Uint8Array(1));
    await withAdobeData(packaged)('standard_fonts/PageNarratorSans-Regular.ttf');
    expect(packaged).toHaveBeenCalledWith('standard_fonts/PageNarratorSans-Regular.ttf');
  });

  it('never fetches the glyph list for TeX math or icon fonts, whose names it does not cover', async () => {
    const requests = [];
    const spy = async name => { requests.push(name); return loadAsset(name); };
    const pdf = simplePdf(show('AB'), { font: '/Type /Font /Subtype /Type1 /BaseFont /ABCDEF+CMEX10 /Encoding << /BaseEncoding /WinAnsiEncoding /Differences [65 /summationdisplay /parenleftbig] >>' });
    const core = await createPdfDocumentCore(pdf, { ...options, loadAsset: spy });
    try { await core.pagePayload(1).catch(() => null); } finally { core.destroy(); }
    expect(requests.filter(name => name.startsWith('../pdf-glyphs/'))).toEqual([]);
    expect(glyphNameState().generation).toBe(0);
    expect(['CMEX10', 'XYZABC+CMSY10', 'LMMathExtension10-Regular', 'txexs', 'FontAwesome5Free-Solid', 'MarVoSym'].every(ownGlyphNameScheme)).toBe(true);
    expect(['CMR10', 'Helvetica', 'STIXGeneral-Regular', 'ZapfDingbats', 'CMEXTRA', undefined].some(ownGlyphNameScheme)).toBe(false);
  });

  it('fetches the glyph list only for a name the rules miss, then rebuilds that font', async () => {
    expect(await firstText('/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << /BaseEncoding /WinAnsiEncoding /Differences [65 /Aogonek /Lslash] >>')).toBe('ĄŁ');
    expect(glyphNameState().generation).toBe(0);
    expect(await firstText('/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << /BaseEncoding /WinAnsiEncoding /Differences [65 /afii10017 /afii10066] >>')).toBe('Аб');
    expect(glyphNameState().generation).toBe(1);
    expect(await firstText('/Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats /Encoding << /Differences [65 /a89 /a90] >>')).toBe('❨❩');
  });
});
