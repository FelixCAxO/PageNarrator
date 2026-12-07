// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original general-purpose fallback family (unembedded Helvetica/Arial and CID
// fonts). Latin comes from PageNarrator's own Courier strokes refitted to the
// Helvetica advances in the Adobe AFM files (build input only); accented letters
// are composed from Unicode decompositions; Greek, Cyrillic and symbols are
// drawn in original-sans-glyphs.mjs. No third-party outline is an input.
import { readFileSync } from 'node:fs';
import { afmPath } from './adobe-core14.mjs';
import { cachedAdobeGlyphLists } from '../fetch-adobe-pdf-data.mjs';
import { courierGlyphs } from './original-courier-font.mjs';
import { transform, pathBounds } from './courier-geometry.mjs';
import { canvas } from './symbol-canvas.mjs';
import { fitToAdvance, mergeOutlines } from './original-serif-font.mjs';
import { sansRecipes } from './original-sans-glyphs.mjs';
import { writeTrueType } from './truetype-writer.mjs';

// The repertoire the fallback has to serve: Latin, Greek, Cyrillic, punctuation, symbols and box drawing.
export const SANS_COVERAGE = '20-7e a0-17f 192 1fa-1ff 218-21b 2c6-2c7 2c9 2d8-2dd 37e 384-38a 38c 38e-3a1 3a3-3ce 400-45f 472-473 490-491 1e80-1e85 1ef2-1ef3 2010-2011 2013-2015 2017-201e 2020-2022 2026 2030 2032-2033 2039-203a 203c 203e 2044 207f 20a3-20a4 20a7 20ac 2105 2113 2116 2122 2126 212e 215b-215e 2190-2195 21a8 2202 2206 220f 2211-2212 2215 2219-221a 221e-221f 2229 222b 2248 2260-2261 2264-2265 2302 2310 2320-2321 2500 2502 250c 2510 2514 2518 251c 2524 252c 2534 253c 2550-256c 2580 2584 2588 258c 2590-2593 25a0-25a1 25aa-25ac 25b2 25ba 25bc 25c4 25ca-25cb 25cf 25d8-25d9 25e6 263a-263c 2640 2642 2660 2663 2665-2666 266a-266c f001-f002 f6c3 fb01-fb02'
  .split(' ').flatMap(range => { const [a, b = a] = range.split('-').map(hex => parseInt(hex, 16)); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });

export const SANS_STYLES = { Regular: { afm: 'Helvetica' }, Bold: { afm: 'Helvetica-Bold', bold: true }, Italic: { afm: 'Helvetica-Oblique', italic: true }, BoldItalic: { afm: 'Helvetica-BoldOblique', bold: true, italic: true } };
export const sansAssetName = style => `PageNarratorSans-${style}.ttf`;
// Line metrics match the Arial-compatible values the engine has always reported for this fallback, so text geometry is unchanged.
const ASCENT = 905, DESCENT = -212;

function afmWidths(name) {
  const widths = new Map(), file = afmPath(name);
  for (const line of readFileSync(file, 'latin1').split(/\r?\n/)) { const match = /^C -?\d+ ; WX (\d+) ; N (\S+) ;/.exec(line); if (match) widths.set(match[2], Number(match[1])); }
  return widths;
}
const marks = { 0x300: 'grave', 0x301: 'acute', 0x302: 'circumflex', 0x303: 'tilde', 0x304: 'macron', 0x306: 'breve', 0x307: 'dotaccent', 0x308: 'dieresis',
  0x30a: 'ring', 0x30b: 'hungarumlaut', 0x30c: 'caron', 0x327: 'cedilla', 0x328: 'ogonek', 0x326: 'comma' };
const below = new Set([0x327, 0x328, 0x326]);

/** Every glyph of one style as { code, advance, path }, before the final outline merge. Throws on a code without a drawing. */
export function sansGlyphs(style, { listMissing = false } = {}) {
  const { afm, bold = false, italic = false } = SANS_STYLES[style], pen = bold ? 80 : 56, widths = afmWidths(afm);
  // Courier's outlines are stored squashed to 86% height; undo that to get the drawn proportions.
  const roster = new Map(courierGlyphs({ bold }).map(glyph => [glyph.name, transform(glyph.path, { sy: 1 / .86 })]));
  const namesByCode = new Map();
  for (const [name, text] of Object.entries(cachedAdobeGlyphLists().agl)) if ([...text].length === 1) { const code = text.codePointAt(0); namesByCode.set(code, [...(namesByCode.get(code) || []), name]); }
  const standardWidth = code => { for (const name of namesByCode.get(code) || []) if (widths.has(name)) return widths.get(name); return undefined; };
  const rosterName = code => (namesByCode.get(code) || []).find(name => roster.get(name)?.length);
  // Stage 1: fit every Latin outline that is used directly or as a part, and clean it (fitting may need thinning).
  const parts = new Map(), queue = [];
  const part = (name, advance) => { const key = name + '@' + advance; if (!parts.has(key)) { parts.set(key, queue.length); queue.push({ name: key, advance, ...fitToAdvance(roster.get(name), advance, pen) }); } return key; };
  const natural = name => { const b = pathBounds(roster.get(name)); return Math.round(b[2] - b[0] + 2 * 60); };
  const latinAdvance = code => standardWidth(code) ?? natural(rosterName(code));
  const plans = new Map();
  const plan = code => {
    if (plans.has(code)) return plans.get(code);
    let result;
    if (code === 0x20 || code === 0xa0) result = { advance: standardWidth(0x20), build: () => [] };
    else if (sansRecipes[code]) { const prepared = sansRecipes[code](context); result = { recipe: sansRecipes[code], prepared, advance: prepared.advance }; }
    else if (rosterName(code)) { const advance = latinAdvance(code), key = part(rosterName(code), advance); result = { advance, build: clean => clean.get(key) }; }
    else {
      const [base, ...rest] = [...String.fromCodePoint(code).normalize('NFD')].map(ch => ch.codePointAt(0));
      if (!rest.length || rest.some(mark => !marks[mark])) throw new Error('No original drawing for U+' + code.toString(16).toUpperCase().padStart(4, '0'));
      // Marks above a dotted letter replace its dot.
      const dotless = rest.some(mark => !below.has(mark)) && base === 0x69 ? 0x131 : base, inner = plan(dotless);
      const markKeys = rest.map(mark => part(marks[mark], 600));
      result = { advance: inner.advance, composed: true, build: (clean, built) => {
        const body = built(dotless), box = body.length ? pathBounds(body) : [0, 0, inner.advance, 450]; let top = box[3], out = [...body];
        rest.forEach((mark, i) => {
          const shape = clean.get(markKeys[i]), b = pathBounds(shape);
          if (mark === 0x326) out.push(...transform(shape, { sx: .8, sy: .8, dx: (box[0] + box[2]) / 2 - (b[0] + b[2]) / 2 * .8, dy: -70 - b[3] * .8 }));
          else if (mark === 0x327) out.push(...transform(shape, { dx: (box[0] + box[2]) / 2 - (b[0] + b[2]) / 2 }));
          else if (mark === 0x328) out.push(...transform(shape, { dx: box[2] - b[2] }));
          else { out.push(...transform(shape, { dx: (box[0] + box[2]) / 2 - (b[0] + b[2]) / 2, dy: top + 60 - b[1] })); top += 60 + b[3] - b[1]; }
        });
        return out;
      } };
    }
    plans.set(code, result); return result;
  };
  // Recipes may reuse a Latin outline at a chosen advance; they declare those parts while planning.
  const context = { pen, bold, part: (name, advance) => part(name, advance ?? widths.get(name) ?? natural(name)), width: name => widths.get(name), box: (x0, y0, x1, y1) => canvas([x0, y0, x1, y1], pen) };
  const missing = [];
  for (const code of SANS_COVERAGE) {
    try { const entry = plan(code); if (entry.recipe && !entry.prepared) { entry.prepared = entry.recipe(context); entry.advance = entry.prepared.advance; } }
    catch (error) { if (!listMissing || !/No original drawing/.test(error.message)) throw error; missing.push(code.toString(16)); }
  }
  if (listMissing) return missing;
  const merged = mergeOutlines(queue), clean = new Map(merged.map(glyph => [glyph.name, glyph.path]));
  const cache = new Map(), built = code => {
    if (!cache.has(code)) { const entry = plan(code); cache.set(code, entry.recipe ? entry.prepared.draw(clean) : entry.build(clean, built)); }
    return cache.get(code);
  };
  const glyphs = SANS_COVERAGE.map(code => {
    const drawn = built(code), glyph = { code, advance: plan(code).advance, ...(Array.isArray(drawn) ? { path: drawn } : drawn) };
    // Every glyph the Helvetica metrics name takes that advance, so the font alone supplies the standard widths;
    // a wider drawing is narrowed to fit, a narrower one keeps its shape and gains space on the right.
    const target = standardWidth(code);
    if (target !== undefined && target !== glyph.advance) { if (target < glyph.advance) glyph.path = transform(glyph.path, { sx: target / glyph.advance }); glyph.advance = target; }
    return glyph;
  });
  const final = mergeOutlines(glyphs.map(glyph => ({ ...glyph, name: 'u' + glyph.code.toString(16) })));
  return italic ? final.map(glyph => ({ ...glyph, path: transform(glyph.path, { slant: .2, dx: -45 }) })) : final;
}
export function buildOriginalSans(style) {
  const { bold = false, italic = false } = SANS_STYLES[style], glyphs = sansGlyphs(style);
  return writeTrueType({ family: 'PageNarrator Sans', style: style.replace('BoldItalic', 'Bold Italic'), ascent: ASCENT, descent: DESCENT, bold, italic, italicAngle: italic ? -11.3 : 0,
    // The missing-glyph advance is the standard space width.
    glyphs: [{ advance: afmWidths(SANS_STYLES[style].afm).get('space'), path: [] }, ...glyphs.map(glyph => ({ advance: glyph.advance, path: glyph.path, codes: [glyph.code] }))] });
}
