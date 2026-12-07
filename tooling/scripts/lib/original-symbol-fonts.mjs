// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original Symbol and Dingbats fonts for unembedded PDF text. Glyph names,
// advances and bounding boxes follow the Adobe Core 14 AFM files
// (fetched at build time, see adobe-core14.mjs); every outline is our own.
import { courierGlyphs } from './original-courier-font.mjs';
import { transform } from './courier-geometry.mjs';
import { canvas, fitBox, readAfmGlyphs } from './symbol-canvas.mjs';
import { symbolLatin, symbolRecipes } from './original-symbol-glyphs.mjs';
import { dingbatRecipe } from './original-dingbat-glyphs.mjs';
import { mergeOutlines } from './original-serif-font.mjs';
import { writeTimesCandidateCff } from './times-candidate-cff.mjs';

export const SYMBOL_FONTS = {
  Symbol: { asset: 'PageNarratorSymbol.cff', pen: 56 },
  ZapfDingbats: { asset: 'PageNarratorDingbats.cff', pen: 60 },
};

export function symbolFontGlyphs(name) {
  const { pen } = SYMBOL_FONTS[name], afm = readAfmGlyphs(name);
  // Courier's outlines are stored squashed to 86% height; undo that to get the drawn proportions.
  const latin = new Map(courierGlyphs().map(glyph => [glyph.name, transform(glyph.path, { sy: 1 / .86 })]));
  const base = glyphName => { if (!latin.get(glyphName)?.length) throw new Error('No original outline for ' + glyphName); return latin.get(glyphName); };
  const glyphs = [{ name: '.notdef', advance: afm.get('space').advance, path: [] }];
  for (const [glyphName, { advance, box }] of afm) {
    if (box[2] <= box[0] || box[3] <= box[1]) { glyphs.push({ name: glyphName, advance, path: [] }); continue; }
    const recipe = name === 'Symbol' ? symbolRecipes[glyphName] : dingbatRecipe(glyphName);
    // A recipe returns its outline, or { path, cut } when part of the shape is knocked out.
    if (recipe) { const drawn = recipe(canvas(box, pen), base); glyphs.push({ name: glyphName, advance, ...(Array.isArray(drawn) ? { path: drawn } : drawn) }); }
    else if (name === 'Symbol' && symbolLatin[glyphName]) glyphs.push({ name: glyphName, advance, ...fitBox(base(symbolLatin[glyphName]), box, pen) });
    else throw new Error(`No original drawing for ${name} glyph ${glyphName}`);
  }
  return mergeOutlines(glyphs);
}
export function buildOriginalSymbolFont(name) {
  return writeTimesCandidateCff(SYMBOL_FONTS[name].asset.replace('.cff', ''), symbolFontGlyphs(name));
}
