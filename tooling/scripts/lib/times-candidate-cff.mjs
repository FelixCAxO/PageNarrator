// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original CFF1 encoder, isolated from the qualified Courier source. This
// first-party specialization preserves Courier's source/artifact qualification.
const join = pieces => Buffer.concat(pieces.map(piece => Buffer.from(piece)));
function index(pieces) {
  if (!pieces.length) return Buffer.from([0, 0]);
  const bytes = Buffer.alloc(3 + (pieces.length + 1) * 4);
  bytes.writeUInt16BE(pieces.length); bytes[2] = 4;
  let at = 1;
  for (let i = 0; i <= pieces.length; ++i) { bytes.writeUInt32BE(at, 3 + i * 4); at += pieces[i]?.length || 0; }
  return join([bytes, ...pieces]);
}
const dictInt = value => { const bytes = Buffer.alloc(5); bytes[0] = 29; bytes.writeInt32BE(value, 1); return bytes; };
function number(value) {
  if (!Number.isFinite(value)) throw new Error('Invalid original serif coordinate');
  value = Math.round(value);
  if (value >= -107 && value <= 107) return [139 + value];
  if (value >= 108 && value <= 1131) return [247 + ((value - 108) >> 8), (value - 108) & 255];
  if (value <= -108 && value >= -1131) return [251 + ((-value - 108) >> 8), (-value - 108) & 255];
  if (value < -32768 || value > 32767) throw new Error('Original serif coordinate exceeds its format');
  return [28, value >> 8 & 255, value & 255];
}
function charstring(glyph) {
  if (!Number.isInteger(glyph.advance) || glyph.advance < 0 || glyph.advance > 10000) throw new Error('Invalid original serif advance');
  const out = glyph.advance ? number(glyph.advance) : [];
  let x = 0, y = 0, startX = 0, startY = 0;
  for (const command of glyph.path) {
    if (command[0] === 'Z') {
      if (x !== startX || y !== startY) out.push(...number(startX - x), ...number(startY - y), 5);
      x = startX; y = startY; continue;
    }
    if (command[0] === 'M' || command[0] === 'L') {
      const nx = Math.round(command[1]), ny = Math.round(command[2]);
      out.push(...number(nx - x), ...number(ny - y), command[0] === 'M' ? 21 : 5);
      x = nx; y = ny;
      if (command[0] === 'M') { startX = x; startY = y; }
    } else if (command[0] === 'C') {
      for (let i = 1; i <= 6; i += 2) {
        const nx = Math.round(command[i]), ny = Math.round(command[i + 1]);
        out.push(...number(nx - x), ...number(ny - y)); x = nx; y = ny;
      }
      out.push(8);
    } else throw new Error('Unsupported original serif path command');
  }
  return Buffer.from([...out, 14]);
}
export function writeTimesCandidateCff(name, glyphs) {
  if (!glyphs.length || glyphs.length > 65535 || glyphs[0].name !== '.notdef' || new Set(glyphs.map(glyph => glyph.name)).size !== glyphs.length)
    throw new Error('Invalid original serif glyph roster');
  const names = index([Buffer.from(name)]), strings = index([...glyphs.slice(1).map(glyph => Buffer.from(glyph.name)),
    Buffer.from('Copyright 2026 Felix Olsson. Original PageNarrator serif candidate. SPDX-License-Identifier: GPL-3.0-or-later')]);
  const characters = index(glyphs.map(charstring)), charset = Buffer.alloc(1 + (glyphs.length - 1) * 2);
  for (let i = 1; i < glyphs.length; ++i) charset.writeUInt16BE(390 + i, 1 + (i - 1) * 2);
  const bbox = [0, 0, 0, 0];
  for (const glyph of glyphs) for (const command of glyph.path) for (let i = 1; i < command.length; i += 2) {
    bbox[0] = Math.min(bbox[0], Math.floor(command[i])); bbox[1] = Math.min(bbox[1], Math.floor(command[i + 1]));
    bbox[2] = Math.max(bbox[2], Math.ceil(command[i])); bbox[3] = Math.max(bbox[3], Math.ceil(command[i + 1]));
  }
  const privateDict = join([dictInt(0), [20]]);
  const top = (charsetAt, charactersAt, privateAt) => join([
    dictInt(390 + glyphs.length), [1], ...bbox.map(dictInt), [5], dictInt(charsetAt), [15], dictInt(charactersAt), [17],
    dictInt(privateDict.length), dictInt(privateAt), [18],
  ]);
  const header = Buffer.from([1, 0, 4, 4]), globals = index([]);
  const start = header.length + names.length + index([top(0, 0, 0)]).length + strings.length + globals.length;
  return new Uint8Array(join([header, names, index([top(start, start + charset.length, start + charset.length + characters.length)]),
    strings, globals, charset, characters, privateDict]));
}
