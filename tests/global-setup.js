// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Fetches the pinned third-party inputs PageNarrator does not commit: Adobe PDF data, Core 14 AFMs, the
// pronunciation dictionaries and Kokoro's tokenizer files. Verified cached copies make this a no-op; offline, the
// tests that need them say so.
import { existsSync } from 'node:fs';
import { fetchAdobePdfData } from '../tooling/scripts/fetch-adobe-pdf-data.mjs';
import { fetchAdobeCore14 } from '../tooling/scripts/lib/adobe-core14.mjs';
import { buildPronunciationCache, PRONUNCIATION_CACHE_DIR } from '../tooling/scripts/build-pronunciation-data.mjs';
import { downloadTestModels } from '../tooling/scripts/download-test-models.mjs';
import { KOKORO_DATA } from '../src/tts/kokoro/model-data.js';

const kokoroTokenizer = { ...KOKORO_DATA, files: KOKORO_DATA.files.filter(file => file.path.startsWith('tokenizer')) };

export default async function setup() {
  for (const [label, run] of [['Adobe PDF data', fetchAdobePdfData], ['Adobe Core 14 AFMs', fetchAdobeCore14],
    ['Pronunciation dictionaries', () => existsSync(`${PRONUNCIATION_CACHE_DIR}pronunciations.bin`) || buildPronunciationCache()],
    ['Kokoro tokenizer files', () => downloadTestModels({ fixtures: kokoroTokenizer, root: '.cache/kokoro' })]]) {
    try { await run(); } catch (error) { console.warn(`${label} unavailable for tests: ${error.message}`); }
  }
}
