// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original drawings for the Symbol glyph set. Each recipe draws in a unit
// square (see symbol-canvas.mjs); `latin` names reuse PageNarrator's own
// Courier outlines refitted to the Symbol glyph's standard box.

/** Symbol glyph -> original Courier glyph with the same shape. */
export const symbolLatin = {
  exclam: 'exclam', numbersign: 'numbersign', percent: 'percent', ampersand: 'ampersand', parenleft: 'parenleft', parenright: 'parenright',
  plus: 'plus', comma: 'comma', period: 'period', slash: 'slash', zero: 'zero', one: 'one', two: 'two', three: 'three', four: 'four',
  five: 'five', six: 'six', seven: 'seven', eight: 'eight', nine: 'nine', colon: 'colon', semicolon: 'semicolon', less: 'less', equal: 'equal',
  greater: 'greater', question: 'question', bracketleft: 'bracketleft', bracketright: 'bracketright', braceleft: 'braceleft', braceright: 'braceright',
  Alpha: 'A', Beta: 'B', Chi: 'X', Epsilon: 'E', Eta: 'H', Iota: 'I', Kappa: 'K', Mu: 'M', Nu: 'N', Omicron: 'O', Rho: 'P', Tau: 'T', Zeta: 'Z',
  Upsilon: 'Y', mu: 'mu', omicron: 'o', Euro: 'Euro', florin: 'florin', degree: 'degree', plusminus: 'plusminus', multiply: 'multiply',
  divide: 'divide', Rfraktur: 'R', fraction: 'fraction',
};

const mirror = draw => h => draw({ ...h, L: (...p) => h.L(...p.map(([x, y]) => [1 - x, y])), A: (cx, cy, rx, ry, a = 0, b = 360) => h.A(1 - cx, cy, rx, ry, 180 - b, 180 - a) });
const flip = draw => h => draw({ ...h, L: (...p) => h.L(...p.map(([x, y]) => [x, 1 - y])), A: (cx, cy, rx, ry, a = 0, b = 360) => h.A(cx, 1 - cy, rx, ry, -b, -a) });
const bar = h => h.L([0, .5], [1, .5]), post = h => h.L([.5, 0], [.5, 1]);
const tilde = (h, low, high) => h.C([0, low + (high - low) * .35], [.25, high + (high - low) * .45], [.42, high], [.5, (low + high) / 2], [.58, low], [.75, low - (high - low) * .45], [1, low + (high - low) * .65]);
const head = (h, depth = .5) => Math.min(.45, depth * h.H / h.W);
const arrowRight = h => [...bar(h), ...h.L([1 - head(h), 1], [1, .5], [1 - head(h), 0])];
const arrowUp = h => [...post(h), ...h.L([0, 1 - Math.min(.45, .5 * h.W / h.H)], [.5, 1], [1, 1 - Math.min(.45, .5 * h.W / h.H)])];
const doubleRight = h => { const d = head(h, .55); return [...h.L([0, .3], [1 - d * .55, .3]), ...h.L([0, .7], [1 - d * .55, .7]), ...h.L([1 - d, 1], [1, .5], [1 - d, 0])]; };
const doubleUp = h => { const d = Math.min(.45, .55 * h.W / h.H); return [...h.L([.3, 0], [.3, 1 - d * .55]), ...h.L([.7, 0], [.7, 1 - d * .55]), ...h.L([0, 1 - d], [.5, 1], [1, 1 - d])]; };
const subset = h => [...h.A(.5, .5, .5, .5, 90, 270), ...h.L([.5, 1], [1, 1]), ...h.L([.5, 0], [1, 0])];
const subsetEqual = h => [...h.A(.5, .64, .5, .36, 90, 270), ...h.L([.5, 1], [1, 1]), ...h.L([.5, .28], [1, .28]), ...h.L([0, 0], [1, 0])];
const element = h => [...subset(h), ...h.L([0, .5], [1, .5])];
const sigma = h => h.L([1, .82], [1, 1], [0, 1], [.55, .5], [0, 0], [1, 0], [1, .18]);
const circled = letter => (h, base) => [...h.A(.5, .5, .5, .5), ...h.G(base(letter), .3, .27, .72, .73)];
const trademark = (h, base) => [...h.G(base('T'), 0, 0, .4, 1), ...h.G(base('M'), .46, 0, 1, 1)];
const heart = h => [...h.E(.27, .7, .27, .3), ...h.E(.73, .7, .27, .3), ...h.P([.03, .56], [.97, .56], [.5, 0])];

export const symbolRecipes = {
  // Greek capitals without a Latin twin
  Delta: h => h.L([0, 0], [.5, 1], [1, 0], [0, 0]),
  Gamma: h => h.L([.1, 0], [.1, 1], [1, 1], [1, .8]),
  Lambda: h => h.L([0, 0], [.5, 1], [1, 0]),
  Pi: h => [...h.L([.15, 0], [.15, 1]), ...h.L([.85, 0], [.85, 1]), ...h.L([0, 1], [1, 1])],
  Theta: h => [...h.A(.5, .5, .5, .5), ...h.L([.27, .5], [.73, .5])],
  Sigma: sigma, summation: sigma,
  Phi: h => [...h.A(.5, .5, .5, .3), ...post(h)],
  Psi: h => [...h.L([.06, 1], [.06, .7]), ...h.A(.5, .7, .44, .42, 180, 360), ...h.L([.94, .7], [.94, 1]), ...post(h)],
  Omega: h => [...h.A(.5, .56, .47, .44, -62, 242), ...h.L([.28, .17], [.3, 0], [0, 0]), ...h.L([.72, .17], [.7, 0], [1, 0])],
  Xi: h => [...h.L([0, 1], [1, 1]), ...h.L([.15, .5], [.85, .5]), ...h.L([0, 0], [1, 0])],
  Upsilon1: h => [...h.L([.5, 0], [.5, .55]), ...h.A(.25, .58, .25, .42, 0, 160), ...h.A(.75, .58, .25, .42, 20, 180)],
  // Greek lowercase
  alpha: h => [...h.A(.4, .5, .4, .5), ...h.L([.8, 1], [.82, .2], [1, 0])],
  beta: h => [...h.L([.05, 0], [.05, .78]), ...h.A(.45, .78, .4, .22, -90, 180), ...h.A(.5, .34, .45, .24, -150, 90)],
  chi: h => [...h.L([0, 1], [1, 0]), ...h.L([1, 1], [0, 0])],
  delta: h => [...h.A(.5, .3, .5, .3), ...h.L([.8, .5], [.25, .78], [.35, .96], [.85, 1])],
  epsilon: h => [...h.A(.55, .75, .45, .25, 40, 270), ...h.A(.55, .25, .45, .25, 90, 320)],
  phi: h => [...h.A(.5, .5, .5, .28), ...post(h)],
  phi1: h => [...h.A(.5, .58, .5, .42, -140, 190), ...h.L([.5, 0], [.5, .85])],
  gamma: h => [...h.L([0, 1], [.5, .25], [1, 1]), ...h.L([.5, .25], [.5, 0])],
  eta: h => [...h.L([.08, 1], [.08, .35]), ...h.A(.5, .68, .42, .32, 0, 180), ...h.L([.92, .68], [.92, 0])],
  iota: h => [...h.L([.25, 1], [.25, .25]), ...h.A(.62, .25, .37, .25, 180, 300)],
  kappa: h => [...h.L([.06, 0], [.06, 1]), ...h.L([1, 1], [.06, .45]), ...h.L([.35, .62], [1, 0])],
  lambda: h => [...h.L([.08, 1], [.3, 1], [1, 0]), ...h.L([.56, .62], [0, 0])],
  nu: h => h.L([0, 1], [.45, 0], [1, 1]),
  pi: h => [...h.L([0, 1], [1, 1]), ...h.L([.28, 1], [.24, 0]), ...h.L([.72, 1], [.76, 0])],
  theta: h => [...h.A(.5, .5, .5, .5), ...h.L([.1, .5], [.9, .5])],
  theta1: h => [...h.A(.5, .62, .3, .38), ...h.A(.48, .35, .48, .35, 180, 335), ...h.L([.8, .56], [1, .6])],
  rho: h => [...h.L([.08, 0], [.08, .6]), ...h.A(.54, .62, .46, .38)],
  sigma: h => [...h.A(.42, .45, .42, .45), ...h.L([.42, .9], [.7, 1], [1, 1])],
  sigma1: h => [...h.A(.55, .65, .5, .35, 50, 270), ...h.L([.55, .3], [.82, .24], [.85, .1], [.55, 0])],
  tau: h => [...h.L([0, 1], [1, 1]), ...h.L([.5, 1], [.5, .22]), ...h.A(.76, .22, .26, .22, 180, 290)],
  upsilon: h => [...h.L([.05, 1], [.05, .42]), ...h.A(.5, .42, .45, .42, 180, 360), ...h.L([.95, .42], [.95, 1])],
  omega: h => [...h.A(.26, .42, .26, .42, 140, 360), ...h.A(.74, .42, .26, .42, 180, 400), ...h.L([.52, .42], [.5, .72], [.48, .42])],
  omega1: h => [...h.A(.26, .36, .26, .36, 150, 360), ...h.A(.74, .36, .26, .36, 180, 390), ...h.L([.52, .36], [.5, .62], [.48, .36]), ...h.L([0, 1], [1, 1])],
  xi: h => [...h.L([.9, 1], [.35, 1]), ...h.A(.45, .82, .35, .18, 90, 270), ...h.A(.5, .44, .45, .2, 90, 270), ...h.L([.5, .24], [.82, .18], [.82, .04], [.55, 0])],
  psi: h => [...h.L([.05, .9], [.05, .62]), ...h.A(.5, .62, .45, .32, 180, 360), ...h.L([.95, .62], [.95, .9]), ...post(h)],
  zeta: h => h.L([.15, 1], [.9, 1], [.2, .56], [.15, .36], [.4, .23], [.85, .2], [.9, .06], [.6, 0]),
  // Operators and relations
  universal: h => [...h.L([0, 1], [.5, 0], [1, 1]), ...h.L([.2, .6], [.8, .6])],
  existential: h => [...h.L([0, 1], [1, 1], [1, 0], [0, 0]), ...h.L([.2, .5], [1, .5])],
  element, suchthat: mirror(element),
  notelement: h => [...element({ ...h, L: (...p) => h.L(...p.map(([x, y]) => [x, .14 + y * .72])), A: (cx, cy, rx, ry, a, b) => h.A(cx, .14 + cy * .72, rx, ry * .72, a, b) }), ...h.L([.3, 0], [.7, 1])],
  asteriskmath: h => [...post(h), ...h.L([.07, .25], [.93, .75]), ...h.L([.07, .75], [.93, .25])],
  minus: bar, radicalex: bar, arrowhorizex: bar, arrowvertex: post, braceex: post, underscore: bar, bar: post,
  similar: h => tilde(h, .25, .75),
  approxequal: h => [...tilde(h, .62, .92), ...tilde(h, .08, .38)],
  congruent: h => [...tilde(h, .72, .96), ...h.L([0, .4], [1, .4]), ...h.L([0, 0], [1, 0])],
  therefore: h => [...h.E(.5, .87, h.round(.13, true), .13), ...h.E(.13 * h.H / h.W, .13, h.round(.13, true), .13), ...h.E(1 - .13 * h.H / h.W, .13, h.round(.13, true), .13)],
  perpendicular: h => [...h.L([0, 0], [1, 0]), ...h.L([.5, 0], [.5, 1])],
  minute: h => h.P([0, 0], [.4, 0], [1, 1], [.5, 1]),
  second: h => [...h.P([0, 0], [.2, 0], [.5, 1], [.25, 1]), ...h.P([.5, 0], [.7, 0], [1, 1], [.75, 1])],
  lessequal: h => [...h.L([1, 1], [0, .64], [1, .28]), ...h.L([0, 0], [1, 0])],
  greaterequal: mirror(h => [...h.L([1, 1], [0, .64], [1, .28]), ...h.L([0, 0], [1, 0])]),
  notequal: h => [...h.L([0, .72], [1, .72]), ...h.L([0, .28], [1, .28]), ...h.L([.28, 0], [.72, 1])],
  equivalence: h => [...h.L([0, 1], [1, 1]), ...bar(h), ...h.L([0, 0], [1, 0])],
  infinity: h => [...h.A(.27, .5, .27, .5), ...h.A(.73, .5, .27, .5)],
  proportional: h => [...h.A(.3, .5, .3, .5), ...h.L([.55, .3], [.8, 0], [1, 0]), ...h.L([.55, .7], [.8, 1], [1, 1])],
  partialdiff: h => [...h.A(.45, .3, .45, .3), ...h.L([.88, .35], [.86, .75], [.56, 1], [.2, .9])],
  bullet: h => h.E(.5, .5, .5, .5), dotmath: h => h.E(.5, .5, .5, .5),
  ellipsis: h => [.5 * h.H / h.W, .5, 1 - .5 * h.H / h.W].flatMap(x => h.E(x, .5, h.round(.5, true), .5)),
  aleph: h => [...h.L([0, 1], [1, 0]), ...h.L([.32, .68], [.1, .35], [0, 0]), ...h.L([.68, .32], [.9, .65], [1, 1])],
  Ifraktur: h => [...h.L([.08, .8], [.4, 1], [.92, .86]), ...h.L([.6, .95], [.6, .2]), ...h.A(.3, .2, .3, .2, 180, 360)],
  weierstrass: h => [...h.A(.62, .45, .38, .3), ...h.L([.3, .78], [.2, .3], [.3, 0]), ...h.A(.2, .8, .2, .2, 0, 200)],
  circlemultiply: h => [...h.A(.5, .5, .5, .5), ...h.L([.16, .16], [.84, .84]), ...h.L([.16, .84], [.84, .16])],
  circleplus: h => [...h.A(.5, .5, .5, .5), ...bar(h), ...post(h)],
  emptyset: h => [...h.A(.5, .5, .42, .42), ...h.L([.05, 0], [.95, 1])],
  intersection: h => [...h.L([0, 0], [0, .5]), ...h.A(.5, .5, .5, .5, 0, 180), ...h.L([1, .5], [1, 0])],
  union: flip(h => [...h.L([0, 0], [0, .5]), ...h.A(.5, .5, .5, .5, 0, 180), ...h.L([1, .5], [1, 0])]),
  propersubset: subset, propersuperset: mirror(subset), reflexsubset: subsetEqual, reflexsuperset: mirror(subsetEqual),
  notsubset: h => [...subset({ ...h, L: (...p) => h.L(...p.map(([x, y]) => [x, .14 + y * .72])), A: (cx, cy, rx, ry, a, b) => h.A(cx, .14 + cy * .72, rx, ry * .72, a, b) }), ...h.L([.3, 0], [.7, 1])],
  angle: h => h.L([1, 0], [0, 0], [.85, 1]),
  gradient: h => h.L([0, 1], [1, 1], [.5, 0], [0, 1]),
  product: h => [...h.L([.2, 0], [.2, 1]), ...h.L([.8, 0], [.8, 1]), ...h.L([0, 1], [1, 1]), ...h.L([.04, 0], [.36, 0]), ...h.L([.64, 0], [.96, 0])],
  radical: h => h.L([0, .45], [.16, .5], [.4, 0], [.96, 1], [1, 1]),
  logicalnot: h => h.L([0, 1], [1, 1], [1, 0]),
  logicaland: h => h.L([0, 0], [.5, 1], [1, 0]),
  logicalor: h => h.L([0, 1], [.5, 0], [1, 1]),
  lozenge: h => h.L([.5, 0], [1, .5], [.5, 1], [0, .5], [.5, 0]),
  angleleft: h => h.L([1, 1], [0, .5], [1, 0]), angleright: h => h.L([0, 1], [1, .5], [0, 0]),
  // Suits and marks
  club: h => [...h.E(.5, .74, .24, .26), ...h.E(.24, .42, .24, .26), ...h.E(.76, .42, .24, .26), ...h.P([.4, .3], [.6, .3], [.6, .62], [.4, .62]), ...h.P([.5, .5], [.64, 0], [.36, 0])],
  diamond: h => h.P([.5, 0], [1, .5], [.5, 1], [0, .5]),
  heart,
  spade: h => [...h.E(.27, .4, .27, .27), ...h.E(.73, .4, .27, .27), ...h.P([.5, 1], [.98, .48], [.02, .48]), ...h.P([.5, .45], [.65, 0], [.35, 0])],
  apple: h => [...h.E(.5, .42, .5, .42), ...h.P([.5, .84], [.72, 1], [.62, .82]), ...h.P([.46, .8], [.54, .8], [.54, .92], [.46, .92])],
  registerserif: circled('R'), registersans: circled('R'), copyrightserif: circled('C'), copyrightsans: circled('C'),
  trademarkserif: trademark, trademarksans: trademark,
  // Arrows
  arrowright: arrowRight, arrowleft: mirror(arrowRight), arrowboth: h => [...arrowRight(h), ...h.L([head(h), 1], [0, .5], [head(h), 0])],
  arrowup: arrowUp, arrowdown: flip(arrowUp),
  arrowdblright: doubleRight, arrowdblleft: mirror(doubleRight),
  arrowdblboth: h => { const d = head(h, .55); return [...h.L([d * .55, .3], [1 - d * .55, .3]), ...h.L([d * .55, .7], [1 - d * .55, .7]), ...h.L([1 - d, 1], [1, .5], [1 - d, 0]), ...h.L([d, 1], [0, .5], [d, 0])]; },
  arrowdblup: doubleUp, arrowdbldown: flip(doubleUp),
  carriagereturn: h => [...h.L([1, 1], [1, .3], [0, .3]), ...h.L([.28, .6], [0, .3], [.28, 0])],
  // Extensible bracket, brace and integral pieces
  parenlefttp: h => h.A(1, 0, 1, 1, 90, 180), parenleftex: post, parenleftbt: h => h.A(1, 1, 1, 1, 180, 270),
  parenrighttp: h => h.A(0, 0, 1, 1, 0, 90), parenrightex: post, parenrightbt: h => h.A(0, 1, 1, 1, 270, 360),
  bracketlefttp: h => h.L([0, 0], [0, 1], [1, 1]), bracketleftex: post, bracketleftbt: h => h.L([0, 1], [0, 0], [1, 0]),
  bracketrighttp: h => h.L([1, 0], [1, 1], [0, 1]), bracketrightex: post, bracketrightbt: h => h.L([1, 1], [1, 0], [0, 0]),
  bracelefttp: h => h.A(1, 0, .5, 1, 90, 180), braceleftmid: h => [...h.A(0, 1, .5, .5, 270, 360), ...h.A(0, 0, .5, .5, 0, 90)], braceleftbt: h => h.A(1, 1, .5, 1, 180, 270),
  bracerighttp: h => h.A(0, 0, .5, 1, 0, 90), bracerightmid: h => [...h.A(1, 1, .5, .5, 180, 270), ...h.A(1, 0, .5, .5, 90, 180)], bracerightbt: h => h.A(0, 1, .5, 1, 270, 360),
  integral: h => [...h.A(.75, .86, .25, .14, 0, 180), ...h.L([.5, .86], [.5, .14]), ...h.A(.25, .14, .25, .14, 180, 360)],
  integraltp: h => [...h.A(.75, .8, .25, .2, 0, 180), ...h.L([.5, .8], [.5, 0])], integralex: post,
  integralbt: h => [...h.L([.5, 1], [.5, .2]), ...h.A(.25, .2, .25, .2, 180, 360)],
};
