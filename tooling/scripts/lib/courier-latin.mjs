// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original monospaced slab-serif construction, on a 1000-unit em.
import { stroke, rectangle, ellipse, ring, transform, pathBounds } from './courier-geometry.mjs';
export const lowercaseBody = path => path.map(command => command.map((value, i) =>
  i && i % 2 === 0 ? value <= 460 ? value * 500 / 460 : 500 + (value - 460) * 180 / 220 : value));

export function drawCourierLatin({ bold = false } = {}) {
  const width = bold ? 80 : 56, glyphs = new Map();
  const pen = (...commands) => stroke(commands, width);
  const line = (...points) => pen(...points.map((point, i) => [i ? 'L' : 'M', ...point]));
  const serif = (x, y, half = 65) => rectangle(x - half, y, half * 2, width);
  const stem = (x, bottom, top, topSerif = true, bottomSerif = true) => [
    ...rectangle(x - width / 2, bottom, width, top - bottom),
    ...(bottomSerif ? serif(x, bottom) : []), ...(topSerif ? serif(x, top - width) : []),
  ];
  const dot = (x, y, radius = bold ? 45 : 34) => ellipse(x, y, radius, radius);
  const oval = (x, y, rx, ry) => ring(x, y, rx, ry, width);
  const set = (name, ...paths) => glyphs.set(name, paths.flat());
  const diagonalFeet = (...points) => points.flatMap(([x, y]) => serif(x, y === 612 ? 650 - width : y === 412 ? 450 - width : y, 52));

  set('A', line([80, 0], [300, 650], [520, 0]), line([160, 235], [440, 235]), diagonalFeet([80, 0], [520, 0]));
  set('B', stem(120, 0, 650), pen(['M', 120, 631], ['C', 590, 700, 580, 325, 120, 325],
    ['M', 120, 325], ['C', 640, 365, 590, -55, 120, 19]));
  set('C', pen(['M', 495, 555], ['C', 390, 740, 90, 690, 90, 325], ['C', 90, -45, 410, -70, 505, 90]),
    line([500, 515], [500, 635]));
  set('D', stem(120, 0, 650), pen(['M', 120, 631], ['C', 675, 715, 675, -65, 120, 19]));
  set('E', stem(120, 0, 650), line([120, 631], [520, 631]), line([120, 325], [440, 325]),
    line([120, 19], [520, 19]), line([520, 631], [520, 550]), line([520, 19], [520, 110]));
  set('F', stem(120, 0, 650), line([120, 631], [520, 631]), line([120, 335], [440, 335]), line([520, 631], [520, 550]));
  set('G', pen(['M', 495, 555], ['C', 390, 740, 90, 690, 90, 325], ['C', 90, -45, 410, -70, 500, 75]),
    line([500, 0], [500, 280], [330, 280]), line([500, 515], [500, 635]));
  set('H', stem(110, 0, 650), stem(490, 0, 650), line([110, 325], [490, 325]));
  set('I', stem(300, 0, 650, false, false), serif(300, 0, 175), serif(300, 650 - width, 175));
  set('J', line([300, 631], [540, 631]), pen(['M', 460, 631], ['L', 460, 155],
    ['C', 460, -60, 100, -65, 95, 160]), serif(95, 120, 35));
  set('K', stem(120, 0, 650), line([500, 631], [120, 270]), line([295, 435], [515, 19]), diagonalFeet([500, 612], [515, 0]));
  set('L', stem(120, 0, 650), line([120, 19], [525, 19], [525, 130]));
  set('M', stem(90, 0, 650), stem(510, 0, 650), line([90, 631], [300, 240], [510, 631]));
  set('N', stem(110, 0, 650), stem(490, 0, 650), line([110, 631], [490, 19]));
  set('O', oval(300, 325, 210, 325));
  set('P', stem(120, 0, 650), pen(['M', 120, 631], ['C', 665, 705, 640, 260, 120, 325]));
  set('Q', oval(300, 325, 210, 325), pen(['M', 335, 145], ['C', 440, 100, 445, -130, 560, -90]));
  set('R', stem(120, 0, 650), pen(['M', 120, 631], ['C', 665, 705, 640, 260, 120, 325]),
    line([300, 325], [515, 19]), serif(515, 0, 50));
  set('S', pen(['M', 490, 570], ['C', 410, 710, 100, 720, 100, 490],
    ['C', 100, 325, 490, 340, 490, 150], ['C', 490, -55, 140, -50, 85, 80]),
    line([490, 520], [490, 640]), line([90, 0], [90, 120]));
  set('T', stem(300, 0, 650, false), line([70, 631], [530, 631]), line([70, 631], [70, 535]), line([530, 631], [530, 535]));
  set('U', pen(['M', 110, 650], ['L', 110, 175], ['C', 110, -65, 490, -65, 490, 175], ['L', 490, 650]),
    serif(110, 650 - width), serif(490, 650 - width));
  set('V', line([80, 631], [300, width * .9], [520, 631]), diagonalFeet([80, 612], [520, 612]));
  set('W', line([55, 631], [210, width * .9], [345, 631]), line([255, 631], [390, width * .9], [545, 631]),
    diagonalFeet([55, 612], [255, 612], [345, 612], [545, 612]));
  set('X', line([100, 631], [500, 19]), line([500, 631], [100, 19]), diagonalFeet([100, 612], [500, 612], [100, 0], [500, 0]));
  set('Y', line([85, 631], [300, 300], [515, 631]), stem(300, 0, 300, false), diagonalFeet([85, 612], [515, 612]));
  set('Z', line([90, 631], [510, 631], [90, 19], [510, 19]), line([90, 631], [90, 535]), line([510, 19], [510, 110]));

  set('a', pen(['M', 135, 380], ['C', 210, 515, 460, 510, 460, 330], ['L', 460, 0]),
    pen(['M', 455, 255], ['C', 250, 335, 115, 275, 115, 130], ['C', 115, -55, 345, -45, 455, 75]), serif(470, 0, 55));
  set('b', stem(120, 0, 680), oval(300, 230, 180, 230));
  set('c', pen(['M', 480, 390], ['C', 370, 545, 105, 485, 105, 230], ['C', 105, -45, 400, -65, 490, 80]),
    line([480, 350], [480, 450]));
  set('d', oval(300, 230, 180, 230), stem(480, 0, 680));
  set('e', pen(['M', 105, 240], ['L', 495, 240], ['C', 500, 555, 105, 545, 105, 230],
    ['C', 100, -45, 400, -65, 490, 80]));
  set('f', pen(['M', 260, 0], ['L', 260, 515], ['C', 260, 710, 450, 730, 485, 625]),
    line([100, 450], [470, 450]), serif(260, 0, 110));
  set('g', oval(300, 310, 175, 155), oval(300, -100, 185, 105),
    pen(['M', 165, 200], ['C', 75, 80, 155, 35, 300, 10]), line([430, 440], [530, 480]));
  set('h', stem(130, 0, 680), pen(['M', 130, 315], ['C', 220, 525, 470, 510, 470, 280], ['L', 470, 0]), serif(470, 0));
  set('dotlessi', stem(300, 0, 450, false, false), serif(300, 0, 120), line([180, 450 - width / 2], [300, 450 - width / 2]));
  set('i', glyphs.get('dotlessi'), dot(300, 620));
  set('j', pen(['M', 230, 431], ['L', 360, 431], ['L', 360, -70], ['C', 360, -260, 125, -265, 100, -135]));
  set('k', stem(130, 0, 680), line([480, 431], [130, 160]), line([290, 285], [500, 19]), diagonalFeet([480, 412], [500, 0]));
  set('l', pen(['M', 175, 656], ['L', 300, 656], ['L', 300, 110],
    ['C', 300, 5, 365, -15, 455, 30]));
  set('m', stem(90, 0, 450), pen(['M', 90, 310], ['C', 160, 520, 300, 510, 300, 280], ['L', 300, 0]),
    pen(['M', 300, 315], ['C', 365, 520, 510, 505, 510, 280], ['L', 510, 0]), serif(300, 0, 48), serif(510, 0, 48));
  set('n', stem(130, 0, 450), pen(['M', 130, 315], ['C', 220, 525, 470, 510, 470, 280], ['L', 470, 0]), serif(470, 0));
  set('o', oval(300, 230, 185, 230));
  set('p', stem(120, -220, 450), oval(300, 230, 180, 230));
  set('q', oval(300, 230, 180, 230), stem(480, -220, 450));
  set('r', stem(160, 0, 450), pen(['M', 160, 300], ['C', 220, 500, 420, 520, 490, 390]), dot(480, 400, width / 1.5), serif(160, 0, 110));
  set('s', pen(['M', 475, 385], ['C', 385, 510, 120, 510, 120, 355], ['C', 120, 235, 480, 245, 480, 115],
    ['C', 480, -35, 195, -45, 100, 60]), line([475, 345], [475, 445]), line([100, 0], [100, 100]));
  set('t', pen(['M', 300, 620], ['L', 300, 110], ['C', 300, -50, 470, -35, 500, 55]),
    stroke([['M', 110, 450], ['L', 480, 450]], width * 1.3));
  set('u', pen(['M', 130, 450], ['L', 130, 135], ['C', 130, -55, 380, -50, 470, 155]), stem(470, 0, 450), serif(130, 450 - width));
  set('v', line([95, 431], [300, width * .9], [505, 431]), diagonalFeet([95, 412], [505, 412]));
  set('w', line([60, 431], [175, width * .9], [300, 431], [425, width * .9], [540, 431]), diagonalFeet([60, 412], [540, 412]));
  set('x', line([110, 431], [490, 19]), line([490, 431], [110, 19]), diagonalFeet([110, 412], [490, 412], [110, 0], [490, 0]));
  set('y', line([95, 431], [300, 40]), pen(['M', 505, 431], ['L', 235, -160], ['C', 175, -270, 100, -255, 85, -165]),
    diagonalFeet([95, 412], [505, 412]));
  set('z', line([100, 431], [500, 431], [100, 19], [500, 19]), line([100, 431], [100, 350]), line([500, 19], [500, 100]));

  set('zero', oval(300, 325, 175, 325));
  set('one', line([160, 500], [300, 650], [300, 0]), serif(300, 0, 155));
  set('two', pen(['M', 105, 500], ['C', 100, 745, 515, 710, 495, 485], ['C', 485, 330, 215, 185, 100, 19]),
    line([100, 19], [510, 19], [510, 100]));
  set('three', pen(['M', 105, 565], ['C', 270, 760, 530, 660, 485, 480], ['C', 455, 360, 345, 335, 260, 335],
    ['C', 560, 360, 610, 0, 315, 0], ['C', 210, 0, 120, 30, 85, 105]));
  set('four', stroke([['M', 360, 650], ['L', 75, 260], ['L', 550, 260]], width * 1.1),
    line([430, 0], [430, 650]), serif(430, 0, 80));
  set('five', pen(['M', 510, 631], ['L', 135, 631], ['L', 120, 350], ['C', 455, 555, 655, 185, 465, 45],
    ['C', 350, -45, 175, -15, 90, 80]));
  set('six', pen(['M', 485, 595], ['C', 300, 785, 90, 600, 105, 260]), oval(300, 195, 190, 195));
  set('seven', line([90, 535], [90, 631], [520, 631], [255, 0]), serif(255, 0, 85));
  set('eight', oval(300, 485, 170, 165), oval(300, 160, 195, 165));
  set('nine', oval(300, 455, 190, 195), pen(['M', 490, 400], ['C', 505, 50, 295, -105, 110, 65]));

  set('space');
  const punctuationDot = (x, y) => rectangle(x - (bold ? 52 : 45), y, bold ? 104 : 90, bold ? 104 : 90);
  set('period', punctuationDot(300, 0));
  set('comma', punctuationDot(310, 15), pen(['M', 335, 50], ['C', 340, -30, 295, -90, 240, -110]));
  set('colon', punctuationDot(300, 60), punctuationDot(300, 350));
  set('semicolon', punctuationDot(300, 350), glyphs.get('comma'));
  set('exclam', line([300, 650], [300, 190]), punctuationDot(300, 0));
  set('question', pen(['M', 105, 510], ['C', 110, 740, 535, 710, 490, 485], ['C', 470, 365, 300, 330, 300, 190]), punctuationDot(300, 0));
  const quoteWidth = bold ? 78 : 60;
  set('quotedbl', rectangle(225 - quoteWidth / 2, 430, quoteWidth, 320), rectangle(375 - quoteWidth / 2, 430, quoteWidth, 320));
  set('quotesingle', rectangle(300 - quoteWidth / 2, 430, quoteWidth, 320));
  set('parenleft', pen(['M', 420, 735], ['C', 115, 510, 115, 110, 420, -140]));
  set('parenright', pen(['M', 180, 735], ['C', 485, 510, 485, 110, 180, -140]));
  set('bracketleft', line([420, 715], [210, 715], [210, -120], [420, -120]));
  set('bracketright', line([180, 715], [390, 715], [390, -120], [180, -120]));
  const brace = [['M', 475, 715], ['C', 315, 715, 285, 680, 285, 565], ['L', 285, 435],
    ['C', 285, 345, 230, 315, 115, 300], ['C', 230, 285, 285, 255, 285, 165],
    ['L', 285, 30], ['C', 285, -85, 315, -120, 475, -120]];
  set('braceleft', pen(...brace));
  set('braceright', pen(...transform(brace, { sx: -1, dx: 600 })));
  set('slash', line([95, -65], [505, 715])); set('backslash', line([95, 715], [505, -65]));
  set('bar', rectangle(300 - width / 2, -150, width, 900));
  set('hyphen', line([170, 250], [430, 250])); set('underscore', line([55, -120], [545, -120]));
  set('plus', line([95, 300], [505, 300]), line([300, 95], [300, 505]));
  set('equal', line([95, 210], [505, 210]), line([95, 390], [505, 390]));
  set('less', line([485, 560], [115, 300], [485, 40])); set('greater', line([115, 560], [485, 300], [115, 40]));
  set('asciicircum', line([120, 405], [300, 650], [480, 405]));
  set('asciitilde', pen(['M', 75, 290], ['C', 195, 515, 405, 85, 525, 310]));
  set('grave', line([210, 700], [350, 550]));
  set('asterisk', line([300, 650], [300, 250]), line([105, 550], [495, 350]), line([105, 350], [495, 550]));
  set('numbersign', line([235, 700], [145, -50]), line([445, 700], [355, -50]),
    line([70, 200], [530, 200]), line([90, 450], [550, 450]));
  set('dollar', glyphs.get('S'), line([300, -110], [300, 760]));
  set('percent', oval(175, 510, 85, 140), oval(425, 140, 85, 140), line([95, -10], [505, 660]));
  set('ampersand', pen(['M', 520, 0], ['C', 230, 310, 100, 420, 170, 570], ['C', 265, 755, 520, 635, 400, 465],
    ['C', 325, 355, 90, 315, 95, 145], ['C', 105, -110, 480, -10, 500, 290]), serif(500, 275, 65));
  set('at', oval(305, 310, 115, 180), pen(['M', 420, 490], ['L', 420, 155],
    ['C', 420, 95, 530, 100, 540, 265], ['C', 590, 730, 55, 815, 55, 325],
    ['C', 55, -60, 380, -80, 490, 65]));
  for (const name of ['v', 'w']) glyphs.set(name, transform(glyphs.get(name), { sx: .9, dx: 30 }));
  // Give the lowercase body generous height while retaining the ascender line.
  for (const name of [...'abcdefghijklmnopqrstuvwxyz', 'dotlessi']) glyphs.set(name, lowercaseBody(glyphs.get(name)));
  const fitVertical = (name, bottom, top) => {
    const path = glyphs.get(name), bounds = pathBounds(path), sy = (top - bottom) / (bounds[3] - bounds[1]);
    glyphs.set(name, transform(path, { sy, dy: bottom - bounds[1] * sy }));
  };
  // Align the drawn ink, including expanded joins, to the original master lines.
  // Round bowls retain a small optical overshoot; pointed joins gain no descender.
  for (const name of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const rounded = 'CGOQSU'.includes(name);
    fitVertical(name, name === 'Q' ? -120 : rounded || name === 'J' ? -10 : 0, rounded ? 660 : 650);
  }
  for (const name of ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']) {
    const rounded = ['zero', 'three', 'five', 'six', 'eight', 'nine'].includes(name);
    fitVertical(name, rounded ? -10 : 0, rounded ? 660 : 650);
  }
  for (const name of 'acemnorsuvwxz') {
    const rounded = 'aceosu'.includes(name);
    fitVertical(name, rounded ? -10 : 0, rounded ? 510 : 500);
  }
  for (const name of ['g', 'p', 'q', 'y', 'j']) fitVertical(name, -220, name === 'g' ? 510 : 500);
  for (const name of 'bdfhkl') fitVertical(name, 'bd'.includes(name) ? -10 : 0, 680);
  set('t', pen(['M', 280, 620], ['L', 280, 120], ['C', 280, 15, 360, -10, 470, 50]),
    line([110, 500 - width / 2], [470, 500 - width / 2]));
  fitVertical('t', 0, 620); fitVertical('dotlessi', 0, 500);
  const iDot = rectangle(300 - (bold ? 52 : 40), 580, bold ? 104 : 80, bold ? 104 : 85);
  set('i', glyphs.get('dotlessi'), iDot); set('j', glyphs.get('j'), transform(iDot, { dx: 60 }));
  return { glyphs, width, pen, line, stem, serif, dot, oval, set, transform };
}
