// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { mkdir, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { originalCourierAssets, retiredCourierFiles } from './lib/courier-assets.mjs';
import { readCourierQualification } from './lib/courier-qualification.mjs';

const args = process.argv.slice(2), check = args.includes('--check');
for (let i = 0; i < args.length; ++i) {
  if (args[i] === '--check') continue;
  if (args[i] === '--output-dir' && args[i + 1]) { ++i; continue; }
  throw new Error('Unexpected original Courier argument: ' + args[i]);
}
const directory = resolve(args.includes('--output-dir') ? args[args.indexOf('--output-dir') + 1]
  : fileURLToPath(new URL('../../engines/vendor/pdf-data/', import.meta.url)));
const manifestPath = resolve(directory, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
if (manifest.schemaVersion !== 1 || manifest.executableCode !== false || !Array.isArray(manifest.files)) throw new Error('Invalid original Courier destination manifest');
const qualification = args.includes('--output-dir') ? null : await readCourierQualification();
const assets = check && qualification ? qualification.assets.map(entry => ({ entry })) : originalCourierAssets();
const owned = new Set(assets.map(file => file.entry.path));
if (qualification) {
  for (const { entry } of assets) if (!qualification.assets.some(file => file.path === entry.path && file.sha256 === entry.sha256 && file.bytes === entry.bytes))
    throw new Error('Original Courier changed after qualification: ' + entry.path);
}
if (check) {
  for (const { bytes, entry } of assets) {
    const entries = manifest.files.filter(file => file.path === entry.path);
    if (entries.length !== 1 || Object.keys(entry).some(key => entries[0][key] !== entry[key])) throw new Error('Original Courier manifest differs: ' + entry.path);
    const actual = await readFile(resolve(directory, entry.path));
    if (bytes ? !Buffer.from(actual).equals(Buffer.from(bytes))
      : actual.length !== entry.bytes || createHash('sha256').update(actual).digest('hex') !== entry.sha256)
      throw new Error('Original Courier bytes differ: ' + entry.path);
  }
  for (const path of retiredCourierFiles) {
    if (manifest.files.some(file => file.path === path)) throw new Error('Retired Courier manifest entry: ' + path);
    try { await stat(resolve(directory, path)); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    throw new Error('Retired Courier asset remains: ' + path);
  }
} else {
  for (const { bytes, entry } of assets) { const target = resolve(directory, entry.path); await mkdir(dirname(target), { recursive: true }); await writeFile(target, bytes); }
  // Four explicit basenames only; preserve unrelated assets and release archives.
  for (const path of retiredCourierFiles) await rm(resolve(directory, path), { force: true });
  manifest.files = [...manifest.files.filter(file => !owned.has(file.path) && !retiredCourierFiles.includes(file.path)), ...assets.map(file => file.entry)];
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
console.log((check ? 'Verified' : 'Generated') + ' four original Courier faces and their notice.');
