// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Development copy of the pronunciation table the extension builds in the browser on first Kokoro use.
// Downloads missing pinned dictionaries into .cache/pronunciation, compiles them with the runtime converter
// and writes pronunciations.bin there for tests and probes. Nothing here is committed or packaged.
// It fails if the compiled table differs from the qualified one.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRONUNCIATION_SOURCES, PRONUNCIATION_TABLE, compilePronunciations } from '../../src/tts/kokoro/pronunciation-data.js';

export const PRONUNCIATION_CACHE_DIR = fileURLToPath(new URL('../../.cache/pronunciation/', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export async function buildPronunciationCache() {
  mkdirSync(PRONUNCIATION_CACHE_DIR, { recursive: true });
  const texts = [];
  for (const file of PRONUNCIATION_SOURCES) {
    const path = resolve(PRONUNCIATION_CACHE_DIR, file.path);
    if (!existsSync(path) || hash(readFileSync(path)) !== file.sha256) {
      const response = await fetch(file.url, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`Pronunciation data download failed (${response.status}): ${file.url}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length !== file.bytes || hash(bytes) !== file.sha256) throw new Error(`Unverified pronunciation source: ${file.path}`);
      writeFileSync(path, bytes);
    }
    texts.push(readFileSync(path, 'utf8'));
  }
  const compiled = compilePronunciations(texts[0], texts[1]), sha256 = hash(compiled.bytes);
  if (sha256 !== PRONUNCIATION_TABLE.sha256) throw new Error(`Compiled pronunciation table differs from the qualified one (${sha256}).`);
  writeFileSync(resolve(PRONUNCIATION_CACHE_DIR, 'pronunciations.bin'), compiled.bytes);
  writeFileSync(resolve(PRONUNCIATION_CACHE_DIR, 'excluded.json'), `${JSON.stringify(compiled.excluded, null, 2)}\n`);
  console.log(JSON.stringify({ ...compiled.counts, excluded: compiled.excluded.length, bytes: compiled.bytes.length, sha256 }));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildPronunciationCache();
