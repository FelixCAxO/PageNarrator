// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original proportional serif family for unembedded Times. Outlines are
// PageNarrator's own slab-serif strokes; only the advance widths come from the
// Adobe Core 14 AFM files, fetched at build time (see adobe-core14.mjs).
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { courierGlyphs } from './original-courier-font.mjs';
import { transform, compactStroke } from './courier-geometry.mjs';
import { writeTimesCandidateCff } from './times-candidate-cff.mjs';
import { afmPath } from './adobe-core14.mjs';

/** Glyph name -> advance width from an AFM file's character metrics. */
export function readAfmWidths(name) {
  const widths = new Map();
  for (const line of readFileSync(afmPath(name), 'latin1').split(/\r?\n/)) {
    const match = /^C -?\d+ ; WX (\d+) ; N (\S+) ;/.exec(line);
    if (match) widths.set(match[2], Number(match[1]));
  }
  if (!widths.size) throw new Error('No character metrics in ' + name);
  return widths;
}

/** Union construction strokes; glyphs may ask for horizontal thinning with `erode`. */
export function mergeOutlines(glyphs) {
  const cached = fileURLToPath(new URL('../../../.cache/toolchain/courier-vector/'
    + (process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'), import.meta.url));
  const python = process.env.PN_COURIER_PYTHON || (existsSync(cached) ? cached : 'python');
  const result = spawnSync(python, [fileURLToPath(new URL('./standard-outline.py', import.meta.url))], {
    input: JSON.stringify(glyphs), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true,
  });
  if (result.status !== 0) throw new Error('Outline merge failed. Install tooling/scripts/lib/courier-requirements.txt in PN_COURIER_PYTHON. ' + (result.stderr || result.error || ''));
  return JSON.parse(result.stdout);
}

/**
 * Refit a glyph drawn on a `cell`-wide design to `advance`, keeping its stem width:
 * narrowing dilates the squeezed strokes back, widening is thinned again in mergeOutlines.
 */
export function fitToAdvance(path, advance, pen, cell = 600) {
  const sx = advance / cell;
  if (!path.length || Math.abs(sx - 1) < .01) return { path: transform(path, { sx }) };
  if (sx < 1) return { path: compactStroke(path, sx, pen) };
  return { path: transform(path, { sx }), erode: pen * (sx - 1) / 2 };
}

const styles = { 'Times-Roman': {}, 'Times-Bold': { bold: true }, 'Times-Italic': { italic: true }, 'Times-BoldItalic': { bold: true, italic: true } };
export const SERIF_STYLES = Object.keys(styles);
export function serifGlyphs(style) {
  const { bold = false, italic = false } = styles[style], pen = bold ? 80 : 56, widths = readAfmWidths(style);
  // Courier's outlines are stored squashed to 86% height; undo that for Times-like proportions.
  const fitted = courierGlyphs({ bold }).map(({ name, path }) => {
    const advance = name === '.notdef' ? 250 : widths.get(name);
    return advance === undefined ? null : { name, advance, ...fitToAdvance(transform(path, { sy: 1 / .86 }), advance, pen) };
  }).filter(Boolean);
  const merged = mergeOutlines(fitted);
  // Slant after fitting so stems keep one thickness; shift keeps the slanted ink centred in its advance.
  return italic ? merged.map(glyph => ({ ...glyph, path: transform(glyph.path, { slant: .2, dx: -45 }) })) : merged;
}
export const serifAssetName = style => 'PageNarratorSerif-' + style.replace('Times-', '') + '.cff';
export function buildOriginalSerif(style) {
  return writeTimesCandidateCff('PageNarratorSerif' + style.replace('Times-', ''), serifGlyphs(style));
}
