// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Replaces the TrueType subsets embedded in the generated acceptance PDFs with fonts drawn from
// PageNarrator's original Sans outlines. Each replacement keeps its subset's glyph order, Macintosh
// character map and advance widths, so the text and its positions are unchanged; every other PDF
// object keeps its bytes. Characters the Sans does not draw (Arabic, one private-use code) get a box.
// Rerunning on replaced files reproduces them byte for byte. Usage: node replace-acceptance-fixture-fonts.mjs [--check] [directory]
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { sansGlyphs } from './lib/original-sans-font.mjs';
import { writeTrueType } from './lib/truetype-writer.mjs';

const target = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const directory = target ? path.resolve(target) : fileURLToPath(new URL('../../tests/fixtures/pdfs/acceptance/', import.meta.url));
const check = process.argv.includes('--check');
const sans = { Regular: new Map(sansGlyphs('Regular').map(glyph => [glyph.code, glyph])), Bold: new Map(sansGlyphs('Bold').map(glyph => [glyph.code, glyph])) };
const rect = (x0, y0, x1, y1) => [['M', x0, y0], ['L', x0, y1], ['L', x1, y1], ['L', x1, y0], ['Z']];
const hole = (x0, y0, x1, y1) => [['M', x0, y0], ['L', x1, y0], ['L', x1, y1], ['L', x0, y1], ['Z']];
const diamond = (cx, cy, r, inward = false) => inward
  ? [['M', cx, cy - r], ['L', cx + r, cy], ['L', cx, cy + r], ['L', cx - r, cy], ['Z']]
  : [['M', cx, cy - r], ['L', cx - r, cy], ['L', cx, cy + r], ['L', cx + r, cy], ['Z']];
// Original drawings for the three decoration symbols; a box with a counter stands for anything else not drawn.
function drawing(code, advance, weight) {
  const mid = advance / 2, stroke = weight === 'Bold' ? 80 : 56;
  if (code === 0x25c6) return diamond(mid, 330, advance * 0.38);
  if (code === 0x25c7) { const r = advance * 0.38; return [...diamond(mid, 330, r), ...diamond(mid, 330, r - stroke * 1.4, true)]; }
  if (code === 0x2756) { const r = advance * 0.13, d = advance * 0.24; return [[0, d], [d, 0], [0, -d], [-d, 0]].flatMap(([x, y]) => diamond(mid + x, 330 + y, r)); }
  const x0 = advance * 0.12, x1 = advance * 0.88;
  return [...rect(x0, 0, x1, 700), ...hole(x0 + stroke, stroke, x1 - stroke, 700 - stroke)];
}

function sfntTables(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tables = new Map();
  for (let i = 0; i < view.getUint16(4); i++) {
    const row = 12 + i * 16, offset = view.getUint32(row + 8), length = view.getUint32(row + 12);
    tables.set(String.fromCharCode(...bytes.subarray(row, row + 4)), new DataView(bytes.buffer, bytes.byteOffset + offset, length));
  }
  return tables;
}

function replacementFont(original, toUnicode, weight) {
  const tables = sfntTables(original), cmap = tables.get('cmap'), head = tables.get('head'), hhea = tables.get('hhea'), hmtx = tables.get('hmtx');
  const glyphCount = tables.get('maxp').getUint16(4), unitsPerEm = head.getUint16(18), metrics = hhea.getUint16(34);
  let subtable = null;
  for (let i = 0; i < cmap.getUint16(2); i++) if (cmap.getUint16(4 + i * 8) === 1 && cmap.getUint16(6 + i * 8) === 0) subtable = cmap.getUint32(8 + i * 8);
  if (cmap.getUint16(2) !== 1 || subtable === null || cmap.getUint16(subtable) !== 6) throw new Error('Expected a single Macintosh format 6 cmap.');
  const first = cmap.getUint16(subtable + 6), unicodeByGlyph = new Map();
  for (let i = 0; i < cmap.getUint16(subtable + 8); i++) {
    const gid = cmap.getUint16(subtable + 10 + i * 2), text = toUnicode.get(first + i);
    if (gid && text !== undefined && !unicodeByGlyph.has(gid)) unicodeByGlyph.set(gid, text);
  }
  const scale = unitsPerEm / 1000, used = new Set();
  const glyphs = Array.from({ length: glyphCount }, (_, gid) => {
    const advance = hmtx.getUint16(Math.min(gid, metrics - 1) * 4), code = unicodeByGlyph.get(gid), own = sans[weight].get(code);
    const blank = !gid || code === undefined || code === 0 || code === 0x7f || /\s/u.test(String.fromCodePoint(code));
    const path = blank ? [] : (own?.path ?? drawing(code, advance / scale, weight));
    const codes = gid && code && code <= 0xfffe && !used.has(code) ? (used.add(code), [code]) : [];
    return { advance, codes, path: path.map(([op, ...points]) => [op, ...points.map(value => value * scale)]) };
  });
  return writeTrueType({ family: 'PageNarrator Sans', style: weight, unitsPerEm, ascent: hhea.getInt16(4), descent: hhea.getInt16(6),
    bold: weight === 'Bold', glyphs, cmap: new Uint8Array(cmap.buffer, cmap.byteOffset, cmap.byteLength) });
}

function rewritePdf(bytes) {
  const text = bytes.toString('latin1'), xrefAt = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text)?.[1]);
  const table = /^xref\n0 (\d+)\n/.exec(text.slice(xrefAt));
  if (!table) throw new Error('Expected one classic cross-reference table.');
  const offsets = Array.from({ length: Number(table[1]) }, (_, i) => text.slice(xrefAt + table[0].length + i * 20, xrefAt + table[0].length + i * 20 + 20));
  const objectAt = n => { const offset = Number(offsets[n].slice(0, 10)); return { start: offset, end: text.indexOf('endobj', offset) + 6 }; };
  const body = n => { const { start, end } = objectAt(n); return text.slice(start, end); };
  const streamData = n => {
    const { start } = objectAt(n), source = body(n), length = Number(/\/Length (\d+)/.exec(source)[1]), dataAt = start + /stream\r?\n/.exec(source).index + /stream\r?\n/.exec(source)[0].length;
    if (!/\/Filter \[ \/FlateDecode \]/.test(source)) throw new Error('Expected a Flate stream.');
    return { data: inflateSync(bytes.subarray(dataAt, dataAt + length)), dataAt, length };
  };
  const replacements = new Map();
  for (let n = 1; n < offsets.length; n++) {
    const font = body(n);
    if (!/\/Subtype \/TrueType/.test(font) || !/\/FontDescriptor \d+ 0 R/.test(font)) continue;
    const descriptor = Number(/\/FontDescriptor (\d+) 0 R/.exec(font)[1]), program = Number(/\/FontFile2 (\d+) 0 R/.exec(body(descriptor))[1]);
    if (replacements.has(program)) continue;
    const toUnicode = new Map(), map = streamData(Number(/\/ToUnicode (\d+) 0 R/.exec(font)[1])).data.toString('latin1');
    if (/beginbfrange/.test(map)) throw new Error('Unexpected ToUnicode range.');
    for (const [, code, target] of map.matchAll(/<([0-9A-F]{2})> <([0-9A-F]{4})>/g)) toUnicode.set(parseInt(code, 16), parseInt(target, 16));
    const weight = /Bold/.test(/\/BaseFont \/(\S+)/.exec(font)[1]) ? 'Bold' : 'Regular';
    const replaced = replacementFont(new Uint8Array(streamData(program).data), toUnicode, weight), compressed = deflateSync(replaced, { level: 9 });
    const { start } = objectAt(program), { dataAt, length } = streamData(program);
    const header = text.slice(start, dataAt).replace(/\/Length \d+ \/Length1 \d+/, `/Length ${compressed.length} /Length1 ${replaced.length}`);
    replacements.set(program, { start, end: dataAt + length, bytes: Buffer.concat([Buffer.from(header, 'latin1'), compressed]) });
  }
  // Rebuild the file in order, shifting every cross-reference offset past each replaced stream.
  const ordered = [...replacements.values()].sort((a, b) => a.start - b.start), parts = [];
  let cursor = 0;
  for (const piece of ordered) { parts.push(bytes.subarray(cursor, piece.start), piece.bytes); cursor = piece.end; }
  parts.push(bytes.subarray(cursor, xrefAt));
  const shift = offset => ordered.reduce((sum, piece) => sum + (piece.end <= offset ? piece.bytes.length - (piece.end - piece.start) : 0), 0);
  const entries = offsets.map(line => line[17] === 'n' ? String(Number(line.slice(0, 10)) + shift(Number(line.slice(0, 10)))).padStart(10, '0') + line.slice(10) : line);
  const rest = text.slice(xrefAt + table[0].length + offsets.length * 20).replace(/startxref\s+\d+/, `startxref\n${xrefAt + shift(xrefAt)}`);
  return { bytes: Buffer.concat([...parts, Buffer.from(table[0] + entries.join('') + rest, 'latin1')]), fonts: replacements.size };
}

let stale = 0;
for (const name of (await readdir(directory)).filter(file => file.endsWith('.pdf')).sort()) {
  const file = path.join(directory, name), before = await readFile(file), { bytes, fonts } = rewritePdf(before);
  if (before.equals(bytes)) continue;
  stale++;
  if (check) console.error(`${name} still embeds a font that is not the original Sans replacement.`);
  else { await writeFile(file, bytes); console.log(`${name}: replaced ${fonts} embedded fonts.`); }
}
if (check && stale) process.exit(1);
if (check) console.log('Acceptance fixtures embed only original Sans replacements.');
