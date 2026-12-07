// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Writes the original Times, Symbol and Dingbats fonts into engines/vendor/pdf-data.
// --check regenerates them and fails if the committed bytes differ.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { buildStandardFontAssets } from './lib/standard-font-assets.mjs';
import { fetchAdobeCore14 } from './lib/adobe-core14.mjs';
import { fetchAdobePdfData } from './fetch-adobe-pdf-data.mjs';

await fetchAdobeCore14(); await fetchAdobePdfData();
const destination = fileURLToPath(new URL('../../engines/vendor/pdf-data/', import.meta.url)), check = process.argv.includes('--check');
for (const { path: relative, bytes } of buildStandardFontAssets()) {
  const target = path.join(destination, relative);
  if (!check) await writeFile(target, bytes);
  else if (!Buffer.from(bytes).equals(await readFile(target))) throw new Error('Original standard font differs from its generator: ' + relative);
}
console.log(check ? 'Original standard fonts match their generator.' : 'Original standard fonts written; run import-pdf-data.mjs to refresh the manifest.');
