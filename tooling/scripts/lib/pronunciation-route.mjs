// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Browser probes answer the phonemizer's pinned dictionary downloads from .cache/pronunciation instead of GitHub.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { PRONUNCIATION_SOURCES } from '../../../src/tts/kokoro/pronunciation-data.js';
import { PRONUNCIATION_CACHE_DIR, buildPronunciationCache } from '../build-pronunciation-data.mjs';

/** Playwright fulfil options for a pinned dictionary URL, or null for any other URL. @param {string} url */
export async function pronunciationResponse(url) {
  const file = PRONUNCIATION_SOURCES.find(source => source.url === url);
  if (!file) return null;
  if (!existsSync(PRONUNCIATION_CACHE_DIR + file.path)) await buildPronunciationCache();
  return { body: await readFile(PRONUNCIATION_CACHE_DIR + file.path), headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' } };
}
