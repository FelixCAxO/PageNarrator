// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Writes PageNarrator's original DeviceCMYK profile: an ICC v2 CMYK->Lab lut16 (mft2) table evaluated
// from a Yule-Nielsen-modified Neugebauer model of a coated offset press. The 16 overprint colours are
// round approximate values for that press type, chosen for this model; no profile or dataset is an input.
//   node tooling/scripts/build-original-cmyk-profile.mjs [--check]
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const CMYK_PROFILE_PATH = new URL('../../engines/vendor/pdf-data/iccs/PageNarratorCMYK.icc', import.meta.url);
const GRID = 6, N = 2;  // grid points per ink; Yule-Nielsen n (models the optical dot gain)
const WHITE = [0.9642, 1, 0.8249];  // D50
// Lab of paper and of every solid overprint, keyed by the inks present (c, m, y, k).
const PRIMARIES = {
  '': [95, 0, -2], c: [56, -36, -49], m: [48, 74, -3], y: [89, -5, 92], k: [16, 0, 0],
  cm: [24, 20, -46], cy: [50, -64, 26], my: [47, 67, 47], cmy: [23, 0, 0],
  ck: [13, -9, -14], mk: [13, 11, -2], yk: [15, -1, 8], cmk: [10, 4, -10], cyk: [12, -8, 2], myk: [12, 8, 5], cmyk: [8, 0, 0],
};
const labToXyz = ([L, a, b]) => { const f = (L + 16) / 116, g = t => t > 6 / 29 ? t ** 3 : 3 * (6 / 29) ** 2 * (t - 4 / 29); return [g(f + a / 500) * WHITE[0], g(f) * WHITE[1], g(f - b / 200) * WHITE[2]]; };
const xyzToLab = xyz => { const f = t => t > (6 / 29) ** 3 ? Math.cbrt(t) : t / (3 * (6 / 29) ** 2) + 4 / 29; const [x, y, z] = xyz.map((n, i) => f(n / WHITE[i])); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
const PAPER = labToXyz(PRIMARIES['']), INK_BLACK = labToXyz(PRIMARIES.cmyk);
const roots = Object.entries(PRIMARIES).map(([inks, lab]) => ({ inks, root: labToXyz(lab).map(n => n ** (1 / N)) }));

/** CMYK in 0..1 -> Lab, by Demichel-weighted Neugebauer primaries in Yule-Nielsen space. */
export function modelLab(cmyk) {
  const sum = [0, 0, 0];
  for (const { inks, root } of roots) {
    const weight = 'cmyk'.split('').reduce((w, ink, i) => w * (inks.includes(ink) ? cmyk[i] : 1 - cmyk[i]), 1);
    for (let i = 0; i < 3; i++) sum[i] += weight * root[i];
  }
  // Media-relative with black-point scaling: paper becomes the D50 white and four-colour black becomes black.
  return xyzToLab(sum.map((n, i) => WHITE[i] * (n ** N - INK_BLACK[i]) / (PAPER[i] - INK_BLACK[i])));
}

export function buildCmykProfile() {
  const text = (type, body) => { const bytes = Buffer.alloc(type === 'desc' ? 12 + body.length + 1 + 12 + 67 : 8 + body.length + 1); bytes.write(type, 0, 'ascii');
    if (type === 'desc') { bytes.writeUInt32BE(body.length + 1, 8); bytes.write(body, 12, 'ascii'); } else bytes.write(body, 8, 'ascii'); return bytes; };
  const desc = text('desc', 'PageNarrator CMYK'), cprt = text('text', 'Copyright 2026 Felix Olsson. GPL-3.0-or-later.');
  const wtpt = Buffer.alloc(20); wtpt.write('XYZ ', 0, 'ascii'); WHITE.forEach((n, i) => wtpt.writeInt32BE(Math.round(n * 65536), 8 + 4 * i));
  // mft2: 4 inputs, 3 outputs, identity matrix, 2-entry linear input/output tables, GRID^4 CLUT of v2 16-bit Lab.
  const clut = GRID ** 4 * 3, lut = Buffer.alloc(52 + 4 * 2 * 2 + clut * 2 + 3 * 2 * 2); lut.write('mft2', 0, 'ascii'); lut.writeUInt8(4, 8); lut.writeUInt8(3, 9); lut.writeUInt8(GRID, 10);
  [1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((n, i) => lut.writeInt32BE(n * 65536, 12 + 4 * i)); lut.writeUInt16BE(2, 48); lut.writeUInt16BE(2, 50);
  let at = 52; for (let i = 0; i < 4; i++) { lut.writeUInt16BE(0, at); lut.writeUInt16BE(65535, at + 2); at += 4; }
  for (let index = 0; index < GRID ** 4; index++) {  // first input varies slowest
    const cmyk = [3, 2, 1, 0].map(p => Math.floor(index / GRID ** p) % GRID / (GRID - 1)), [L, a, b] = modelLab(cmyk);
    for (const value of [L * 652.8, (a + 128) * 256, (b + 128) * 256]) { lut.writeUInt16BE(Math.max(0, Math.min(65535, Math.round(value))), at); at += 2; }
  }
  for (let i = 0; i < 3; i++) { lut.writeUInt16BE(0, at); lut.writeUInt16BE(65535, at + 2); at += 4; }
  const tags = [['desc', desc], ['cprt', cprt], ['wtpt', wtpt], ['A2B0', lut]], header = Buffer.alloc(128), table = Buffer.alloc(4 + 12 * tags.length);
  const pad = bytes => Buffer.concat([bytes, Buffer.alloc((4 - bytes.length % 4) % 4)]);
  let offset = 128 + table.length; table.writeUInt32BE(tags.length, 0);
  const bodies = tags.map(([name, bytes], i) => { table.write(name, 4 + 12 * i, 'ascii'); table.writeUInt32BE(offset, 8 + 12 * i); table.writeUInt32BE(bytes.length, 12 + 12 * i); offset += pad(bytes).length; return pad(bytes); });
  header.writeUInt32BE(offset, 0); header.writeUInt8(2, 8); header.writeUInt8(0x20, 9); header.write('scnr', 12, 'ascii'); header.write('CMYK', 16, 'ascii'); header.write('Lab ', 20, 'ascii');
  header.writeUInt16BE(2026, 24); header.writeUInt16BE(1, 26); header.writeUInt16BE(1, 28); header.write('acsp', 36, 'ascii');
  WHITE.forEach((n, i) => header.writeInt32BE(Math.round(n * 65536), 68 + 4 * i));
  return Buffer.concat([header, table, ...bodies]);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bytes = buildCmykProfile();
  if (!process.argv.includes('--check')) await writeFile(CMYK_PROFILE_PATH, bytes);
  else if (!bytes.equals(await readFile(CMYK_PROFILE_PATH))) throw new Error('PageNarratorCMYK.icc differs from its generator.');
  console.log(`${process.argv.includes('--check') ? 'Verified' : 'Wrote'} PageNarratorCMYK.icc (${bytes.length} bytes).`);
}
