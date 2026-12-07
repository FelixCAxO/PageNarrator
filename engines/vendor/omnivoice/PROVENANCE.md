# PageNarrator OmniVoice browser bridge

PageNarrator's bridge is
`src/tts/omnivoice/runtime.js`, licensed GPL-3.0-or-later. The former vendored
`MarkShark2/omnivoice-vulkan-bridge` JavaScript has been removed from source and
is neither imported nor included in the extension or Corresponding Source.
No VoiceStudio or VocoLoco application/runtime source is bundled.

## Algorithm reference

The JavaScript implements the inference procedure described
by k2-fsa/OmniVoice, revision `08be0b4ccbac3e13e374e86fbfead4b4cac343e2`:

- `omnivoice/models/omnivoice.py`: style/text token delimiters, conditional and
  unconditional inputs, classifier-free guidance, shifted diffusion schedule,
  greedy class prediction and confidence/Gumbel position selection.
- `omnivoice/models/omnivoice.py` (`_resolve_instruct`): select Chinese style tags and full-width comma separators for text containing Han characters, otherwise English tags and comma-space separators.
- `docs/languages.md`: all 646 language IDs, names and ISO 639-3 aliases, bundled in
  `src/tts/omnivoice/languages.js`.
- License: Apache-2.0; Copyright 2026 Xiaomi Corp. (author: Han Zhu).
- Source: https://github.com/k2-fsa/OmniVoice/tree/08be0b4ccbac3e13e374e86fbfead4b4cac343e2

The earlier runtime was inspected during integration. No audited
clean-room process is claimed.

The target length is not adapted. Since 2026-11-18 `src/tts/omnivoice/duration.js` holds PageNarrator's own
estimate, fitted to CC0 recordings ([OmniVoice duration](../../../docs/omnivoice-duration.md)); the upstream
script weights, one-second reference and short-text boost it replaced remain only in git history.
The licensed reference's attribution is retained in the new runtime header,
this provenance file, and the packaged third-party notices.

Continuous narration uses 617 generated speaker references across 32 languages. OmniVoice generated each card from a fixed parent reference derived from a CC0 recording, or designed it from a gender cue with no recording; the catalog retains the generated codec tokens directly. Card metadata records the parent reference hash (when there is one), generation settings and token hash, with CC0 credits retained in the metadata and packaged notices. See [cards and scores](../../../docs/omnivoice-fixed-voices.md#cards-and-scores). Playback always resolves the selected preset from `speaker-data.js`, within the selected language, independent of document text, position, worker lifetime or retry sampling seed. Changing language selects its own fixed reference set. The reference-audio mask includes the fixed prompt, while unconditional input and audio decoding contain only new target tokens. Prompt tokens are never modified or decoded as part of the new output. The per-preset playback index retains the selected seed, refinement step count, conditioning cue, guidance scale, speed and optional pronunciation variant; references without overrides retain the documented defaults. Personal voice import decodes a local file to 24 kHz mono, pads to a 1920-sample boundary, and encodes the reference once in a dedicated worker. The personal preset stores the transcript, reference codes, language and hash locally. It reuses the same synthesis path as a built-in reference. A conservative signal check rejects non-finite samples, constant output, severe clipping and obvious broadband static before playback. On failure the worker reloads and retries once with the next sampling seed and the same explicit speaker ID/reference. Further sections return to the selected sampling seed. `voiceRecovery` records selected and retry seeds; failure after one retry stops reading. Signal checks do not qualify pronunciation, naturalness, cross-device identity or overall language quality. Native listening remains separate from ASR, DNSMOS and WavLM screening.

Browser choices: expose all 646 languages from the pinned upstream language catalog; take each target length
from the selected voice's own card or recording with the fitted estimate, deterministic seeded position noise,
and full bidirectional sequence recomputation on every diffusion pass. All KV
slots are overwritten each pass; prefix states are not reused between steps.
The main speech graph and neural audio decoder use PageNarrator's original
ONNX reader and WebGPU/WGSL kernels. Tokenization uses PageNarrator's original
byte-pair encoder and the pinned tokenizer data.
Confidence scoring runs in JavaScript. Sections over 2048 combined text/audio
positions fail explicitly. The reader's existing chunking remains in use.
Sessions and tensors are released after in-flight inference settles on stop,
failure or disposal. Inference runs in a dedicated module worker; disposal
terminates that worker to free its inference memory before the next read.
Local synthesis uses the bundled encoded voice references. No remote executable
scripts, ASR, or remote PCM/text upload are implemented.

## Model interface

The pretrained model is OmniVoice by k2-fsa and Xiaomi Corp. ([Han Zhu et al.](https://arxiv.org/abs/2604.00688)). The [original publisher's model card](https://huggingface.co/k2-fsa/OmniVoice#license) specifies CC BY-NC for the weights, with no version given. Apache-2.0 applies to the upstream source code.

PageNarrator downloads [MarkShark2's fp16 B=1 KV ONNX conversion](https://huggingface.co/MarkShark2/omnivoice-onnx-kv-b1-fp16/tree/0111dd42766f32e6ebb91434ded76f0e697d834a) at revision `0111dd42766f32e6ebb91434ded76f0e697d834a`. The export carries an Apache-2.0 metadata tag. The pretrained OmniVoice weights retain the publisher's noncommercial terms through conversion and browser graph changes. The model is fetched on demand and kept outside the extension and source ZIPs.

The pinned ONNX graphs were inspected directly to determine their public
tensor names, data types and dimensions. The main graph takes int64
`input_ids [1,8,L]`, bool `audio_mask [1,L]`, bool `attention_mask [1,1,L,L]`,
int64 `position_ids` and `target_positions [1,L]`, and 28 key/value pairs of
float16 `[1,8,L,128]`. It returns float16 `audio_logits [1,8,L,1025]`.
The decoder maps int64 `audio_codes [1,8,T]` to float32
`audio_values [1,1,samples]` at 24 kHz. Real decoding produces 960 samples per
code frame (25 Hz). The bundle's `frame_rate: 75` metadata is inconsistent with
its decoder; duration estimation follows the actual 25-Hz decoder.
The vocabulary's MASK class is 1024 and is never decoded as an audio code.

Microsoft ONNX Runtime Web `1.31.1`, MIT, remains an
isolated development comparator. Its executable assets are not packaged.
Model weights, tokenizer, revisions and the seven-file browser cache are unchanged.
Before main-model session creation, `rmsnorm-correction.js` verifies the exact
original graph and restores all 113 RMSNorm chains to the float32 arithmetic
specified by [Transformers v5.3.0 Qwen3RMSNorm](https://github.com/huggingface/transformers/blob/v5.3.0/src/transformers/models/qwen3/modeling_qwen3.py#L54-L59).
The pinned OmniVoice reference requires Transformers 5.3.0 or newer. The derived
graph SHA-256 is `4ace0df24c6b611fd19f47bc5c44b482ef0e20acd868d81e4f2a2f24f807a0e0`.
Variance, inverse scale and normalization remain float32 until the existing
half cast; learned-weight multiplication remains half. No learned weights,
public inputs/outputs or unrelated operations change in this normalization stage, and only the original
hash-verified graph enters CacheStorage. Runtime diagnostics record both hashes.

The main playback runtime also applies an exact-hash-guarded output
projection. `prepareOmniVoiceGraph` combines the playback transforms in one parse/write
pass and adds an internal int64 `pn_audio_start [1]`
feed, slices the final normalized hidden states from that position, and sends
only generated audio rows through the unchanged final learned projection,
reshape and transpose. Full attention, positional inputs and KV outputs remain
unchanged on every diffusion pass. Conditional and unconditional logits both
return `[1,8,T,1025]`, so sampling no longer skips a conditional prefix. Learned
weights, sampling arithmetic, random draws and diffusion steps stay unchanged.
The normalization-plus-projection graph SHA-256 is
`d4de7933bfa728c1724c03778c65eacffce3f93dcd7b26b110b2c5314be38258`.
Playback additionally keeps the eight key/value heads compact instead of
materializing their twofold repetition for sixteen query heads. Metadata
reshapes expose a separate group dimension to the existing batched MatMul
broadcasting, and restore the original interfaces around attention's unchanged
scaling, masking and softmax. Dot-product order, full bidirectional attention,
learned tensors and public KV outputs remain unchanged. The final derived
playback graph SHA-256 is
`8deaf4fa4d77c8147711fda95f763b76b9d6259b93be127df95c99af896b8afb`;
runtime diagnostics retain the original, normalization-stage and final hashes.
The main-model development probe uses the same correction on both paths and
independently promotes 253 reference MatMul operations to float32 accumulation,
then rounds their outputs back to half, matching PageNarrator's accumulation
policy. `--unmodified-model` preserves the unmodified-model experiment.
The original executable tokenizer, main-graph and audio-decoder replacements are described
in [browser-engine.md](../../../docs/browser-engine.md), including independent
token and waveform comparisons. PageNarrator's runtime code is GPL-3.0-or-later.

The optional import model is `omnivoice-encoder-fixed.onnx` from the same pinned revision. Its length is 654,406,661 bytes and its SHA-256 is `e6b492911cdec14af947bddc6723a866595641e5c240c7df76619ac22ee39ad0`. The browser verifies bounded chunks before use. The graph executor orders the two forward dependencies in this export and runs the existing weights with local WebGPU implementations of Ceil, Elu, and InstanceNormalization. One prepared Swedish sample produced the same 1,680 audio codes in native CPU ONNX Runtime and Chromium WebGPU.

## Checks

`tests/tts/omnivoice-runtime.test.js` covers reference duration fixtures, schedule
coverage, CFG/prefix/MASK handling, fp16 conversion, complete decoding,
hardware/configuration rejection, partial-load cleanup, retry, overlap,
cancellation, inference errors and tensor/session ownership.
`tests/e2e/omnivoice-read.e2e.js` exercises real Kokoro and OmniVoice extension
playback, sliders, native WebGPU submissions and cached offline restart.
Human listening and weak-device performance are separate acceptance checks.
