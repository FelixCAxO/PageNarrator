// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Build verification only: no compilation, downloading, or manifest rewriting.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

for (const script of ['build-browser-phonemizer', 'build-ocr-engine', 'pin-ocr-models',
  'build-kokoro-engine', 'build-kokoro-parallel', 'build-native-pdf', 'build-original-cmyk-profile', 'import-pdf-data', 'import-pdf-cmaps']) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(`${script}.mjs`, import.meta.url)), '--check'], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Browser engine artifact check failed: ${script}.`);
}
console.log('Original browser engine binaries, OCR models and retained data/notices match their sources.');
