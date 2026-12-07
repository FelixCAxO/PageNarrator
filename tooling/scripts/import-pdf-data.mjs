// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Pins the original PDF font and colour-profile bytes. No third-party file is imported.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCourierQualification } from './lib/courier-qualification.mjs';
import { originalCourierAssets, retiredCourierFiles } from './lib/courier-assets.mjs';
import { retiredStandardFontFiles, standardFontPaths, standardFontNoticePath, standardFontEntry } from './lib/standard-font-assets.mjs';

const retired = [...retiredCourierFiles, ...retiredStandardFontFiles], originalStandard = [...standardFontPaths, standardFontNoticePath];

const destination = fileURLToPath(new URL('../../engines/vendor/pdf-data/', import.meta.url));
const courier = await readCourierQualification();
if (process.argv.includes('--check')) {
  const manifest = JSON.parse(await readFile(path.join(destination, 'manifest.json'), 'utf8'));
  if (manifest.schemaVersion !== 1 || manifest.executableCode !== false || !Array.isArray(manifest.files)) throw new Error('Invalid PDF data manifest.');
  const expected = new Set(['manifest.json', 'README.md']);
  for (const file of manifest.files) {
    if (retired.includes(file.path)) throw new Error('Retired font asset: ' + file.path);
    const original = courier.assets.find(asset => asset.path === file.path);
    if (original && Object.keys(original).some(key => file[key] !== original[key])) throw new Error('Original Courier manifest differs: ' + file.path);
    if (!original && !originalStandard.includes(file.path) && file.path !== 'iccs/PageNarratorCMYK.icc') throw new Error(`Unexpected PDF data path: ${file.path}`);
    const bytes = await readFile(path.join(destination, file.path));
    if (bytes.length !== file.bytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new Error(`PDF data hash mismatch: ${file.path}`);
    if (expected.has(file.path)) throw new Error(`Duplicate PDF data path: ${file.path}`);
    expected.add(file.path);
  }
  for (const file of courier.assets) if (!expected.has(file.path)) throw new Error('Missing original Courier asset: ' + file.path);
  for (const file of originalStandard) if (!expected.has(file)) throw new Error('Missing original standard font asset: ' + file);
  async function walk(folder, prefix = '') {
    for (const item of await readdir(folder, { withFileTypes: true })) {
      const relative = `${prefix}${item.name}`;
      if (item.isDirectory()) await walk(path.join(folder, item.name), `${relative}/`);
      else if (!item.isFile() || !expected.has(relative)) throw new Error(`Unexpected PDF data artifact: ${relative}`);
    }
  }
  await walk(destination); console.log(`Verified ${manifest.files.length} PDF data and notice hashes independently of PDF.js.`); process.exit(0);
}
const entries = [];
const originalFonts = originalCourierAssets();
for (const { entry } of originalFonts) if (!courier.assets.some(file => file.path === entry.path && file.sha256 === entry.sha256)) throw new Error('Original Courier bytes changed after qualification: ' + entry.path);
for (const { entry, bytes } of originalFonts) {
  const target = path.join(destination, entry.path); await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, bytes); entries.push(entry);
}
// The original Times, Symbol and Dingbats fonts are committed by build-original-standard-fonts.mjs; pin the bytes on disk.
for (const file of originalStandard) entries.push(standardFontEntry(file, await readFile(path.join(destination, file))));
// The original DeviceCMYK profile is committed by build-original-cmyk-profile.mjs; pin the bytes on disk.
const cmykProfile = await readFile(path.join(destination, 'iccs/PageNarratorCMYK.icc'));
entries.push({ path: 'iccs/PageNarratorCMYK.icc', role: 'color-profile', bytes: cmykProfile.length, sha256: createHash('sha256').update(cmykProfile).digest('hex'),
  source: 'original:tooling/scripts/build-original-cmyk-profile.mjs', license: standardFontNoticePath });
for (const file of retired) await rm(path.join(destination, file), { force: true });
const manifest = `${JSON.stringify({ schemaVersion: 1, executableCode: false, files: entries }, null, 2)}\n`;
await writeFile(path.join(destination, 'manifest.json'), manifest);
console.log(`Verified ${entries.length} PDF data and notice files; no executable codecs.`);
