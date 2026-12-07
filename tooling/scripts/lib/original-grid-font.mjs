// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Development candidate: original geometric glyph designs, not traced outlines,
// imported font metrics, font measurements or a repackaged provider font.
const drawings = {
  A:'0e 11 11 1f 11 11 11', B:'1e 11 11 1e 11 11 1e', C:'0f 10 10 10 10 10 0f',
  D:'1e 11 11 11 11 11 1e', E:'1f 10 10 1e 10 10 1f', F:'1f 10 10 1e 10 10 10',
  G:'0e 11 10 17 11 11 0e', H:'11 11 11 1f 11 11 11', I:'0e 04 04 04 04 04 0e',
  J:'07 02 02 02 12 12 0c', K:'11 12 14 18 14 12 11', L:'10 10 10 10 10 10 1f',
  M:'11 1b 15 15 11 11 11', N:'11 19 19 15 13 13 11', O:'0e 11 11 11 11 11 0e',
  P:'1e 11 11 1e 10 10 10', Q:'0e 11 11 11 15 12 0d', R:'1e 11 11 1e 14 12 11',
  S:'0f 10 10 0e 01 01 1e', T:'1f 04 04 04 04 04 04', U:'11 11 11 11 11 11 0e',
  V:'11 11 11 11 11 0a 04', W:'11 11 11 15 15 1b 11', X:'11 11 0a 04 0a 11 11',
  Y:'11 11 0a 04 04 04 04', Z:'1f 01 02 04 08 10 1f',
  a:'00 00 0e 01 0f 11 0f', b:'10 10 16 19 11 11 1e', c:'00 00 0f 10 10 10 0f',
  d:'01 01 0d 13 11 11 0f', e:'00 00 0e 11 1f 10 0e', f:'06 09 08 1c 08 08 08',
  g:'00 0e 11 11 0f 01 0e', h:'10 10 16 19 11 11 11', i:'04 00 0c 04 04 04 0e',
  j:'02 00 06 02 02 12 0c', k:'10 10 11 12 1c 12 11', l:'0c 04 04 04 04 04 0e',
  m:'00 00 1a 15 15 15 15', n:'00 00 16 19 11 11 11', o:'00 00 0e 11 11 11 0e',
  p:'00 1e 11 11 1e 10 10', q:'00 0f 11 11 0f 01 01', r:'00 00 16 19 10 10 10',
  s:'00 00 0f 10 0e 01 1e', t:'08 08 1e 08 08 09 06', u:'00 00 11 11 11 13 0d',
  v:'00 00 11 11 11 0a 04', w:'00 00 11 11 15 15 0a', x:'00 00 11 0a 04 0a 11',
  y:'00 11 11 11 0f 01 0e', z:'00 00 1f 02 04 08 1f',
  0:'0e 11 13 15 19 11 0e', 1:'04 0c 14 04 04 04 1f', 2:'0e 11 01 02 04 08 1f',
  3:'1e 01 01 0e 01 01 1e', 4:'02 06 0a 12 1f 02 02', 5:'1f 10 10 1e 01 01 1e',
  6:'0e 10 10 1e 11 11 0e', 7:'1f 01 02 04 08 08 08', 8:'0e 11 11 0e 11 11 0e',
  9:'0e 11 11 0f 01 01 0e',
  ' ':'00 00 00 00 00 00 00', '!':'04 04 04 04 04 00 04', '"':'0a 0a 0a 00 00 00 00',
  '#':'0a 0a 1f 0a 1f 0a 0a', '$':'04 0f 14 0e 05 1e 04', '%':'19 19 02 04 08 13 13',
  '&':'0c 12 14 08 15 12 0d', "'":'04 04 08 00 00 00 00', '(':'02 04 08 08 08 04 02',
  ')':'08 04 02 02 02 04 08', '*':'00 15 0e 1f 0e 15 00', '+':'00 04 04 1f 04 04 00',
  ',':'00 00 00 00 00 04 08', '-':'00 00 00 1f 00 00 00', '.':'00 00 00 00 00 00 04',
  '/':'01 02 02 04 08 08 10', ':':'00 00 04 00 04 00 00', ';':'00 00 04 00 04 04 08',
  '<':'02 04 08 10 08 04 02', '=':'00 00 1f 00 1f 00 00', '>':'08 04 02 01 02 04 08',
  '?':'0e 11 01 02 04 00 04', '@':'0e 11 17 15 17 10 0e', '[':'0e 08 08 08 08 08 0e',
  '\\':'10 08 08 04 02 02 01', ']':'0e 02 02 02 02 02 0e', '^':'04 0a 11 00 00 00 00',
  '_':'00 00 00 00 00 00 1f', '\u0060':'08 04 02 00 00 00 00', '{':'02 04 04 08 04 04 02',
  '|':'04 04 04 04 04 04 04', '}':'08 04 04 02 04 04 08', '~':'00 00 09 16 00 00 00',
};
const punctuation = ('space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash').split(' ');
const otherNames = { ':':'colon', ';':'semicolon', '<':'less', '=':'equal', '>':'greater', '?':'question', '@':'at',
  '[':'bracketleft', '\\':'backslash', ']':'bracketright', '^':'asciicircum', '_':'underscore', '\u0060':'grave', '{':'braceleft', '|':'bar', '}':'braceright', '~':'asciitilde' };
const digitNames = 'zero one two three four five six seven eight nine'.split(' ');
export const gridAlphabet = Object.freeze(Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index)));
export function gridGlyph(character) {
  if (!Object.hasOwn(drawings, character)) throw new Error('Unsupported original grid glyph: ' + character);
  return drawings[character].split(' ').map(row => parseInt(row, 16));
}
export function gridGlyphName(character) {
  const code = character.charCodeAt(0);
  return code <= 47 ? punctuation[code - 32] : code >= 48 && code <= 57 ? digitNames[code - 48] : otherNames[character] || character;
}

export function renderGridLine(text, { scale = 2 } = {}) {
  if (!Number.isInteger(scale) || scale < 1 || scale > 16 || !text.length || text.length > 1024) throw new RangeError('Invalid original line dimensions');
  const width = text.length * 6 * scale, height = 8 * scale, data = new Uint8Array(width * height).fill(255), boxes = [];
  [...text].forEach((character, index) => {
    const rows = gridGlyph(character), left = index * 6 * scale;
    boxes.push({ text: character, left, top: 0, width: 5 * scale, height: 7 * scale });
    for (let y = 0; y < 7; ++y) for (let x = 0; x < 5; ++x) if (rows[y] & (1 << (4 - x)))
      for (let dy = 0; dy < scale; ++dy) for (let dx = 0; dx < scale; ++dx) data[(y * scale + dy) * width + left + x * scale + dx] = 0;
  });
  return { width, height, data, boxes };
}

const concatenate = parts => Buffer.concat(parts.map(part => Buffer.from(part)));
function indexTable(items) {
  if (!items.length) return Buffer.from([0, 0]);
  const header = Buffer.alloc(3 + 4 * (items.length + 1));
  header.writeUInt16BE(items.length); header[2] = 4;
  let offset = 1;
  for (let i = 0; i <= items.length; ++i) { header.writeUInt32BE(offset, 3 + i * 4); offset += items[i]?.length || 0; }
  return concatenate([header, ...items]);
}
function integer(value) {
  const result = Buffer.alloc(5); result[0] = 29; result.writeInt32BE(value, 1); return result;
}
function operand(value) {
  if (value >= -107 && value <= 107) return [value + 139];
  if (value >= 108 && value <= 1131) return [247 + ((value - 108) >> 8), (value - 108) & 255];
  if (value <= -108 && value >= -1131) return [251 + ((-value - 108) >> 8), (-value - 108) & 255];
  return [28, value >> 8 & 255, value & 255];
}
function outline(character, bold, italic) {
  const commands = [], rows = gridGlyph(character);
  let penX = 0, penY = 0;
  for (let row = 0; row < 7; ++row) for (let column = 0; column < 5; ++column) if (rows[row] & (1 << (4 - column))) {
    const x = 50 + column * 100 + (italic ? (6 - row) * 12 : 0), y = 100 + (6 - row) * 100, side = bold ? 96 : 80;
    commands.push(...operand(x - penX), ...operand(y - penY), 21,
      ...operand(side), 139, 139, ...operand(90), ...operand(-side), 139, 139, ...operand(-90), 5);
    penX = x; penY = y;
  }
  return Buffer.from([...commands, 14]);
}

/** Standalone CFF1 font program; all outlines and advances originate here. */
export function buildGridFont({ bold = false, italic = false } = {}) {
  const names = indexTable([Buffer.from('PageNarratorGridMono' + (bold ? 'Bold' : '') + (italic ? 'Oblique' : ''))]);
  const strings = indexTable(gridAlphabet.map(character => Buffer.from(gridGlyphName(character))));
  const glyphs = indexTable([Buffer.from([14]), ...gridAlphabet.map(character => outline(character, bold, italic))]);
  const charset = Buffer.alloc(1 + gridAlphabet.length * 2);
  gridAlphabet.forEach((_, i) => charset.writeUInt16BE(391 + i, 1 + i * 2));
  const privateDict = concatenate([integer(600), [20]]);
  const top = (charsetAt, glyphsAt, privateAt) => concatenate([
    integer(charsetAt), [15], integer(glyphsAt), [17], integer(privateDict.length), integer(privateAt), [18],
  ]);
  const header = Buffer.from([1, 0, 4, 4]), globals = indexTable([]);
  const start = header.length + names.length + indexTable([top(0, 0, 0)]).length + strings.length + globals.length;
  return new Uint8Array(concatenate([header, names, indexTable([top(start, start + charset.length, start + charset.length + glyphs.length)]),
    strings, globals, charset, glyphs, privateDict]));
}
