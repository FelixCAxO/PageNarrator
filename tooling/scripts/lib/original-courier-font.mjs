// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original vector Courier-compatible design. The generator has no file, font,
// reference-data or model input; glyph names are compatibility identifiers.
import { drawCourierLatin, lowercaseBody } from './courier-latin.mjs';
import { stroke, ellipse, ring, rectangle, transform, pathBounds, compactStroke } from './courier-geometry.mjs';
import { writeCourierCff } from './courier-cff.mjs';
import { mergeCourierOutlines } from './courier-outline.mjs';

export function courierGlyphs({ bold = false, italic = false } = {}) {
  const design = drawCourierLatin({ bold });
  const { glyphs, width, line, pen, dot, oval, set } = design;
  const markPen = (...path) => stroke(path, width * .85);
  const accents = {
    acute: markPen(['M', -65, 0], ['L', 65, 110]),
    grave: markPen(['M', -65, 110], ['L', 65, 0]),
    circumflex: markPen(['M', -100, 0], ['L', 0, 100], ['L', 100, 0]),
    caron: markPen(['M', -100, 100], ['L', 0, 0], ['L', 100, 100]),
    dieresis: [...dot(-75, 50, width * .7), ...dot(75, 50, width * .7)],
    ring: ring(0, 55, 55, 55, width * .75),
    tilde: markPen(['M', -110, 20], ['C', -45, 140, 45, -40, 110, 80]),
    breve: markPen(['M', -100, 85], ['C', -75, -50, 75, -50, 100, 85]),
    macron: markPen(['M', -110, 50], ['L', 110, 50]),
    dotaccent: dot(0, 50, width * .75),
    hungarumlaut: [...markPen(['M', -115, 0], ['L', -15, 110]), ...markPen(['M', 35, 0], ['L', 135, 110])],
    cedilla: markPen(['M', 15, -5], ['C', -35, -60, -10, -95, 45, -90], ['C', 120, -80, 105, -190, -15, -155]),
    ogonek: markPen(['M', 60, 0], ['C', -40, -65, -90, -165, 25, -155], ['C', 65, -150, 85, -130, 100, -110]),
  };
  for (const [name, path] of Object.entries(accents)) if (name !== 'grave') set(name, transform(path, {
    dx: 300, dy: ['cedilla', 'ogonek'].includes(name) ? 0 : 575,
  }));
  const composed = {
    A: ['acute', 'circumflex', 'dieresis', 'grave', 'ring', 'tilde'],
    C: ['cedilla'], E: ['acute', 'circumflex', 'dieresis', 'grave'], G: ['caron'],
    I: ['acute', 'circumflex', 'dieresis', 'grave'], N: ['tilde'],
    O: ['acute', 'circumflex', 'dieresis', 'grave', 'tilde'],
    S: ['caron', 'cedilla'], U: ['acute', 'circumflex', 'dieresis', 'grave'],
    Y: ['acute', 'dieresis'], Z: ['caron'],
  };
  for (const [capital, marks] of Object.entries(composed)) for (const base of [capital, capital.toLowerCase()]) {
    for (const mark of marks) {
      const body = glyphs.get(base === 'i' ? 'dotlessi' : base);
      const dy = mark === 'cedilla' ? 0 : pathBounds(body)[3] + 65 - pathBounds(accents[mark])[1];
      set(base + mark, body, transform(accents[mark], { dx: 300, dy }));
    }
  }
  set('Idot', glyphs.get('I'), transform(accents.dotaccent, { dx: 300, dy: pathBounds(glyphs.get('I'))[3] + 65 - pathBounds(accents.dotaccent)[1] }));
  const pair = (name, a, b, first = .62, second = .62) => set(name,
    compactStroke(glyphs.get(a), first, width, -15), compactStroke(glyphs.get(b), second, width, 260));
  pair('AE', 'A', 'E'); pair('ae', 'a', 'e'); pair('OE', 'O', 'E'); pair('oe', 'o', 'e');
  pair('IJ', 'I', 'J', .55, .65); pair('ij', 'i', 'j', .55, .65);
  pair('fi', 'f', 'i', .68, .62); pair('fl', 'f', 'l', .68, .62);
  set('Eth', glyphs.get('D'), line([20, 335], [300, 335]));
  set('eth', glyphs.get('o'), pen(['M', 460, 230], ['C', 510, 510, 310, 695, 180, 700]),
    line([200, 505], [475, 650]));
  set('Thorn', design.stem(120, 0, 650), pen(['M', 120, 485], ['C', 650, 570, 650, 125, 120, 185]));
  set('thorn', lowercaseBody([...design.stem(120, -220, 680), ...oval(300, 230, 180, 230)]));
  set('Lslash', glyphs.get('L'), line([30, 210], [440, 440]));
  set('lslash', glyphs.get('l'), line([100, 185], [475, 455]));
  set('Oslash', glyphs.get('O'), line([85, -15], [515, 665]));
  set('oslash', glyphs.get('o'), line([100, -10], [500, 470]));
  set('germandbls', pen(['M', 120, 0], ['L', 120, 505], ['C', 120, 760, 510, 730, 460, 505],
    ['C', 440, 395, 335, 365, 280, 335], ['C', 610, 355, 590, -45, 295, 5]), design.serif(120, 0));
  set('mu', glyphs.get('u'), line([130, 200], [130, -220]));

  set('Euro', glyphs.get('C'), line([35, 245], [410, 245]), line([35, 410], [430, 410]));
  set('cent', glyphs.get('c'), line([300, -120], [300, 620]));
  set('sterling', pen(['M', 175, 45], ['C', 310, 170, 235, 345, 215, 465],
    ['C', 175, 735, 475, 745, 505, 560]), line([95, 335], [455, 335]),
    pen(['M', 80, 45], ['C', 170, -25, 435, 15, 540, 45]));
  set('lira', glyphs.get('sterling'), line([100, 435], [460, 435]));
  set('yen', glyphs.get('Y'), line([110, 190], [490, 190]), line([110, 330], [490, 330]));
  set('florin', pen(['M', 80, -140], ['C', 225, -290, 285, 5, 310, 340],
    ['C', 335, 720, 475, 735, 535, 620]), line([105, 370], [485, 370]));
  set('prescription', transform(glyphs.get('R'), { sx: .88, dx: -15 }),
    transform(glyphs.get('x'), { sx: .45, sy: .5, dx: 325, dy: -65 }));
  for (const [name, digit] of [['onesuperior', 'one'], ['twosuperior', 'two'], ['threesuperior', 'three']])
    set(name, transform(glyphs.get(digit), { sx: .62, sy: .62, dx: 114, dy: 300 }));
  for (const [name, character] of [['ordfeminine', 'a'], ['ordmasculine', 'o']])
    set(name, transform(glyphs.get(character), { sx: .65, sy: .65, dx: 105, dy: 335 }), line([155, 290], [445, 290]));
  set('fraction', stroke([['M', 145, -10], ['L', 455, 660]], width * .65));
  for (const [name, numerator, denominator] of [['onehalf', 'one', 'two'], ['onequarter', 'one', 'four'], ['threequarters', 'three', 'four']])
    set(name, transform(glyphs.get(numerator), { sx: .42, sy: .48, dx: 0, dy: 340 }), glyphs.get('fraction'),
      transform(glyphs.get(denominator), { sx: .42, sy: .48, dx: 350, dy: 0 }));

  set('arrowright', line([65, 300], [535, 300]), line([400, 430], [535, 300], [400, 170]));
  set('arrowleft', line([65, 300], [535, 300]), line([200, 430], [65, 300], [200, 170]));
  set('arrowboth', glyphs.get('arrowright'), line([200, 430], [65, 300], [200, 170]));
  set('arrowup', line([300, 65], [300, 635]), line([170, 500], [300, 635], [430, 500]));
  set('arrowdown', line([300, 65], [300, 635]), line([170, 200], [300, 65], [430, 200]));
  set('brokenbar', rectangle(300 - width / 2, -150, width, 405), rectangle(300 - width / 2, 375, width, 375));
  set('bullet', ellipse(300, 260, bold ? 65 : 55, bold ? 65 : 55));
  set('periodcentered', dot(300, 300));
  set('divide', line([95, 300], [505, 300]), dot(300, 115), dot(300, 485));
  set('multiply', line([135, 125], [465, 475]), line([135, 475], [465, 125]));
  set('logicalnot', line([85, 350], [515, 350], [515, 160]));
  set('minus', line([95, 300], [505, 300]));
  set('plusminus', transform(glyphs.get('plus'), { sy: .8, dy: 170 }), line([95, 80], [505, 80]));
  set('endash', line([100, 250], [500, 250])); set('emdash', line([10, 250], [590, 250]));
  set('ellipsis', dot(125, 28), dot(300, 28), dot(475, 28));
  set('perthousand', transform(glyphs.get('percent'), { sx: .85 }), oval(470, 100, 65, 100));
  set('copyright', ring(300, 325, 250, 285, width * .7), transform(glyphs.get('C'), { sx: .58, sy: .58, dx: 125, dy: 135 }));
  set('registered', ring(300, 325, 250, 285, width * .7), transform(glyphs.get('R'), { sx: .58, sy: .58, dx: 125, dy: 135 }));
  set('currency', oval(300, 325, 165, 165), line([100, 525], [180, 445]), line([420, 445], [500, 525]),
    line([100, 125], [180, 205]), line([420, 205], [500, 125]));
  set('dagger', line([300, -100], [300, 700]), line([105, 450], [495, 450]));
  set('daggerdbl', glyphs.get('dagger'), line([105, 150], [495, 150]));
  set('degree', ring(300, 550, 85, 85, width * .8));
  set('paragraph', [['M', 425, 650], ['L', 230, 650], ['C', -10, 650, -10, 300, 230, 300], ['L', 425, 300], ['Z']],
    design.stem(425, -110, 650, false, false), design.stem(520, -110, 650, false, false));
  set('section', pen(['M', 460, 600], ['C', 390, 775, 125, 710, 145, 535],
    ['C', 165, 370, 455, 385, 455, 220], ['C', 455, 60, 180, 55, 125, 175]),
    pen(['M', 455, 495], ['C', 360, 610, 110, 470, 145, 310],
      ['C', 180, 160, 460, 185, 440, 10], ['C', 415, -165, 155, -130, 105, -30]));
  set('trademark', transform(glyphs.get('T'), { sx: .45, sy: .45, dx: 0, dy: 375 }),
    transform(glyphs.get('M'), { sx: .45, sy: .45, dx: 315, dy: 375 }));
  set('exclamdown', transform(glyphs.get('exclam'), { sx: -1, sy: -1, dx: 600, dy: 650 }));
  set('questiondown', transform(glyphs.get('question'), { sx: -1, sy: -1, dx: 600, dy: 650 }));
  set('guilsinglleft', line([395, 450], [205, 250], [395, 50]));
  set('guilsinglright', line([205, 450], [395, 250], [205, 50]));
  set('guillemotleft', transform(glyphs.get('guilsinglleft'), { dx: -115 }), transform(glyphs.get('guilsinglleft'), { dx: 115 }));
  set('guillemotright', transform(glyphs.get('guilsinglright'), { dx: -115 }), transform(glyphs.get('guilsinglright'), { dx: 115 }));
  set('quoteleft', dot(300, 550), pen(['M', 290, 550], ['C', 270, 620, 315, 685, 360, 700]));
  set('quoteright', dot(300, 650), pen(['M', 310, 650], ['C', 330, 580, 285, 515, 240, 500]));
  set('quotesinglbase', transform(glyphs.get('quoteright'), { dy: -610 }));
  set('quotedblleft', transform(glyphs.get('quoteleft'), { dx: -90 }), transform(glyphs.get('quoteleft'), { dx: 90 }));
  set('quotedblright', transform(glyphs.get('quoteright'), { dx: -90 }), transform(glyphs.get('quoteright'), { dx: 90 }));
  set('quotedblbase', transform(glyphs.get('quotedblright'), { dy: -610 }));

  const all = [{ name: '.notdef', advance: 600, path: [] },
    ...[...glyphs].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([name, path]) => ({
      name, advance: 600, path: transform(path, { sy: .86, dx: italic ? -25 : 0, slant: italic ? .24 * .86 : 0 }),
    }))];
  if (all.length !== 244) throw new Error('Original Courier must provide its complete 244-glyph compatibility roster: ' + all.length);
  return all;
}

export function buildOriginalCourier(options = {}) {
  const name = 'PageNarratorCourier' + (options.bold ? 'Bold' : '') + (options.italic ? 'Oblique' : '');
  return writeCourierCff(name, mergeCourierOutlines(courierGlyphs(options)));
}
