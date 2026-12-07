// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createEnglishPhonemizer } from '../../src/tts/kokoro/english-phonemizer.js';

const wasmBinary = readFileSync('extension/public/assets/phonemizer/english.wasm');
// Downloaded dictionaries compiled by node tooling/scripts/build-pronunciation-data.mjs; absent from a fresh checkout.
const pronunciationData = existsSync('.cache/pronunciation/pronunciations.bin') ? readFileSync('.cache/pronunciation/pronunciations.bin') : null;

describe.skipIf(!pronunciationData).each(['en-us', 'en-gb', 'en'])('read context through the actual native phonemizer in %s', dialect => {
  it('preserves contextual cache separation, perfect verbs and nominal permissions', async () => {
    const engine = await createEnglishPhonemizer({ wasmBinary, pronunciationData });
    try {
      for (const [source, expected] of [
        ['They have just read the note.', 'ɹˈɛd'],
        ['They will just read the note.', 'ɹˈiːd'],
        ['These accounts have only read access.', 'ɹˈiːd'],
        ['These accounts have not only read and write permissions.', 'ɹˈiːd'],
        ['They have already read access logs.', 'ɹˈɛd'],
        ['They have just read the note.', 'ɹˈɛd'],
      ]) {
        const phones = await engine.phonemizeText(source, dialect);
        expect(phones.split(' ').filter(phone => /^ɹˈ(?:ɛ|iː)d$/u.test(phone)), source).toEqual([expected]);
      }
      expect(engine.diagnostics().cache).toBeGreaterThan(0);
    } finally { engine.dispose(); }
    expect(engine.diagnostics().cachedWords).toBe(0);
    expect(engine.diagnostics().nativeMemoryBytes).toBe(0);
  });
});
