// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { createHash } from 'node:crypto';
import { buildOriginalCourier } from './original-courier-font.mjs';

export const retiredCourierFiles = ['FoxitFixed.pfb', 'FoxitFixedBold.pfb', 'FoxitFixedItalic.pfb', 'FoxitFixedBoldItalic.pfb']
  .map(name => 'standard_fonts/' + name);
export const courierNoticePath = 'standard_fonts/PageNarratorCourier-NOTICE.txt';
export function originalCourierAssets() {
  const notice = Buffer.from('PageNarrator Courier\nCopyright 2026 Felix Olsson\nSPDX-License-Identifier: GPL-3.0-or-later\n\nOriginal monospaced slab-serif glyph designs and generator.\nNo third-party font outlines, measurements or font programs were used as generator inputs.\nThe development geometry tool is not included in these fonts.\nSee legal/GPL-3.0.txt in the extension, or the repository LICENSE.\n');
  const assets = [['Regular', {}], ['Bold', { bold: true }], ['Oblique', { italic: true }], ['BoldOblique', { bold: true, italic: true }]]
    .map(([style, settings]) => ({ path: 'standard_fonts/PageNarratorCourier-' + style + '.cff', role: 'original-font', bytes: buildOriginalCourier(settings) }));
  assets.push({ path: courierNoticePath, role: 'license', bytes: notice });
  return assets.map(({ bytes, ...file }) => ({ bytes, entry: { ...file, bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'), source: 'original:tooling/scripts/lib/original-courier-font.mjs', license: courierNoticePath } }));
}
