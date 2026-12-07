// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original minimal TrueType (glyf) writer for PageNarrator's own fonts.
// Input glyphs: [{ advance, path: [['M',x,y],['L',x,y],['C',x1,y1,x2,y2,x,y],['Z']], codes: [codePoint...] }],
// glyph 0 is .notdef. Each code point may appear once; codes must be in the Basic Multilingual Plane.

const u16 = value => [value >> 8 & 255, value & 255], i16 = value => u16(value & 65535);
const u32 = value => [value >>> 24, value >>> 16 & 255, value >>> 8 & 255, value & 255];
const pad = bytes => { while (bytes.length % 4) bytes.push(0); return bytes; };

/** Path commands -> closed contours of { x, y, on } points with cubic curves approximated by quadratics. */
function contours(path) {
  const result = []; let current = null, at = [0, 0];
  const quad = (p0, c1, c2, p3, depth) => {
    if (depth) {
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], a = mid(p0, c1), b = mid(c1, c2), c = mid(c2, p3), d = mid(a, b), e = mid(b, c), m = mid(d, e);
      quad(p0, a, d, m, depth - 1); quad(m, e, c, p3, depth - 1); return;
    }
    current.push({ x: (3 * (c1[0] + c2[0]) - p0[0] - p3[0]) / 4, y: (3 * (c1[1] + c2[1]) - p0[1] - p3[1]) / 4, on: false }, { x: p3[0], y: p3[1], on: true });
  };
  for (const command of path) {
    if (command[0] === 'M') { if (current?.length > 2) result.push(current); current = [{ x: command[1], y: command[2], on: true }]; at = [command[1], command[2]]; }
    else if (command[0] === 'L') { current.push({ x: command[1], y: command[2], on: true }); at = [command[1], command[2]]; }
    else if (command[0] === 'C') { quad(at, [command[1], command[2]], [command[3], command[4]], [command[5], command[6]], 1); at = [command[5], command[6]]; }
    else if (command[0] === 'Z') { if (current?.length > 2) result.push(current); current = null; }
    else throw new Error('Unsupported path command');
  }
  if (current?.length > 2) result.push(current);
  return result.map(points => {
    const rounded = points.map(point => ({ x: Math.round(point.x), y: Math.round(point.y), on: point.on }));
    // TrueType closes contours itself; drop a final point that repeats the first, and exact repeats.
    const unique = rounded.filter((point, i) => !i || point.x !== rounded[i - 1].x || point.y !== rounded[i - 1].y || point.on !== rounded[i - 1].on);
    const last = unique.at(-1); if (unique.length > 1 && last.on && unique[0].x === last.x && unique[0].y === last.y) unique.pop();
    return unique;
  }).filter(points => points.length > 2);
}

function glyphRecord(path) {
  const shapes = contours(path), points = shapes.flat();
  if (!points.length) return { bytes: [], box: [0, 0, 0, 0], points: 0, contours: 0 };
  const xs = points.map(point => point.x), ys = points.map(point => point.y), box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  if (box.some(value => value < -32768 || value > 32767)) throw new Error('Glyph coordinate exceeds TrueType range');
  const bytes = [...i16(shapes.length), ...box.flatMap(i16)]; let end = -1;
  for (const shape of shapes) { end += shape.length; bytes.push(...u16(end)); }
  bytes.push(0, 0); // no instructions
  // Flags, then x deltas, then y deltas. A delta of 0 costs no byte, |delta| < 256 costs one, otherwise two.
  const flags = [], xs2 = [], ys2 = []; let px = 0, py = 0;
  const pack = (delta, out, short, same) => {
    if (!delta) return same;
    if (Math.abs(delta) < 256) { out.push(Math.abs(delta)); return short | (delta > 0 ? same : 0); }
    out.push(...i16(delta)); return 0;
  };
  for (const point of points) { flags.push((point.on ? 1 : 0) | pack(point.x - px, xs2, 2, 16) | pack(point.y - py, ys2, 4, 32)); px = point.x; py = point.y; }
  bytes.push(...flags, ...xs2, ...ys2);
  return { bytes: pad(bytes), box, points: points.length, contours: shapes.length };
}

function cmapTable(glyphs) {
  const codes = []; glyphs.forEach((glyph, gid) => { for (const code of glyph.codes || []) { if (!Number.isInteger(code) || code < 0 || code > 0xfffe) throw new Error('Code point outside the BMP'); codes.push([code, gid]); } });
  codes.sort((a, b) => a[0] - b[0]);
  if (codes.some(([code], i) => i && code === codes[i - 1][0])) throw new Error('Duplicate code point');
  const segments = [];
  for (const [code, gid] of codes) { const last = segments.at(-1); if (last && code === last.end + 1 && gid - code === last.delta) last.end = code; else segments.push({ start: code, end: code, delta: gid - code }); }
  segments.push({ start: 0xffff, end: 0xffff, delta: 1 });
  const count = segments.length, search = 2 ** Math.floor(Math.log2(count)) * 2;
  const sub = [...u16(4), ...u16(16 + count * 8), ...u16(0), ...u16(count * 2), ...u16(search), ...u16(Math.log2(search / 2)), ...u16(count * 2 - search),
    ...segments.flatMap(s => u16(s.end)), ...u16(0), ...segments.flatMap(s => u16(s.start)), ...segments.flatMap(s => i16(s.delta)), ...segments.flatMap(() => u16(0))];
  return [...u16(0), ...u16(1), ...u16(3), ...u16(1), ...u32(12), ...sub];
}

function nameTable(family, style) {
  const records = [[1, family], [2, style], [4, `${family} ${style}`], [6, `${family}-${style}`.replace(/\s+/g, '')], [0, 'Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later']]
    .sort((a, b) => a[0] - b[0]).map(([id, text]) => ({ id, bytes: [...text].flatMap(ch => u16(ch.charCodeAt(0))) }));
  let offset = 0; const header = [...u16(0), ...u16(records.length), ...u16(6 + records.length * 12)], storage = [];
  for (const record of records) { header.push(...u16(3), ...u16(1), ...u16(0x409), ...u16(record.id), ...u16(record.bytes.length), ...u16(offset)); storage.push(...record.bytes); offset += record.bytes.length; }
  return [...header, ...storage];
}

/** `cmap`, when given, is a complete prebuilt cmap table used instead of the Unicode one built from `codes`. */
export function writeTrueType({ family, style, glyphs, unitsPerEm = 1000, ascent, descent, bold = false, italic = false, italicAngle = 0, cmap = null }) {
  if (!glyphs.length || glyphs.length > 65535 || (glyphs[0].codes || []).length) throw new Error('Glyph 0 must be an unencoded .notdef');
  const records = glyphs.map(glyph => glyphRecord(glyph.path)), loca = [], glyf = [];
  for (const record of records) { loca.push(...u32(glyf.length)); glyf.push(...record.bytes); } loca.push(...u32(glyf.length));
  const inked = records.filter(record => record.points), box = [Math.min(...inked.map(r => r.box[0])), Math.min(...inked.map(r => r.box[1])), Math.max(...inked.map(r => r.box[2])), Math.max(...inked.map(r => r.box[3]))];
  const advances = glyphs.map(glyph => { if (!Number.isInteger(glyph.advance) || glyph.advance < 0 || glyph.advance > 65535) throw new Error('Invalid advance'); return glyph.advance; });
  const codes = glyphs.flatMap(glyph => glyph.codes || []), macStyle = (bold ? 1 : 0) | (italic ? 2 : 0);
  const head = [...u32(0x00010000), ...u32(0x00010000), ...u32(0), ...u32(0x5f0f3cf5), ...u16(0x000b), ...u16(unitsPerEm), ...u32(0), ...u32(0), ...u32(0), ...u32(0),
    ...box.flatMap(i16), ...u16(macStyle), ...u16(8), ...i16(2), ...u16(1), ...u16(0)];
  const hhea = [...u32(0x00010000), ...i16(ascent), ...i16(descent), ...i16(0), ...u16(Math.max(...advances)), ...i16(Math.min(...inked.map(r => r.box[0]))),
    ...i16(Math.min(...glyphs.map((glyph, i) => records[i].points ? glyph.advance - records[i].box[2] : 0))), ...i16(box[2]), ...i16(1), ...i16(0), ...i16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(glyphs.length)];
  const maxp = [...u32(0x00010000), ...u16(glyphs.length), ...u16(Math.max(...records.map(r => r.points))), ...u16(Math.max(...records.map(r => r.contours))), ...u16(0), ...u16(0), ...u16(1), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(0)];
  const hmtx = glyphs.flatMap((glyph, i) => [...u16(glyph.advance), ...i16(records[i].box[0])]);
  const average = Math.round(advances.reduce((sum, value) => sum + value, 0) / advances.length);
  const os2 = [...u16(3), ...i16(average), ...u16(bold ? 700 : 400), ...u16(5), ...u16(0), ...i16(650), ...i16(600), ...i16(0), ...i16(75), ...i16(650), ...i16(600), ...i16(0), ...i16(350), ...i16(50), ...i16(250), ...i16(0),
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(0), ...u32(0), ...u32(0), ...u32(0), 0x50, 0x4e, 0x41, 0x52, ...u16((italic ? 1 : 0) | (bold ? 32 : 0) | (!bold && !italic ? 64 : 0)),
    ...u16(Math.min(...codes)), ...u16(Math.max(...codes)), ...i16(ascent), ...i16(descent), ...i16(0), ...u16(ascent), ...u16(-descent), ...u32(1), ...u32(0), ...i16(450), ...i16(650), ...u16(0), ...u16(32), ...u16(1)];
  const post = [...u32(0x00030000), ...i16(Math.trunc(italicAngle)), ...u16(Math.round((italicAngle - Math.trunc(italicAngle)) * 65536) & 65535), ...i16(-100), ...i16(50), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0)];
  const tables = Object.entries({ 'OS/2': os2, cmap: cmap ? [...cmap] : cmapTable(glyphs), glyf, head, hhea, hmtx, loca, maxp, name: nameTable(family, style), post }).sort(([a], [b]) => a < b ? -1 : 1);
  const checksum = bytes => { let sum = 0; const data = pad([...bytes]); for (let i = 0; i < data.length; i += 4) sum = (sum + ((data[i] << 24 | data[i + 1] << 16 | data[i + 2] << 8 | data[i + 3]) >>> 0)) >>> 0; return sum; };
  const search = 2 ** Math.floor(Math.log2(tables.length)) * 16, out = [...u32(0x00010000), ...u16(tables.length), ...u16(search), ...u16(Math.log2(search / 16)), ...u16(tables.length * 16 - search)];
  let offset = 12 + tables.length * 16; const body = []; let headAt = 0;
  for (const [tag, bytes] of tables) {
    out.push(...[...tag].map(ch => ch.charCodeAt(0)), ...u32(checksum(bytes)), ...u32(offset), ...u32(bytes.length));
    if (tag === 'head') headAt = offset; const padded = pad([...bytes]); body.push(padded); offset += padded.length;
  }
  const font = Uint8Array.from([out, ...body].flat()), adjustment = (0xb1b0afba - checksum(font)) >>> 0;
  font.set(u32(adjustment), headAt + 8);
  return font;
}
