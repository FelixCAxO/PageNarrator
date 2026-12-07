# Voice licenses

PageNarrator 1.0.6 offers ten English voices from the Apache-2.0 [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) model through the Apache-2.0 [ONNX community build](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX). Missing model data downloads from Hugging Face on preparation or first use. Speech runs locally. Cached files work offline. Model weights stay out of the ZIP; runtime code and notices ship with it. Piper and browser/system voices are not offered.

## Experimental OmniVoice

| Component | License |
| --- | --- |
| PageNarrator's original code | [GPL-3.0-or-later](../LICENSE) |
| Upstream OmniVoice source code and adapted reference material | [Apache-2.0](https://github.com/k2-fsa/OmniVoice/blob/master/LICENSE) |
| OmniVoice pretrained weights | [CC BY-NC per k2-fsa's model card](https://huggingface.co/k2-fsa/OmniVoice#license) |
| OmniVoice audio encoder and decoder | [Boson Higgs Audio 2 Community License](../extension/public/legal/Boson-Higgs-Audio-2-LICENSE.txt) and [Meta Llama 3 Community License](../extension/public/legal/Meta-Llama-3-LICENSE.txt) |

The weight terms apply to the ONNX conversion used for narration and voice cloning. Commercial use of the weights requires separate permission from the rights holders. [Model attribution and export revision](../engines/vendor/omnivoice/PROVENANCE.md#model-interface).

### Speaker references

The 617 references across 32 languages carry no dataset license terms. 554 are generated from parents derived from CC0 recordings (Mozilla Common Voice and the NST Swedish, Danish and Norwegian databases), credited as a courtesy in the [packaged notices](../extension/public/legal/THIRD_PARTY_NOTICES.txt). The other 63 (English, Icelandic, Slovak and three Hebrew voices) were designed by OmniVoice from a gender cue with no recording. PageNarrator does not attempt to identify speakers.

In 1.0.6, voices from LibriTTS-R, FLEURS, Multilingual LibriSpeech, Samrómur and SpiCE (CC BY 4.0), JVNV (CC BY-SA 4.0) and AISHELL-3 (Apache-2.0) were retired; their IDs stay registered and saved choices fall back to another voice of the same language and type. `tooling/scripts/replace-omnivoice-licensed-voices.mjs` records the selection, and the card builder now accepts only CC0 recordings.

Each recording-derived card retains dataset attribution, source-audio and encoder hashes, parent-reference identifiers, and generation parameters. Each designed card records its model revision, seed, gender cue and output hash. Original recording filenames and dataset revisions are present only where retained. Historical archive, transcript, and cleanup evidence is not bundled; the notices describe these limits and do not claim a complete audit trail for each original utterance.

OmniVoice's pretrained weights remain noncommercial. The codec terms require an expanded Boson license if the licensee and its affiliates exceeded 100,000 annual active users across their products or services in the preceding calendar year. The package includes the required codec licenses and credits. [Boson agreement](../extension/public/legal/Boson-Higgs-Audio-2-LICENSE.txt) · [Third-party notices](../extension/public/legal/THIRD_PARTY_NOTICES.txt).

## Runtime-ready catalog

| Language | Voice IDs | License |
|---|---|---|
| American English | `af_heart`, `af_aoede`, `af_bella`, `af_kore`, `af_nicole`, `af_sarah`, `am_fenrir`, `am_michael`, `am_puck` | Apache-2.0 |
| British English | `bf_emma` | Apache-2.0 |

These voices are upstream grade C+ or higher and have no per-voice CC BY entry in Kokoro's `VOICES.md`. Retain Kokoro's Apache-2.0 notice and its model-level training-source acknowledgements with redistributed model files.

## Excluded voices

All other Kokoro voice IDs remain excluded from the selector because they are below the current quality floor, ungraded, non-English, or carry separate per-voice attribution requirements. Adding one requires a fresh source, license, and listening review.

The public selected manifest must match `src/tts/voices/voice-registry.js`. The release ZIP includes `legal/Apache-2.0.txt`, `legal/GPL-3.0.txt`, and `legal/THIRD_PARTY_NOTICES.txt`. The voice license test checks the Kokoro voice allowlist, the recorded reference provenance, and the OmniVoice notices.

## Original browser speech implementation and retained data

The app's Kokoro registry loads PageNarrator's own packaged module worker, character tokenizer, English phonemizer and ONNX executor. C++ compiled to WebAssembly provides the q8 CPU backend; original WGSL kernels provide the fp32 WebGPU backend. It does not load eSpeak, Kokoro JS, Transformers or ONNX Runtime execution code. Development-only comparisons may use independently installed upstream packages; those are excluded from the extension and its source companion.

The original normalizer, contextual pronunciation decisions and bounded spelling rules execute PageNarrator code. PageNarrator does not distribute the pronunciation dictionaries: on first Kokoro use the browser downloads CMUdict's US records and ipa-dict's static UK IPA records from GitHub at pinned commits, checks their SHA-256 and compiles them on the device. [The pronunciation data notes](../engines/vendor/pronunciation/README.md) record the sources, revisions and exclusions. The UK records are static eSpeak-generated transcriptions; eSpeak's executable rules, compiled dictionary programs, interpreter and WASM are not used. Exact eSpeak pronunciation parity, including UK variants and every out-of-vocabulary word, is not promised.

PageNarrator's own code is GPL-3.0-or-later. The downloaded dictionaries keep their publishers' terms (CMU permissive, GPL-3.0) and are not part of the package. Kokoro model weights, tokenizer vocabulary and voice styles retain Apache-2.0 and their original acknowledgements.

Only immutable, size- and SHA-256-verified model/style bytes enter the persistent cache. The guarded `kokoro-exact-zero-phase-v2` correction creates a separate ephemeral graph with unchanged weights and records both hashes. It applies the [upstream negative-real/exact-zero-imaginary correction](https://github.com/hexgrad/kokoro/blob/93abff8795bfb00f78a14fa5d551198f445067ab/kokoro/custom_stft.py#L135-L139) and PageNarrator's canonical positive-zero phase at a coincident spectral origin. This prevents `atan(0/0)` contamination, preserves every nonzero path and is not full IEEE/Torch signed-zero parity. [Numerical policy and evidence](browser-engine.md#numerical-policy-and-preserved-failures) explains the runtime corrections. See [verification status](release-readiness.md) for results.
