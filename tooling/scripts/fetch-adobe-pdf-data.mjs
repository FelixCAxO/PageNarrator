// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Fetches every pinned Adobe CMap, CID-to-Unicode map and glyph list into .cache/adobe-pdf for tests and font builds.
// The extension downloads the same files one at a time, only when a PDF needs them (src/pdf/adobe-data.js).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ADOBE_DATA_PINS } from '../../src/pdf/adobe-data.js';
import { parseAdobeGlyphList } from '../../src/pdf/glyph-names.js';

export const ADOBE_PDF_CACHE = fileURLToPath(new URL('../../.cache/adobe-pdf/', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const verified = file => existsSync(ADOBE_PDF_CACHE + file.path) && sha(readFileSync(ADOBE_PDF_CACHE + file.path)) === file.sha256;

export async function fetchAdobePdfData() {
  mkdirSync(ADOBE_PDF_CACHE, { recursive: true });
  const missing = [...ADOBE_DATA_PINS.values()].filter(file => !verified(file));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let file; (file = missing.shift());) {
      const response = await fetch(file.source, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`Adobe data download failed (${response.status}): ${file.source}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length !== file.bytes || sha(bytes) !== file.sha256) throw new Error(`Adobe data differs from its pin: ${file.path}`);
      writeFileSync(ADOBE_PDF_CACHE + file.path, bytes);
    }
  }));
  return ADOBE_DATA_PINS.size;
}
let glyphLists = null;
/** Adobe's glyph lists from the cache as plain objects, for the original font generators. */
export function cachedAdobeGlyphLists() {
  const read = file => {
    if (!verified(ADOBE_DATA_PINS.get(`../pdf-glyphs/${file}`))) throw new Error(`${file} is not cached; run node tooling/scripts/fetch-adobe-pdf-data.mjs.`);
    return Object.fromEntries(parseAdobeGlyphList(readFileSync(ADOBE_PDF_CACHE + file)));
  };
  return glyphLists ??= { agl: read('glyphlist.txt'), dingbats: read('zapfdingbats.txt') };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) console.log(`Verified ${await fetchAdobePdfData()} Adobe PDF data files in ${ADOBE_PDF_CACHE}`);
