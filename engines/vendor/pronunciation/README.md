# English pronunciation data

PageNarrator does not distribute a pronunciation dictionary. On first Kokoro use the browser downloads two files from their publishers at pinned revisions, checks their size and SHA-256, caches them, and compiles them on the device with `src/tts/kokoro/pronunciation-data.js` (GPL-3.0-or-later):

| Input | Source and terms |
| --- | --- |
| CMUdict US words and phones | `cmudict.dict` at cmusphinx/cmudict `74790861f652b15e4ac49015a90074ad62a27690`, under Carnegie Mellon University's permissive license |
| UK IPA records | `data/en_UK.txt` at open-dict-data/ipa-dict `43c3570eb3553bdd19fccd2bd0091534889af023`, GPL-3.0; credits to ipacards, Melissa Boiko, with eSpeak-generated transcriptions |

Kokoro's `tokenizer.json` and `tokenizer_config.json` are not committed either. The browser downloads them with the model, and tests use `tests/helpers/kokoro-tokenizer-data.js`, which rebuilds both from `src/tts/kokoro/phoneme-vocabulary.js`. `tests/global-setup.js` fetches the pinned files into `.cache/kokoro`, and `tests/tts/browser-kokoro-tokenizer.test.js` checks the rebuilt data equals them.

The pins live in `PRONUNCIATION_SOURCES`. The compiled table is byte-identical to the one 1.0.5 shipped (SHA-256 `76413b78…`).

- `node tooling/scripts/build-pronunciation-data.mjs` downloads missing pinned inputs into `.cache/pronunciation`, compiles them, fails if the table differs from the qualified one, and writes `pronunciations.bin` and `excluded.json` there for tests and probes. The test setup runs it when the cache is missing.
- `node tooling/scripts/build-browser-phonemizer.mjs --check` verifies the source and WASM. Rebuild with Zig 0.17.0 set through `PN_ZIG`.
- `node tooling/scripts/probe-english-pronunciation.mjs --regression` checks native lookups against the downloaded records. [Acceptance classifications](acceptance-classifications.json) explain four UK final-vowel differences while preserving their strict test outcomes.

Lookup uses contextual overrides, the dialect lexicon, known stems and compounds, then bounded spelling rules. See [release verification](../../../docs/release-readiness.md) for listening and hardware coverage.
