import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { KOKORO_PHONEMES } from '../../src/tts/kokoro/phoneme-vocabulary.js';
import { createKokoroTokenizer } from '../../src/tts/kokoro/tokenizer.js';
import { PRONUNCIATION_SOURCES } from '../../src/tts/kokoro/pronunciation-data.js';
import { KOKORO_DATA } from '../../src/tts/kokoro/model-data.js';
import { kokoroTokenizerJson as model, kokoroTokenizerConfig as config } from '../helpers/kokoro-tokenizer-data.js';

// Filled by tests/global-setup.js from the pinned model revision; absent offline on a fresh checkout.
const cached = `.cache/kokoro/${KOKORO_DATA.modelId}/`;

it.skipIf(!existsSync(`${cached}tokenizer.json`) || !existsSync(`${cached}tokenizer_config.json`))('rebuilds exactly the pinned tokenizer files the browser downloads', () => {
  for (const [path, data] of [['tokenizer.json', model], ['tokenizer_config.json', config]]) {
    const bytes = readFileSync(cached + path);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(KOKORO_DATA.files.find(file => file.path === path)?.sha256);
    expect(JSON.parse(bytes.toString('utf8'))).toEqual(data);
  }
});

it('maps exact phoneme character IDs with both boundaries and no downloaded regex execution', () => {
  const tokenizer = createKokoroTokenizer(model, config);
  expect(tokenizer('wˈʌn').input_ids).toEqual(BigInt64Array.of(0n, 65n, 156n, 138n, 56n, 0n));
  expect(tokenizer.encode('🙂w')).toEqual(BigInt64Array.of(0n, 65n, 0n));
  expect(() => tokenizer.encode('🙂', { strict: true })).toThrow('phoneme');
  expect(tokenizer.encode('')).toEqual(BigInt64Array.of(0n, 0n));
});
it('preserves the final boundary under explicit truncation and refuses implicit data loss', () => {
  const tokenizer = createKokoroTokenizer(model, config);
  expect(() => tokenizer('w'.repeat(511))).toThrow('512');
  const ids = tokenizer('w'.repeat(511), { truncation: true }).input_ids;
  expect(ids.length).toBe(512); expect(ids.at(-1)).toBe(0n);
  expect(() => createKokoroTokenizer(model, { ...config, model_max_length: 1024 })).toThrow('Unsupported');
  expect(() => createKokoroTokenizer({ ...model, model: { vocab: { ...KOKORO_PHONEMES, w: 66 } } }, config)).toThrow('Unsupported');
  expect(() => createKokoroTokenizer({ ...model, normalizer: { ...model.normalizer, pattern: { Regex: '.*' } } }, config)).toThrow('Unsupported');
});
it('checks the pinned vocabulary data rather than assuming contiguous token IDs', () => {
  expect(PRONUNCIATION_SOURCES.map(source => source.id)).toEqual(['cmudict', 'ipa-dict']);
  expect(KOKORO_PHONEMES.ɡ).toBe(92); expect(Object.values(KOKORO_PHONEMES)).not.toContain(49);
});
