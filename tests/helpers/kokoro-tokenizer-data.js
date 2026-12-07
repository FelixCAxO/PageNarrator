// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// The pinned Kokoro tokenizer files, rebuilt from PageNarrator's phoneme table so tests need no committed model data.
// tests/tts/browser-kokoro-tokenizer.test.js checks they equal the downloaded files.
import { KOKORO_PHONEMES } from '../../src/tts/kokoro/phoneme-vocabulary.js';

const boundary = { SpecialToken: { id: '$', type_id: 0 } };

export const kokoroTokenizerJson = Object.freeze({
  version: '1.0', truncation: null, padding: null, added_tokens: [],
  normalizer: { type: 'Replace', pattern: { Regex: `[^${Object.keys(KOKORO_PHONEMES).join('')}]` }, content: '' },
  pre_tokenizer: { type: 'Split', pattern: { Regex: '' }, behavior: 'Isolated', invert: false },
  post_processor: { type: 'TemplateProcessing', single: [boundary, { Sequence: { id: 'A', type_id: 0 } }, boundary],
    special_tokens: { $: { id: '$', ids: [0], tokens: ['$'] } } },
  decoder: null,
  model: { vocab: { ...KOKORO_PHONEMES } },
});

export const kokoroTokenizerConfig = Object.freeze({ model_max_length: 512, pad_token: '$', tokenizer_class: 'PreTrainedTokenizer', unk_token: '$' });
