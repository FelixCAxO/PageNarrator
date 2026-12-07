// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original drawings for the fallback family beyond the Latin strokes: Greek,
// Cyrillic, extra Latin letters, symbols, box drawing and block elements.
// A recipe takes the build context and returns { advance, draw(clean) }.
import { transform } from './courier-geometry.mjs';
import { symbolRecipes as sym, symbolLatin } from './original-symbol-glyphs.mjs';

/** Drawn in a unit square placed at [bearing, y0] - [advance - bearing, y1]. */
const boxed = (advance, y0, y1, recipe, bearing = 70) => ctx => ({ advance, draw: () => recipe(ctx.box(bearing, y0, advance - bearing, y1)) });
const cap = (advance, recipe) => boxed(advance, 0, 650, recipe), low = (advance, recipe) => boxed(advance, 0, 450, recipe, 60);
const asc = (advance, recipe) => boxed(advance, 0, 680, recipe, 60), desc = (advance, recipe) => boxed(advance, -220, 450, recipe, 60), tall = (advance, recipe) => boxed(advance, -220, 680, recipe, 60);
/** A Latin outline reused as is, at its standard advance. */
const twin = name => ctx => { const advance = ctx.width(name) ?? 600, key = ctx.part(name, advance); return { advance, draw: clean => clean.get(key) }; };
/** A Latin outline plus strokes drawn over its advance box (unit square spans the advance and y0..y1). */
const plus = (name, y0, y1, extra) => ctx => { const advance = ctx.width(name) ?? 600, key = ctx.part(name, advance); return { advance, draw: clean => [...clean.get(key), ...extra(ctx.box(0, y0, advance, y1))] }; };
/** Latin outlines set side by side, each scaled plainly. */
const row = (items, gap = 20) => ctx => {
  const parts = items.map(([name, scale = 1, dy = 0]) => ({ key: ctx.part(name, ctx.width(name) ?? 600), advance: ctx.width(name) ?? 600, scale, dy }));
  const advance = Math.round(parts.reduce((sum, p) => sum + p.advance * p.scale, 0) + gap * (parts.length - 1));
  return { advance, draw: clean => { let x = 0; return parts.flatMap(p => { const path = transform(clean.get(p.key), { sx: p.scale, sy: p.scale, dx: x, dy: p.dy }); x += p.advance * p.scale + gap; return path; }); } };
};
const eighth = numerator => ctx => { const keys = [numerator, 'fraction', 'eight'].map(name => ctx.part(name, 600));
  return { advance: 750, draw: clean => [...transform(clean.get(keys[0]), { sx: .42, sy: .48, dx: 75, dy: 340 }), ...transform(clean.get(keys[1]), { dx: 75 }), ...transform(clean.get(keys[2]), { sx: .42, sy: .48, dx: 425 })] }; };

// Shared letter shapes (unit square)
const bowl = (h, x, top = .56) => [...h.A(x, top / 2, 1 - x - .02, top / 2, -90, 90), ...h.L([.05, top], [x, top]), ...h.L([.05, 0], [x, 0])];
const cyr = {
  be: h => [...h.L([.95, 1], [.05, 1], [.05, 0]), ...bowl(h, .5)],
  ve: h => [...h.L([.05, 0], [.05, 1]), ...h.A(.45, .78, .4, .22, -90, 90), ...h.L([.05, 1], [.45, 1]), ...h.A(.5, .28, .46, .28, -90, 90), ...h.L([.05, .56], [.5, .56]), ...h.L([.05, 0], [.5, 0])],
  ge: h => h.L([.05, 0], [.05, 1], [.95, 1], [.95, .82]),
  geUp: h => h.L([.05, 0], [.05, .86], [.9, .86], [.9, 1]),
  de: h => [...h.L([.18, .14], [.3, 1], [.84, 1], [.84, .14]), ...h.L([0, 0], [0, .14], [1, .14], [1, 0])],
  zhe: h => [...h.L([.5, 0], [.5, 1]), ...h.L([0, 1], [.5, .5], [0, 0]), ...h.L([1, 1], [.5, .5], [1, 0])],
  ze: h => [...h.A(.45, .75, .45, .25, -90, 150), ...h.A(.45, .27, .5, .27, -150, 90)],
  i: h => h.L([.05, 1], [.05, 0], [.95, 1], [.95, 0]),
  ka: h => [...h.L([.05, 0], [.05, 1]), ...h.L([1, 1], [.05, .5], [1, 0])],
  el: h => h.L([0, 0], [.14, .05], [.3, 1], [.95, 1], [.95, 0]),
  em: h => h.L([.05, 0], [.05, 1], [.5, .25], [.95, 1], [.95, 0]),
  en: h => [...h.L([.05, 0], [.05, 1]), ...h.L([.95, 0], [.95, 1]), ...h.L([.05, .5], [.95, .5])],
  pe: h => h.L([.05, 0], [.05, 1], [.95, 1], [.95, 0]),
  te: h => [...h.L([0, 1], [1, 1]), ...h.L([.5, 1], [.5, 0])],
  u: h => [...h.L([0, 1], [.5, .3]), ...h.L([1, 1], [.32, 0], [.1, 0])],
  ef: h => [...h.A(.5, .5, .5, .3), ...h.L([.5, 0], [.5, 1])],
  tse: h => [...h.L([.05, 1], [.05, .16], [.85, .16], [.85, 1]), ...h.L([.85, .16], [1, .16], [1, 0])],
  che: h => [...h.L([.05, 1], [.05, .5], [.95, .5]), ...h.L([.95, 1], [.95, 0])],
  sha: h => [...h.L([.05, 1], [.05, 0], [.95, 0], [.95, 1]), ...h.L([.5, 0], [.5, 1])],
  shcha: h => [...h.L([.04, 1], [.04, .16], [.86, .16], [.86, 1]), ...h.L([.45, .16], [.45, 1]), ...h.L([.86, .16], [1, .16], [1, 0])],
  hard: h => [...h.L([0, 1], [.3, 1], [.3, 0]), ...h.A(.6, .28, .38, .28, -90, 90), ...h.L([.3, .56], [.6, .56]), ...h.L([.3, 0], [.6, 0])],
  yeru: h => [...h.L([.04, 1], [.04, 0]), ...h.A(.3, .28, .3, .28, -90, 90), ...h.L([.04, .56], [.3, .56]), ...h.L([.04, 0], [.3, 0]), ...h.L([.96, 1], [.96, 0])],
  soft: h => [...h.L([.05, 1], [.05, 0]), ...bowl(h, .5)],
  e: h => [...h.A(.45, .5, .5, .5, -135, 135), ...h.L([.3, .5], [.95, .5])],
  yu: h => [...h.L([.04, 1], [.04, 0]), ...h.L([.04, .5], [.34, .5]), ...h.A(.67, .5, .33, .5)],
  ya: h => [...h.L([.95, 1], [.95, 0]), ...h.A(.5, .72, .45, .28, 90, 270), ...h.L([.5, 1], [.95, 1]), ...h.L([.5, .44], [.95, .44]), ...h.L([.5, .44], [.05, 0])],
  dje: h => [...h.L([0, 1], [.7, 1]), ...h.L([.3, 1], [.3, 0]), ...h.A(.62, .36, .32, .2, 0, 180), ...h.L([.94, .36], [.94, .1], [.74, 0])],
  tshe: h => [...h.L([0, 1], [.7, 1]), ...h.L([.3, 1], [.3, 0]), ...h.A(.62, .36, .32, .2, 0, 180), ...h.L([.94, .36], [.94, 0])],
  ye: h => [...h.A(.55, .5, .5, .5, 45, 315), ...h.L([.1, .5], [.62, .5])],
  lje: h => [...h.L([0, 0], [.1, .05], [.2, 1], [.55, 1], [.55, 0]), ...h.A(.75, .28, .25, .28, -90, 90), ...h.L([.55, .56], [.75, .56]), ...h.L([.55, 0], [.75, 0])],
  nje: h => [...h.L([.04, 1], [.04, 0]), ...h.L([.04, .56], [.55, .56]), ...h.L([.55, 1], [.55, 0]), ...h.A(.75, .28, .25, .28, -90, 90), ...h.L([.55, .56], [.75, .56]), ...h.L([.55, 0], [.75, 0])],
  dzhe: h => [...h.L([.05, 1], [.05, .16], [.95, .16], [.95, 1]), ...h.L([.5, .16], [.5, 0])],
  fita: h => [...h.A(.5, .5, .5, .5), ...h.C([.06, .45], [.3, .7], [.4, .62], [.5, .5], [.6, .38], [.7, .3], [.94, .55])],
};

export const sansRecipes = {
  // Adobe's private-use comma accent (glyph name commaaccent): the comma, lowered under the baseline.
  0xf6c3: ctx => { const comma = twin('comma')(ctx); return { advance: comma.advance, draw: clean => transform(comma.draw(clean), { dy: -110 }) }; },
  // Latin additions
  0xad: twin('hyphen'), 0x2010: twin('hyphen'), 0x2011: twin('hyphen'), 0x2015: twin('emdash'), 0x2c9: twin('macron'), 0x110: twin('Eth'),
  0x111: plus('d', 0, 680, h => h.Lw(.8, [.5, .86], [1, .86])), 0x126: plus('H', 0, 650, h => h.Lw(.8, [.02, .8], [.98, .8])), 0x127: plus('h', 0, 680, h => h.Lw(.8, [0, .86], [.55, .86])),
  0x138: low(500, cyr.ka), 0x13f: plus('L', 0, 650, h => h.E(.7, .5, h.round(.07, true), .07)), 0x140: plus('l', 0, 680, h => h.E(.9, .5, h.round(.07, true), .07)),
  0x149: row([['quoteright', 1], ['n', 1]], -40),
  0x14a: plus('N', -220, 650, h => h.L([.83, .25], [.83, .1], [.7, .02], [.55, 0])), 0x14b: plus('n', -220, 450, h => h.L([.8, .33], [.8, .1], [.66, .02], [.5, 0])),
  0x166: plus('T', 0, 650, h => h.Lw(.8, [.2, .5], [.8, .5])), 0x167: plus('t', 0, 600, h => h.Lw(.8, [.05, .45], [.9, .45])),
  0x17f: asc(280, h => [...h.L([.3, 0], [.3, .8]), ...h.A(.65, .8, .35, .2, 40, 180)]),
  0x201b: twin('quoteleft'), 0x203c: row([['exclam', 1], ['exclam', 1]], -40), 0xf001: twin('fi'), 0xf002: twin('fl'), 0x2215: twin('fraction'),
  0x2017: boxed(500, -210, -60, h => [...h.Lw(.7, [0, 1], [1, 1]), ...h.Lw(.7, [0, 0], [1, 0])], 0), 0x203e: boxed(500, 690, 740, h => h.L([0, .5], [1, .5]), 0),
  0x2032: boxed(190, 450, 700, sym.minute, 40), 0x2033: boxed(350, 450, 700, sym.second, 40),
  0x207f: ctx => { const key = ctx.part('n', ctx.width('n')); return { advance: Math.round(ctx.width('n') * .62 + 20), draw: clean => transform(clean.get(key), { sx: .62, sy: .62, dx: 10, dy: 300 }) }; },
  0x20a3: plus('F', 0, 650, h => h.Lw(.8, [0, .22], [.6, .22])), 0x20a7: row([['P', .62], ['t', .62], ['s', .62]], 0),
  0x2105: row([['c', .5, 330], ['fraction', 1], ['o', .5, 0]], -30), 0x2116: row([['N', 1], ['o', .55, 250]], 10),
  0x2113: asc(420, h => h.L([.1, .28], [.62, .62], [.66, .94], [.45, 1], [.3, .9], [.3, .14], [.55, 0], [.95, .16])),
  0x212e: low(600, h => [...h.A(.5, .5, .5, .5, 25, 335), ...h.L([.03, .5], [.97, .5])]),
  0x215b: eighth('one'), 0x215c: eighth('three'), 0x215d: eighth('five'), 0x215e: eighth('seven'),
  // Greek
  0x37e: twin('semicolon'), 0x384: twin('acute'), 0x387: twin('periodcentered'),
  0x393: cap(560, sym.Gamma), 0x394: cap(668, sym.Delta), 0x398: cap(778, sym.Theta), 0x39b: cap(668, sym.Lambda), 0x39e: cap(650, sym.Xi), 0x3a0: cap(722, sym.Pi),
  0x3a3: cap(620, sym.Sigma), 0x3a6: cap(760, sym.Phi), 0x3a8: cap(780, sym.Psi), 0x3a9: cap(750, sym.Omega), 0x2126: cap(750, sym.Omega), 0x2206: cap(668, sym.Delta),
  0x3b1: low(580, sym.alpha), 0x3b2: tall(560, sym.beta), 0x3b3: desc(500, sym.gamma), 0x3b4: asc(550, sym.delta), 0x3b5: low(450, sym.epsilon), 0x3b6: tall(430, sym.zeta),
  0x3b7: desc(550, sym.eta), 0x3b8: asc(540, sym.theta), 0x3b9: low(240, sym.iota), 0x3ba: low(500, sym.kappa), 0x3bb: asc(500, sym.lambda), 0x3bc: twin('mu'), 0x3bd: low(500, sym.nu),
  0x3be: tall(440, sym.xi), 0x3c0: low(560, sym.pi), 0x3c1: desc(560, sym.rho), 0x3c2: boxed(480, -150, 450, sym.sigma1, 60), 0x3c3: low(580, sym.sigma), 0x3c4: low(420, sym.tau),
  0x3c5: low(540, sym.upsilon), 0x3c6: tall(620, sym.phi), 0x3c7: desc(500, sym.chi), 0x3c8: tall(680, sym.psi), 0x3c9: low(740, sym.omega),
  // Cyrillic without a Latin twin
  0x402: cap(760, cyr.dje), 0x404: cap(680, cyr.ye), 0x409: cap(980, cyr.lje), 0x40a: cap(980, cyr.nje), 0x40b: cap(760, cyr.tshe), 0x40f: boxed(700, -120, 650, cyr.dzhe),
  0x411: cap(660, cyr.be), 0x413: cap(560, cyr.ge), 0x414: boxed(700, -120, 650, cyr.de), 0x416: cap(900, cyr.zhe), 0x417: cap(620, cyr.ze), 0x418: cap(720, cyr.i),
  0x41b: cap(680, cyr.el), 0x41f: cap(720, cyr.pe), 0x423: cap(640, cyr.u), 0x424: cap(780, cyr.ef), 0x426: boxed(740, -120, 650, cyr.tse), 0x427: cap(660, cyr.che),
  0x428: cap(900, cyr.sha), 0x429: boxed(940, -120, 650, cyr.shcha), 0x42a: cap(780, cyr.hard), 0x42b: cap(880, cyr.yeru), 0x42c: cap(640, cyr.soft), 0x42d: cap(680, cyr.e),
  0x42e: cap(980, cyr.yu), 0x42f: cap(700, cyr.ya), 0x490: boxed(540, 0, 760, cyr.geUp), 0x472: cap(778, cyr.fita),
  0x452: asc(560, cyr.dje), 0x454: low(520, cyr.ye), 0x459: low(820, cyr.lje), 0x45a: low(820, cyr.nje), 0x45b: asc(560, cyr.tshe), 0x45f: boxed(560, -100, 450, cyr.dzhe, 60),
  0x431: asc(560, h => [...h.A(.5, .34, .5, .34), ...h.L([.06, .4], [.12, .8], [.4, .95], [.95, 1])]),
  0x432: low(540, cyr.ve), 0x433: low(430, cyr.ge), 0x434: boxed(580, -100, 450, cyr.de, 60), 0x436: low(720, cyr.zhe), 0x437: low(480, cyr.ze), 0x438: low(560, cyr.i),
  0x43a: low(500, cyr.ka), 0x43b: low(550, cyr.el), 0x43c: low(680, cyr.em), 0x43d: low(560, cyr.en), 0x43f: low(560, cyr.pe), 0x442: low(460, cyr.te),
  0x444: tall(760, cyr.ef), 0x446: boxed(590, -100, 450, cyr.tse, 60), 0x447: low(530, cyr.che), 0x448: low(760, cyr.sha), 0x449: boxed(790, -100, 450, cyr.shcha, 60),
  0x44a: low(620, cyr.hard), 0x44b: low(720, cyr.yeru), 0x44c: low(520, cyr.soft), 0x44d: low(520, cyr.e), 0x44e: low(780, cyr.yu), 0x44f: low(540, cyr.ya),
  0x491: boxed(430, 0, 540, cyr.geUp, 60), 0x473: low(560, cyr.fita),
  // Mathematical and technical symbols
  0x2195: boxed(500, 0, 650, h => [...sym.arrowup(h), ...h.L([0, Math.min(.45, .5 * h.W / h.H)], [.5, 0], [1, Math.min(.45, .5 * h.W / h.H)])], 110),
  0x21a8: boxed(500, -90, 650, h => [...h.L([.5, .1], [.5, 1]), ...h.L([0, .82], [.5, 1], [1, .82]), ...h.L([0, .28], [.5, .1], [1, .28]), ...h.L([0, 0], [1, 0])], 110),
  0x2202: asc(500, sym.partialdiff), 0x220f: boxed(823, -100, 720, sym.product), 0x2211: boxed(713, -100, 720, sym.Sigma), 0x2219: boxed(278, 190, 310, sym.dotmath, 80),
  0x221a: boxed(549, -40, 760, sym.radical, 20), 0x221e: boxed(713, 110, 400, sym.infinity, 40), 0x221f: boxed(600, 0, 470, h => h.L([0, 1], [0, 0], [1, 0])),
  0x2229: boxed(720, 0, 540, sym.intersection), 0x222b: boxed(330, -210, 780, sym.integral, 30), 0x2248: boxed(584, 110, 400, sym.approxequal, 50), 0x2260: boxed(584, 30, 480, sym.notequal, 50),
  0x2261: boxed(584, 60, 450, sym.equivalence, 50), 0x2264: boxed(584, 0, 520, sym.lessequal, 50), 0x2265: boxed(584, 0, 520, sym.greaterequal, 50),
  0x2302: boxed(600, 0, 560, h => h.L([0, 0], [0, .55], [.5, 1], [1, .55], [1, 0], [0, 0])), 0x2310: boxed(584, 120, 330, h => h.L([1, 1], [0, 1], [0, 0]), 50),
  0x2320: boxed(600, -212, 905, sym.integraltp, 200), 0x2321: boxed(600, -212, 905, sym.integralbt, 200),
  // Geometric shapes and pictographs
  0x25a0: boxed(600, 0, 460, h => h.P([0, 0], [1, 0], [1, 1], [0, 1])), 0x25a1: boxed(600, 0, 460, h => h.Lw(.7, [0, 0], [1, 0], [1, 1], [0, 1], [0, 0])),
  0x25aa: boxed(360, 100, 320, h => h.P([0, 0], [1, 0], [1, 1], [0, 1])), 0x25ab: boxed(360, 100, 320, h => h.Lw(.6, [0, 0], [1, 0], [1, 1], [0, 1], [0, 0])),
  0x25ac: boxed(1000, 0, 190, h => h.P([0, 0], [1, 0], [1, 1], [0, 1])),
  0x25b2: boxed(990, 0, 780, h => h.P([0, 0], [1, 0], [.5, 1])), 0x25bc: boxed(990, 0, 780, h => h.P([0, 1], [1, 1], [.5, 0])),
  0x25ba: boxed(990, 0, 780, h => h.P([0, 0], [1, .5], [0, 1])), 0x25c4: boxed(990, 0, 780, h => h.P([1, 0], [0, .5], [1, 1])),
  0x25ca: boxed(494, 0, 650, sym.lozenge, 30), 0x25cb: boxed(600, 0, 460, h => h.A(.5, .5, .5, .5)), 0x25cf: boxed(600, 0, 460, h => h.E(.5, .5, .5, .5)),
  0x25d8: boxed(600, 0, 460, h => ({ path: h.P([0, 0], [1, 0], [1, 1], [0, 1]), cut: h.E(.5, .5, .22, .22) })),
  0x25d9: boxed(600, 0, 460, h => ({ path: h.P([0, 0], [1, 0], [1, 1], [0, 1]), cut: h.E(.5, .5, .36, .36) }), 70),
  0x25e6: boxed(354, 150, 370, h => h.Lw(.7, ...Array.from({ length: 25 }, (_, i) => [.5 + .5 * Math.cos(i * Math.PI / 12), .5 + .5 * Math.sin(i * Math.PI / 12)])), 60),
  0x263a: boxed(1020, -80, 720, h => [...h.A(.5, .5, .5, .5), ...h.E(.34, .64, .05, .06), ...h.E(.66, .64, .05, .06), ...h.A(.5, .5, .26, .26, 200, 340)], 110),
  0x263b: boxed(1020, -80, 720, h => ({ path: h.E(.5, .5, .5, .5), cut: [...h.E(.34, .64, .06, .07), ...h.E(.66, .64, .06, .07), ...h.P([.24, .4], [.76, .4], [.62, .24], [.38, .24])] }), 110),
  0x263c: boxed(916, -80, 720, h => [...h.A(.5, .5, .22, .22), ...Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return h.L([.5 + .3 * Math.cos(a), .5 + .3 * Math.sin(a)], [.5 + .5 * Math.cos(a), .5 + .5 * Math.sin(a)]); }).flat()], 60),
  0x2640: boxed(750, -150, 720, h => [...h.A(.5, .68, .5, .32), ...h.L([.5, .36], [.5, 0]), ...h.L([.2, .16], [.8, .16])], 110),
  0x2642: boxed(750, -60, 720, h => [...h.A(.4, .36, .4, .36), ...h.L([.68, .62], [1, 1]), ...h.L([.66, 1], [1, 1], [1, .7])], 70),
  0x2660: boxed(531, 0, 650, sym.spade, 30), 0x2663: boxed(656, 0, 650, sym.club, 30), 0x2665: boxed(593, 0, 650, sym.heart, 30), 0x2666: boxed(510, 0, 650, sym.diamond, 40),
  0x266a: boxed(500, 0, 700, h => [...h.E(.26, .14, .26, .14), ...h.L([.5, .14], [.5, 1], [1, .7])], 40),
  0x266b: boxed(750, 0, 700, h => [...h.E(.16, .12, .16, .12), ...h.E(.84, .2, .16, .12), ...h.L([.3, .12], [.3, .9]), ...h.L([.98, .2], [.98, 1]), ...h.Lw(2, [.3, .86], [.98, .96])], 60),
  0x266c: boxed(750, 0, 700, h => [...h.E(.16, .12, .16, .12), ...h.E(.84, .2, .16, .12), ...h.L([.3, .12], [.3, .9]), ...h.L([.98, .2], [.98, 1]), ...h.Lw(2, [.3, .86], [.98, .96]), ...h.Lw(2, [.3, .62], [.98, .72])], 60),
};

// Box drawing: arms left, right, up, down; 1 = single line, 2 = double line. The cell spans the full line height so rows join.
const arms = { 0x2500: [1, 1, 0, 0], 0x2502: [0, 0, 1, 1], 0x250c: [0, 1, 0, 1], 0x2510: [1, 0, 0, 1], 0x2514: [0, 1, 1, 0], 0x2518: [1, 0, 1, 0], 0x251c: [0, 1, 1, 1], 0x2524: [1, 0, 1, 1],
  0x252c: [1, 1, 0, 1], 0x2534: [1, 1, 1, 0], 0x253c: [1, 1, 1, 1], 0x2550: [2, 2, 0, 0], 0x2551: [0, 0, 2, 2], 0x2552: [0, 2, 0, 1], 0x2553: [0, 1, 0, 2], 0x2554: [0, 2, 0, 2],
  0x2555: [2, 0, 0, 1], 0x2556: [1, 0, 0, 2], 0x2557: [2, 0, 0, 2], 0x2558: [0, 2, 1, 0], 0x2559: [0, 1, 2, 0], 0x255a: [0, 2, 2, 0], 0x255b: [2, 0, 1, 0], 0x255c: [1, 0, 2, 0],
  0x255d: [2, 0, 2, 0], 0x255e: [0, 2, 1, 1], 0x255f: [0, 1, 2, 2], 0x2560: [0, 2, 2, 2], 0x2561: [2, 0, 1, 1], 0x2562: [1, 0, 2, 2], 0x2563: [2, 0, 2, 2], 0x2564: [2, 2, 0, 1],
  0x2565: [1, 1, 0, 2], 0x2566: [2, 2, 0, 2], 0x2567: [2, 2, 1, 0], 0x2568: [1, 1, 2, 0], 0x2569: [2, 2, 2, 0], 0x256a: [2, 2, 1, 1], 0x256b: [1, 1, 2, 2], 0x256c: [2, 2, 2, 2] };
const cell = recipe => boxed(600, -212, 905, recipe, 0);
for (const [code, [left, right, up, down]] of Object.entries(arms)) sansRecipes[code] = cell(h => {
  const dx = .1, dy = dx * h.W / h.H, lines = [], line = (a, b) => lines.push(...h.Lw(.7, a, b));
  // Each arm runs from its edge to the far side of the crossing lines so corners close.
  const reachX = Math.max(up, down) === 2 ? dx : 0, reachY = Math.max(left, right) === 2 ? dy : 0;
  for (const y of left === 2 ? [.5 - dy, .5 + dy] : left ? [.5] : []) line([0, y], [.5 + reachX, y]);
  for (const y of right === 2 ? [.5 - dy, .5 + dy] : right ? [.5] : []) line([.5 - reachX, y], [1, y]);
  for (const x of up === 2 ? [.5 - dx, .5 + dx] : up ? [.5] : []) line([x, .5 - reachY], [x, 1]);
  for (const x of down === 2 ? [.5 - dx, .5 + dx] : down ? [.5] : []) line([x, 0], [x, .5 + reachY]);
  return lines;
});
const rect = (x0, y0, x1, y1) => cell(h => h.P([x0, y0], [x1, y0], [x1, y1], [x0, y1]));
Object.assign(sansRecipes, { 0x2580: rect(0, .5, 1, 1), 0x2584: rect(0, 0, 1, .5), 0x2588: rect(0, 0, 1, 1), 0x258c: rect(0, 0, .5, 1), 0x2590: rect(.5, 0, 1, 1) });
// Shades: a grid of squares covering a quarter, half and three quarters of the cell.
const shade = keep => cell(h => { const out = [], nx = 8, ny = 14;
  for (let x = 0; x < nx; ++x) for (let y = 0; y < ny; ++y) if (keep(x, y)) out.push(...h.P([x / nx, y / ny], [(x + 1) / nx, y / ny], [(x + 1) / nx, (y + 1) / ny], [x / nx, (y + 1) / ny]));
  return out; });
Object.assign(sansRecipes, { 0x2591: shade((x, y) => x % 2 === 0 && y % 2 === 0), 0x2592: shade((x, y) => (x + y) % 2 === 0), 0x2593: shade((x, y) => !(x % 2 === 0 && y % 2 === 0)) });

// Greek and Cyrillic letters that share a Latin shape.
for (const [code, name] of Object.entries({ 0x391: 'Alpha', 0x392: 'Beta', 0x395: 'Epsilon', 0x396: 'Zeta', 0x397: 'Eta', 0x399: 'Iota', 0x39a: 'Kappa', 0x39c: 'Mu', 0x39d: 'Nu', 0x39f: 'Omicron',
  0x3a1: 'Rho', 0x3a4: 'Tau', 0x3a5: 'Upsilon', 0x3a7: 'Chi', 0x3bf: 'omicron' })) sansRecipes[code] = twin(symbolLatin[name]);
for (const [code, name] of Object.entries({ 0x405: 'S', 0x406: 'I', 0x408: 'J', 0x410: 'A', 0x412: 'B', 0x415: 'E', 0x41a: 'K', 0x41c: 'M', 0x41d: 'H', 0x41e: 'O', 0x420: 'P', 0x421: 'C', 0x422: 'T', 0x425: 'X',
  0x430: 'a', 0x435: 'e', 0x43e: 'o', 0x440: 'p', 0x441: 'c', 0x443: 'y', 0x445: 'x', 0x455: 's', 0x456: 'i', 0x458: 'j' })) sansRecipes[code] = twin(name);
