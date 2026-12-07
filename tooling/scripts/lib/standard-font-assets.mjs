// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// The original Times, Helvetica-fallback, Symbol and Dingbats replacements and the files they retire.
import { createHash } from 'node:crypto';
import { SERIF_STYLES, serifAssetName, buildOriginalSerif } from './original-serif-font.mjs';
import { SYMBOL_FONTS, buildOriginalSymbolFont } from './original-symbol-fonts.mjs';
import { SANS_STYLES, sansAssetName, buildOriginalSans } from './original-sans-font.mjs';

export const retiredStandardFontFiles = ['FoxitSerif.pfb', 'FoxitSerifBold.pfb', 'FoxitSerifItalic.pfb', 'FoxitSerifBoldItalic.pfb',
  'FoxitSymbol.pfb', 'FoxitDingbats.pfb', 'LICENSE_FOXIT', 'LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf', 'LiberationSans-Italic.ttf',
  'LiberationSans-BoldItalic.ttf', 'LICENSE_LIBERATION'].map(name => 'standard_fonts/' + name);
export const standardFontNoticePath = 'standard_fonts/PageNarratorStandardFonts-NOTICE.txt';
export const standardFontPaths = [...SERIF_STYLES.map(serifAssetName), ...Object.values(SYMBOL_FONTS).map(font => font.asset), ...Object.keys(SANS_STYLES).map(sansAssetName)].map(name => 'standard_fonts/' + name);
const notice = `PageNarrator Serif, PageNarrator Sans, PageNarrator Symbol and PageNarrator Dingbats
Copyright 2026 Felix Olsson
SPDX-License-Identifier: GPL-3.0-or-later

Original glyph outlines and generator. No third-party font outlines or font programs were used.
Glyph names, advance widths and glyph bounding boxes follow the Adobe Core 14 font metrics
(Times, Helvetica, Symbol and ZapfDingbats families). The AFM files are not distributed
with PageNarrator; tooling/metrics/adobe-core14/SOURCE.json pins where the font build fetches them.

This notice also covers iccs/PageNarratorCMYK.icc, an original DeviceCMYK profile written by
tooling/scripts/build-original-cmyk-profile.mjs from PageNarrator's own press model.
`;
const entry = (path, role, bytes) => ({ path, role, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
  source: 'original:tooling/scripts/lib/standard-font-assets.mjs', license: standardFontNoticePath });
/** Manifest entry for an already generated file. */
export const standardFontEntry = (path, bytes) => entry(path, path === standardFontNoticePath ? 'license' : 'original-font', bytes);
/** Regenerates every asset; needs the development outline tool (see docs/original-standard-fonts.md). */
export function buildStandardFontAssets() {
  return [...SERIF_STYLES.map(style => ['standard_fonts/' + serifAssetName(style), buildOriginalSerif(style)]),
    ...Object.entries(SYMBOL_FONTS).map(([name, font]) => ['standard_fonts/' + font.asset, buildOriginalSymbolFont(name)]),
    ...Object.keys(SANS_STYLES).map(style => ['standard_fonts/' + sansAssetName(style), buildOriginalSans(style)]),
    [standardFontNoticePath, Buffer.from(notice)]].map(([path, bytes]) => ({ path, bytes }));
}
