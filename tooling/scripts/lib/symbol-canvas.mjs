// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Drawing surface for original symbol glyphs. Shapes are described in a unit
// square and placed into the glyph's standard bounding box, so sizes, positions
// and advances follow the Adobe Core 14 metrics while every outline is our own.
import { readFileSync } from 'node:fs';
import { afmPath } from './adobe-core14.mjs';
import { stroke, transform, pathBounds, compactStroke, polygon } from './courier-geometry.mjs';

/** Glyph name -> { code, advance, box: [llx, lly, urx, ury] } from an AFM file. */
export function readAfmGlyphs(name) {
  const glyphs = new Map(), file = afmPath(name);
  for (const line of readFileSync(file, 'latin1').split(/\r?\n/)) {
    const match = /^C (-?\d+) ; WX (\d+) ; N (\S+) ; B (-?\d+) (-?\d+) (-?\d+) (-?\d+) ;/.exec(line);
    if (match) glyphs.set(match[3], { code: Number(match[1]), advance: Number(match[2]), box: match.slice(4, 8).map(Number) });
  }
  if (!glyphs.size) throw new Error('No character metrics in ' + name);
  return glyphs;
}

/** Helpers that draw in unit coordinates (origin bottom-left) inside `box` with a pen of `weight`. */
export function canvas(box, weight) {
  const [llx, lly, urx, ury] = box, W = urx - llx, H = ury - lly, pen = Math.min(weight, W, H);
  // Stroke centre lines are inset by half the pen so the ink touches the box exactly.
  const sx = x => llx + pen / 2 + x * (W - pen), sy = y => lly + pen / 2 + y * (H - pen);
  const fx = x => llx + x * W, fy = y => lly + y * H;
  const arcCommands = (cx, cy, rx, ry, from, to, mx, my) => {
    const commands = [], steps = Math.max(1, Math.ceil(Math.abs(to - from) / 90)), span = (to - from) / steps * Math.PI / 180;
    const k = 4 / 3 * Math.tan(span / 4), at = t => [mx(cx + rx * Math.cos(t)), my(cy + ry * Math.sin(t))];
    const tangent = t => [(mx(cx + rx) - mx(cx)) * -Math.sin(t), (my(cy + ry) - my(cy)) * Math.cos(t)];
    for (let i = 0; i < steps; ++i) {
      const a = from * Math.PI / 180 + i * span, b = a + span, p = at(a), q = at(b), u = tangent(a), v = tangent(b);
      if (!i) commands.push(['M', ...p]);
      commands.push(['C', p[0] + k * u[0], p[1] + k * u[1], q[0] - k * v[0], q[1] - k * v[1], ...q]);
    }
    return commands;
  };
  return {
    W, H, pen,
    /** x-radius that makes a stroked (or with `filled`, a filled) ellipse of y-radius `ry` a circle. */
    round: (ry, filled = false) => filled ? ry * H / W : ry * (H - pen) / Math.max(1, W - pen),
    /** Stroked polyline. */
    L: (...points) => stroke(points.map(([x, y], i) => [i ? 'L' : 'M', sx(x), sy(y)]), pen),
    /** Stroked polyline with a lighter or heavier pen (factor of the glyph pen). */
    Lw: (factor, ...points) => stroke(points.map(([x, y], i) => [i ? 'L' : 'M', sx(x), sy(y)]), pen * factor),
    /** Stroked elliptical arc, angles in degrees counter-clockwise from the positive x axis. */
    A: (cx, cy, rx, ry, from = 0, to = 360) => stroke(arcCommands(cx, cy, rx, ry, from, to, sx, sy), pen),
    /** Stroked cubic curve through unit-space control points [p0, c1, c2, p1, c1, c2, p1, ...]. */
    C: (start, ...rest) => stroke([['M', sx(start[0]), sy(start[1])], ...Array.from({ length: rest.length / 3 }, (_, i) =>
      ['C', ...rest.slice(i * 3, i * 3 + 3).flatMap(([x, y]) => [sx(x), sy(y)])])], pen),
    /** Filled polygon over the full box. */
    P: (...points) => polygon(points.map(([x, y]) => [fx(x), fy(y)])),
    /** Filled ellipse over the full box; with angles, the segment closed by its chord. */
    E: (cx, cy, rx, ry, from = 0, to = 360) => [...arcCommands(cx, cy, rx, ry, from, to, fx, fy), ['Z']],
    /** An existing outline scaled plainly into a sub-rectangle of the box (strokes scale with it). */
    G: (path, x0 = 0, y0 = 0, x1 = 1, y1 = 1) => {
      const b = pathBounds(path), kx = (fx(x1) - fx(x0)) / (b[2] - b[0]), ky = (fy(y1) - fy(y0)) / (b[3] - b[1]);
      return transform(path, { sx: kx, sy: ky, dx: fx(x0) - b[0] * kx, dy: fy(y0) - b[1] * ky });
    },
  };
}

/** Fit a drawn outline to `box`, restoring vertical stem thickness `pen` after the horizontal change. */
export function fitBox(path, box, pen) {
  const b = pathBounds(path), inkW = b[2] - b[0], W = box[2] - box[0], ky = (box[3] - box[1]) / (b[3] - b[1]);
  const lifted = transform(path, { sy: ky, dy: box[1] - b[1] * ky });
  if (inkW <= pen * 1.2 || W <= pen * 1.2) { const kx = W / inkW; return { path: transform(lifted, { sx: kx, dx: box[0] - b[0] * kx }) }; }
  const kx = (W - pen) / (inkW - pen);
  if (Math.abs(kx - 1) < .01) return { path: transform(lifted, { dx: box[0] - b[0] }) };
  if (kx < 1) return { path: compactStroke(lifted, kx, pen, box[0] - b[0] * kx + pen * (1 - kx) / 2) };
  const erode = pen * (kx - 1) / 2;
  return { path: transform(lifted, { sx: kx, dx: box[0] - b[0] * kx - erode }), erode };
}
