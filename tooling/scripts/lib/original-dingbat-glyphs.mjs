// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original drawings for the Dingbats glyph set, keyed by the Unicode character
// each standard glyph name stands for. Shapes are simple geometric renderings of
// that character's meaning (star, arrow, check mark...), drawn in a unit square.
import { cachedAdobeGlyphLists } from '../fetch-adobe-pdf-data.mjs';
import { symbolRecipes } from './original-symbol-glyphs.mjs';

const rad = Math.PI / 180;
const polar = (r, deg, cx = .5, cy = .5) => [cx + r * Math.cos(deg * rad), cy + r * Math.sin(deg * rad)];
const turn = (points, deg, scale = 1) => points.map(([x, y]) => {
  const dx = (x - .5) * scale, dy = (y - .5) * scale, c = Math.cos(deg * rad), s = Math.sin(deg * rad);
  return [.5 + dx * c - dy * s, .5 + dx * s + dy * c];
});
const starPoints = (n, inner, rot = 90, r = .5) => Array.from({ length: 2 * n }, (_, i) => polar(i % 2 ? r * inner : r, rot + i * 180 / n));
const star = (n, inner, rot) => h => h.P(...starPoints(n, inner, rot));
const closed = (h, points, weight = .7) => h.Lw(weight, ...points, points[0]);
const whiteStar = (n, inner, rot) => h => closed(h, starPoints(n, inner, rot));
/** n straight arms of half-width `half` from the centre. */
const arms = (h, n, half, rot = 90, r = .5, from = 0) => Array.from({ length: n }, (_, i) => {
  const a = rot + i * 360 / n, [px, py] = [Math.cos((a + 90) * rad) * half, Math.sin((a + 90) * rad) * half], s = polar(from, a), e = polar(r, a);
  return h.P([s[0] - px, s[1] - py], [e[0] - px, e[1] - py], [e[0] + px, e[1] + py], [s[0] + px, s[1] + py]);
}).flat();
/** n arms that widen outward into a round end. */
const teardrops = (h, n, size, rot = 90, from = 0) => Array.from({ length: n }, (_, i) => {
  const a = rot + i * 360 / n, c = polar(.5 - size, a), s = polar(from, a), [px, py] = [Math.cos((a + 90) * rad) * size, Math.sin((a + 90) * rad) * size];
  return [...h.P(s, [c[0] - px, c[1] - py], [c[0] + px, c[1] + py]), ...h.E(c[0], c[1], size, size)];
}).flat();
const balloons = (h, n, size, stem, rot = 90) => [...arms(h, n, stem, rot, .5 - size), ...Array.from({ length: n }, (_, i) => { const c = polar(.5 - size, rot + i * 360 / n); return h.E(c[0], c[1], size, size); }).flat()];
const petals = (h, n, size, rot = 90) => Array.from({ length: n }, (_, i) => { const c = polar(.5 - size, rot + i * 360 / n); return h.E(c[0], c[1], size, size); }).flat();
const plus = (t, x0 = 0, y0 = 0, x1 = 1, y1 = 1, cy = .5) => [[.5 - t, y0], [.5 + t, y0], [.5 + t, cy - t], [x1, cy - t], [x1, cy + t], [.5 + t, cy + t], [.5 + t, y1], [.5 - t, y1], [.5 - t, cy + t], [x0, cy + t], [x0, cy - t], [.5 - t, cy - t]];
const block = (s = .18, hl = .45, hh = .5, notch = 0, tail = 0) => [[0, .5 - s], [1 - hl, .5 - s], [1 - hl - notch, .5 - hh], [1, .5], [1 - hl - notch, .5 + hh], [1 - hl, .5 + s], [0, .5 + s], ...(tail ? [[tail, .5]] : [])];
const arrow = (points, deg = 0) => h => h.P(...(deg ? turn(points, deg, .74) : points));
const whiteArrow = (points, shadow = 0) => h => [...closed(h, points.map(([x, y]) => [x * (1 - Math.abs(shadow)), shadow > 0 ? y * (1 - shadow) + shadow : y * (1 + shadow)]), .6),
  ...(shadow ? h.P(...points.map(([x, y]) => [x * (1 - Math.abs(shadow)) + Math.abs(shadow), shadow > 0 ? y * (1 - shadow) : y * (1 + shadow) - shadow])) : [])];
const feathered = (heavy, deg = 0) => h => { const s = heavy ? .16 : .08, t = p => deg ? turn(p, deg, .74) : p;
  return [...h.P(...t(block(s, .3, heavy ? .42 : .32))), ...[0, .12].flatMap(x => h.P(...t([[x, .5 - s], [x + .08, .5 - s], [x + .02, .5 - s - .22], [x - .06, .5 - s - .22]])).concat(h.P(...t([[x, .5 + s], [x + .08, .5 + s], [x + .02, .5 + s + .22], [x - .06, .5 + s + .22]]))))]; };
const heart = symbolRecipes.heart;
const digits = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const numeral = (h, base, n) => n < 9 ? h.G(base(digits[n]), .33, .22, .67, .78) : [...h.G(base('one'), .17, .24, .45, .76), ...h.G(base('zero'), .5, .24, .84, .76)];
const whiteDigit = n => (h, base) => [...h.Lw(.6, ...Array.from({ length: 49 }, (_, i) => polar(.5, i * 7.5))), ...numeral(h, base, n)];
const blackDigit = n => (h, base) => ({ path: h.E(.5, .5, .5, .5), cut: numeral(h, base, n) });
const scissors = open => h => [...h.A(.14, .78, .14, .2), ...h.A(.14, .22, .14, .2), ...h.Lw(1.2, [.26, .7], [1, .5 - open]), ...h.Lw(1.2, [.26, .3], [1, .5 + open])];
const pencil = deg => h => { const t = p => turn(p, deg, deg ? .82 : 1); return [...h.P(...t([[0, .36], [.72, .36], [.72, .64], [0, .64]])), ...h.P(...t([[.76, .36], [1, .5], [.76, .64]]))]; };
const comma = (up, x = .5, w = 1) => h => { const r = .5 * w, ry = h.round(r, true) > 0 ? r * h.W / h.H : r;
  return up ? [...h.E(x, ry, r, ry), ...h.P([x - r, ry], [x - r * .2, ry], [x + r * .9, 1], [x + r * .1, 1])] : [...h.E(x, 1 - ry, r, ry), ...h.P([x + r, 1 - ry], [x + r * .2, 1 - ry], [x - r * .9, 0], [x - r * .1, 0])]; };
const shadowSquare = (dx, dy) => h => [...closed(h, [[dx < 0 ? .12 : 0, dy < 0 ? .12 : 0], [dx < 0 ? 1 : .88, dy < 0 ? .12 : 0], [dx < 0 ? 1 : .88, dy < 0 ? 1 : .88], [dx < 0 ? .12 : 0, dy < 0 ? 1 : .88]], .6),
  ...h.P([dx < 0 ? 0 : .88, dy < 0 ? 0 : .12], [dx < 0 ? .12 : 1, dy < 0 ? 0 : .12], [dx < 0 ? .12 : 1, dy < 0 ? .88 : 1], [dx < 0 ? 0 : .88, dy < 0 ? .88 : 1]),
  ...h.P([dx < 0 ? 0 : .12, dy < 0 ? 0 : .88], [dx < 0 ? .88 : 1, dy < 0 ? 0 : .88], [dx < 0 ? .88 : 1, dy < 0 ? .12 : 1], [dx < 0 ? 0 : .12, dy < 0 ? .12 : 1])];
const snowflake = (branches, weight) => h => [...arms(h, 6, weight, 90), ...Array.from({ length: 6 }, (_, i) => { const a = 90 + i * 60;
  return branches.flatMap(r => [-1, 1].flatMap(side => { const s = polar(r, a), e = polar(.17, a + side * 60, s[0], s[1]); return h.Lw(weight * 12, s, e); })); }).flat()];
const hand = filled => h => { const cuff = [[0, .2], [.2, .2], [.2, .8], [0, .8]], palm = [[.24, .12], [.62, .12], [.62, .56], [1, .56], [1, .8], [.24, .8]];
  return filled ? [...h.P(...cuff), ...h.P(...palm)] : [...closed(h, cuff, .6), ...closed(h, palm, .6)]; };

const table = {
  0x2701: scissors(.42), 0x2702: scissors(.3), 0x2703: scissors(.42), 0x2704: h => [...scissors(.3)(h), ...h.E(.14, .78, .08, .1), ...h.E(.14, .22, .08, .1)],
  0x260e: h => [...h.P([.1, 0], [.9, 0], [.82, .5], [.18, .5]), ...h.P([0, .62], [1, .62], [1, 1], [.78, 1], [.78, .8], [.22, .8], [.22, 1], [0, 1])],
  0x2706: h => [...h.Lw(.7, ...Array.from({ length: 49 }, (_, i) => polar(.5, i * 7.5))), ...h.P([.28, .3], [.72, .3], [.66, .5], [.34, .5]), ...h.P([.24, .56], [.76, .56], [.76, .72], [.24, .72])],
  0x2707: h => [...closed(h, [[0, 0], [1, 0], [1, 1], [0, 1]], .7), ...h.Lw(.7, ...Array.from({ length: 25 }, (_, i) => polar(.14, i * 15, .3, .55))), ...h.Lw(.7, ...Array.from({ length: 25 }, (_, i) => polar(.14, i * 15, .7, .55))), ...h.L([.2, .2], [.8, .2])],
  0x2708: h => [...h.P([0, .44], [.8, .44], [1, .5], [.8, .56], [0, .56]), ...h.P([.4, .5], [.62, .5], [.36, 1], [.24, 1]), ...h.P([.4, .5], [.62, .5], [.36, 0], [.24, 0]), ...h.P([0, .5], [.14, .5], [.06, .76], [0, .76]), ...h.P([0, .5], [.14, .5], [.06, .24], [0, .24])],
  0x2709: h => [...closed(h, [[0, 0], [1, 0], [1, 1], [0, 1]], .7), ...h.Lw(.7, [0, 1], [.5, .42], [1, 1])],
  0x261b: hand(true), 0x261e: hand(false),
  0x270c: h => [...h.P([.2, 0], [.8, 0], [.8, .45], [.2, .45]), ...h.Lw(1.6, [.34, .4], [.14, 1]), ...h.Lw(1.6, [.62, .4], [.84, 1])],
  0x270d: h => [...h.P([0, .1], [.5, .1], [.62, .45], [.3, .62], [0, .5]), ...h.Lw(1.1, [.36, .34], [1, 1]), ...h.P([.3, .2], [.42, .3], [.3, .34])],
  0x270e: pencil(-30), 0x270f: pencil(0), 0x2710: pencil(30),
  0x2711: h => [...h.P([0, .3], [.55, .3], [.55, .7], [0, .7]), ...h.Lw(.7, [.55, .3], [1, .5], [.55, .7]), ...h.Lw(.5, [.6, .5], [1, .5])],
  0x2712: h => ({ path: [...h.P([0, .28], [.5, .28], [.5, .72], [0, .72]), ...h.P([.5, .2], [1, .5], [.5, .8])], cut: h.E(.66, .5, .06, .1) }),
  0x2713: h => h.L([0, .45], [.35, 0], [1, 1]), 0x2714: h => h.Lw(1.9, [.06, .45], [.36, .08], [.94, .94]),
  0x2715: h => [...h.L([0, 0], [1, 1]), ...h.L([0, 1], [1, 0])], 0x2716: h => [...h.Lw(2.2, [.08, .08], [.92, .92]), ...h.Lw(2.2, [.08, .92], [.92, .08])],
  0x2717: h => [...h.Lw(1.2, [0, 0], [.4, .5], [1, 1]), ...h.Lw(1.2, [.05, 1], [.55, .5], [.95, 0])], 0x2718: h => [...h.Lw(2, [.08, .06], [.44, .5], [.92, .94]), ...h.Lw(2, [.1, .94], [.56, .5], [.9, .06])],
  0x2719: h => closed(h, plus(.17)), 0x271a: h => h.P(...plus(.17)),
  0x271b: h => arms(h, 4, .06, 90, .5, .12), 0x271c: h => arms(h, 4, .14, 90, .5, .2),
  0x271d: h => h.P(...plus(.16, 0, 0, 1, 1, .68)), 0x271e: h => [...closed(h, plus(.14, 0, .06, .92, 1, .7), .6), ...h.P([.64, 0], [.72, 0], [.72, .5], [.64, .5])],
  0x271f: h => closed(h, plus(.16, 0, 0, 1, 1, .68)),
  0x2720: h => [0, 90, 180, 270].flatMap(a => h.P(...turn([[.5, .5], [.2, 1], [.5, .86], [.8, 1]], a))),
  0x2721: h => [...closed(h, [polar(.5, 90), polar(.5, 210), polar(.5, 330)]), ...closed(h, [polar(.5, 270), polar(.5, 30), polar(.5, 150)])],
  0x2722: h => teardrops(h, 4, .13), 0x2723: h => balloons(h, 4, .13, .03), 0x2724: h => balloons(h, 4, .17, .07),
  0x2725: h => [...arms(h, 4, .05, 90, .36), ...[0, 90, 180, 270].flatMap(a => { const c = polar(.4, a + 90);
    return [c, polar(.11, a, c[0], c[1]), polar(.11, a + 180, c[0], c[1])].flatMap(([x, y]) => h.E(x, y, .09, .09)); })],
  0x2726: star(4, .36), 0x2727: whiteStar(4, .36),
  0x2605: star(5, .4), 0x2729: whiteStar(5, .4), 0x272a: h => ({ path: h.E(.5, .5, .5, .5), cut: h.P(...starPoints(5, .4, 90, .4)) }),
  0x272b: h => ({ path: h.P(...starPoints(5, .4)), cut: h.E(.5, .5, .1, .1) }), 0x272c: h => [...closed(h, starPoints(5, .4)), ...h.E(.5, .5, .1, .1)],
  0x272d: h => [...closed(h, starPoints(5, .4), .5), ...h.P(...starPoints(5, .4, 90, .3))], 0x272e: h => [...closed(h, starPoints(5, .4), .9), ...h.P(...starPoints(5, .4, 90, .26))],
  0x272f: star(5, .4, 72), 0x2730: h => [...closed(h, starPoints(5, .4).map(([x, y]) => [x * .9, y * .9 + .1]), .6), ...h.P(...starPoints(5, .4).map(([x, y]) => [x * .9 + .1, y * .9]))],
  0x2731: h => arms(h, 6, .1, 90), 0x2732: h => arms(h, 6, .08, 90, .5, .12), 0x2733: h => arms(h, 8, .055, 90),
  0x2734: star(8, .5), 0x2735: star(8, .5, 68), 0x2736: star(6, .5), 0x2737: star(8, .72), 0x2738: star(8, .62), 0x2739: star(12, .76),
  0x273a: h => arms(h, 16, .03, 90),
  0x273b: h => teardrops(h, 8, .085), 0x273c: h => teardrops(h, 8, .085, 90, .12), 0x273d: h => teardrops(h, 8, .11),
  0x273e: h => ({ path: [...petals(h, 6, .19), ...h.E(.5, .5, .2, .2)], cut: h.E(.5, .5, .08, .08) }),
  0x273f: h => [...petals(h, 5, .2), ...h.E(.5, .5, .2, .2)],
  0x2740: h => Array.from({ length: 5 }, (_, i) => { const c = polar(.3, 90 + i * 72); return h.Lw(.6, ...Array.from({ length: 25 }, (_, j) => polar(.2, j * 15, c[0], c[1]))); }).flat(),
  0x2741: h => ({ path: [...petals(h, 8, .15), ...h.E(.5, .5, .22, .22)], cut: h.E(.5, .5, .09, .09) }),
  0x2742: h => ({ path: h.E(.5, .5, .5, .5), cut: [...h.P(...starPoints(8, .5, 90, .4))] }),
  0x2743: h => teardrops(h, 8, .11, 68),
  0x2744: snowflake([.3], .035), 0x2745: snowflake([.2, .34], .03), 0x2746: snowflake([.26], .06),
  0x2747: star(8, .16), 0x2748: star(8, .28),
  0x2749: h => balloons(h, 8, .09, .035), 0x274a: h => teardrops(h, 8, .09, 80), 0x274b: h => teardrops(h, 8, .115, 80),
  0x25cf: h => h.E(.5, .5, .5, .5),
  0x274d: h => [...h.Lw(.7, ...Array.from({ length: 49 }, (_, i) => polar(.45, i * 7.5, .45, .55))), ...h.Lw(1.3, ...Array.from({ length: 19 }, (_, i) => polar(.47, -100 + i * 7.5, .5, .5)))],
  0x25a0: h => h.P([0, 0], [1, 0], [1, 1], [0, 1]),
  0x274f: shadowSquare(1, -1), 0x2750: shadowSquare(1, 1), 0x2751: shadowSquare(1, -1), 0x2752: shadowSquare(1, 1),
  0x25b2: h => h.P([0, 0], [1, 0], [.5, 1]), 0x25bc: h => h.P([0, 1], [1, 1], [.5, 0]),
  0x25c6: h => h.P([.5, 0], [1, .5], [.5, 1], [0, .5]),
  0x2756: h => ({ path: h.P([.5, 0], [1, .5], [.5, 1], [0, .5]), cut: [...h.P([.46, 0], [.54, 0], [.54, 1], [.46, 1]), ...h.P([0, .46], [1, .46], [1, .54], [0, .54])] }),
  0x25d7: h => h.E(0, .5, 1, .5, -90, 90),
  0x2758: h => h.P([0, 0], [1, 0], [1, 1], [0, 1]), 0x2759: h => h.P([0, 0], [1, 0], [1, 1], [0, 1]), 0x275a: h => h.P([0, 0], [1, 0], [1, 1], [0, 1]),
  0x275b: comma(true), 0x275c: comma(false),
  0x275d: h => [...comma(true, .24, .48)(h), ...comma(true, .76, .48)(h)], 0x275e: h => [...comma(false, .24, .48)(h), ...comma(false, .76, .48)(h)],
  0x2768: h => h.A(1, .5, 1, .5, 90, 270), 0x2769: h => h.A(0, .5, 1, .5, -90, 90),
  0x276a: h => h.Lw(1.5, [1, 1], [.2, .75], [.2, .25], [1, 0]), 0x276b: h => h.Lw(1.5, [0, 1], [.8, .75], [.8, .25], [0, 0]),
  0x276c: h => h.L([1, 1], [0, .5], [1, 0]), 0x276d: h => h.L([0, 1], [1, .5], [0, 0]),
  0x276e: h => h.Lw(1.8, [.9, 1], [.1, .5], [.9, 0]), 0x276f: h => h.Lw(1.8, [.1, 1], [.9, .5], [.1, 0]),
  0x2770: h => h.Lw(2.4, [.85, 1], [.15, .5], [.85, 0]), 0x2771: h => h.Lw(2.4, [.15, 1], [.85, .5], [.15, 0]),
  0x2772: h => h.L([1, 1], [0, .9], [0, .1], [1, 0]), 0x2773: h => h.L([0, 1], [1, .9], [1, .1], [0, 0]),
  0x2774: h => [...h.A(1, 1, .5, .25, 180, 270), ...h.A(0, .5, .5, .25, -90, 90), ...h.A(1, 0, .5, .25, 90, 180)],
  0x2775: h => [...h.A(0, 1, .5, .25, 270, 360), ...h.A(1, .5, .5, .25, 90, 270), ...h.A(0, 0, .5, .25, 0, 90)],
  0x2761: h => [...h.E(.4, .78, .4, .22), ...h.Lw(1.3, [.72, .78], [.72, .3]), ...h.A(.42, .3, .3, .28, 180, 360), ...h.E(.12, .3, .12, .08)],
  0x2762: h => [...h.P([.1, 1], [.9, 1], [.62, .3], [.38, .3]), ...h.E(.5, .11, .3, .11)],
  0x2763: h => [...heart({ ...h, E: (x, y, rx, ry) => h.E(x, .35 + y * .65, rx, ry * .65), P: (...p) => h.P(...p.map(([x, y]) => [x, .35 + y * .65])) }), ...h.E(.5, .11, .22, .11)],
  0x2764: heart,
  0x2765: h => [...h.E(.7, .27, .3, .27), ...h.E(.7, .73, .3, .27), ...h.P([.58, .03], [.58, .97], [0, .5])],
  0x2766: h => [...heart({ ...h, E: (x, y, rx, ry) => h.E(x * .8, .25 + y * .75, rx * .8, ry * .75), P: (...p) => h.P(...p.map(([x, y]) => [x * .8, .25 + y * .75])) }), ...h.A(.7, .25, .3, .25, 180, 330)],
  0x2767: h => [...h.E(.6, .27, .26, .27), ...h.E(.6, .73, .26, .27), ...h.P([.5, .03], [.5, .97], [0, .5]), ...h.A(.86, .7, .14, .3, 180, 300)],
  0x2663: symbolRecipes.club, 0x2666: symbolRecipes.diamond, 0x2665: heart, 0x2660: symbolRecipes.spade,
  0x2794: arrow(block(.2, .5)), 0x2192: h => [...h.L([0, .5], [1, .5]), ...h.L([.72, 1], [1, .5], [.72, 0])],
  0x2194: h => [...h.L([0, .5], [1, .5]), ...h.L([.8, 1], [1, .5], [.8, 0]), ...h.L([.2, 1], [0, .5], [.2, 0])],
  0x2195: h => [...h.L([.5, 0], [.5, 1]), ...h.L([0, .8], [.5, 1], [1, .8]), ...h.L([0, .2], [.5, 0], [1, .2])],
  0x2798: arrow(block(.16, .45), -45), 0x2799: arrow(block(.16, .4)), 0x279a: arrow(block(.16, .45), 45),
  0x279b: h => [...h.L([0, .5], [.7, .5]), ...h.P([.62, 0], [1, .5], [.62, 1])],
  0x279c: h => [...h.Lw(2.2, [.1, .5], [.8, .5]), ...h.Lw(2.2, [.62, .86], [.9, .5], [.62, .14])],
  0x279d: h => [...h.L([0, .5], [.7, .5]), ...h.P([.6, .08], [1, .5], [.6, .92])], 0x279e: h => [...h.Lw(2, [0, .5], [.6, .5]), ...h.P([.52, 0], [1, .5], [.52, 1])],
  0x279f: h => [...h.L([0, .5], [.12, .5]), ...h.L([.24, .5], [.36, .5]), ...h.L([.48, .5], [.66, .5]), ...h.P([.6, .04], [1, .5], [.6, .96])],
  0x27a0: h => [...h.Lw(2, [0, .5], [.12, .5]), ...h.Lw(2, [.26, .5], [.38, .5]), ...h.P([.5, 0], [1, .5], [.5, 1]), ...h.P([.5, .3], [.5, .7], [.46, .7], [.46, .3])],
  0x27a1: arrow(block(.22, .42)),
  0x27a2: h => [...h.P([0, 1], [1, .5], [0, .5]), ...h.Lw(.6, [0, .5], [0, 0], [1, .5])], 0x27a3: h => [...h.P([0, 0], [1, .5], [0, .5]), ...h.Lw(.6, [0, .5], [0, 1], [1, .5])],
  0x27a4: h => h.P([0, 0], [1, .5], [0, 1], [.3, .5]),
  0x27a5: h => [...h.Lw(2.2, [.1, .95], [.1, .4], [.6, .4]), ...h.P([.52, 0], [1, .4], [.52, .8])], 0x27a6: h => [...h.Lw(2.2, [.1, .05], [.1, .6], [.6, .6]), ...h.P([.52, 1], [1, .6], [.52, .2])],
  0x27a7: arrow(block(.3, .5)), 0x27a8: arrow(block(.2, .4, .5, 0, .2)),
  0x27a9: whiteArrow(block(.2, .45), .12), 0x27aa: whiteArrow(block(.2, .45), -.12), 0x27ab: whiteArrow(block(.18, .4), .14), 0x27ac: whiteArrow(block(.18, .4), -.14),
  0x27ad: whiteArrow(block(.24, .5), .14), 0x27ae: whiteArrow(block(.24, .5), -.14), 0x27af: whiteArrow(block(.2, .45, .5, 0, .16), .12), 0x27b1: whiteArrow(block(.2, .45, .5, 0, .16), -.12),
  0x27b2: h => ({ path: h.E(.5, .5, .5, .5), cut: h.P(...block(.12, .36, .3).map(([x, y]) => [.16 + x * .68, y])) }),
  0x27b3: h => [...closed(h, [[.3, .38], [.72, .38], [.72, .1], [1, .5], [.72, .9], [.72, .62], [.3, .62]], .6), ...h.Lw(.6, [0, .1], [.3, .38]), ...h.Lw(.6, [0, .9], [.3, .62]), ...h.Lw(.6, [.12, .5], [.3, .5])],
  0x27b4: feathered(false, -45), 0x27b5: feathered(false), 0x27b6: feathered(false, 45),
  0x27b7: feathered(true, -45), 0x27b8: feathered(true), 0x27b9: feathered(true, 45),
  0x27ba: h => [...h.L([0, .5], [.7, .5]), ...h.P([.5, .5], [.62, 0], [1, .5], [.62, 1])], 0x27bb: h => [...h.P([0, .5], [.6, .3], [.6, .7]), ...h.P([.5, 0], [1, .5], [.5, 1])],
  0x27bc: h => [...h.P([0, .3], [.7, .46], [.7, .54], [0, .7]), ...h.P([.6, .06], [1, .5], [.6, .94])], 0x27bd: h => [...h.P([0, .16], [.6, .4], [.6, .6], [0, .84]), ...h.P([.5, 0], [1, .5], [.5, 1])],
  0x27be: h => h.Lw(.6, [0, .3], [.6, .3], [.6, 0], [1, .5], [.6, 1], [.6, .7], [0, .7]),
};
for (let n = 0; n < 10; ++n) { table[0x2460 + n] = whiteDigit(n); table[0x2776 + n] = blackDigit(n); table[0x2780 + n] = whiteDigit(n); table[0x278a + n] = blackDigit(n); }

/** Recipe for a standard Dingbats glyph name, or null when it has none. */
export function dingbatRecipe(glyphName) {
  const character = cachedAdobeGlyphLists().dingbats[glyphName];
  return character ? table[character.codePointAt(0)] ?? null : null;
}
