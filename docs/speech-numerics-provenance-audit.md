# Speech and OCR numerics provenance audit (v1.0.6)

Date: 2026-12-07. Scope: the numerical code that replaced the ONNX Runtime/MLAS
(MIT) and Eigen (MPL-2.0) material in 1.0.6, so that their notices and license
files could be removed.

## Verdict

No MLAS, Eigen or ONNX Runtime Web code or fitted coefficients remain. Every
line that carried their material in 1.0.5 is gone. Several arithmetic orders
are still shared, kept so results match ONNX Runtime. These are methods, not
copied text, and are listed below. The shipped notice says so. This is an
engineering audit, not legal advice or a clean-room certification: the same
developer wrote the old and new code.

## Inputs

- **New code** (33 files, 3,273 lines). `engines/native/` kokoro-engine.cpp,
  kokoro-parallel.cpp, engine.cpp, kernels.cpp, ocr-independent-engine.cpp,
  original-speech-{fma,transpose}.h, speech-arithmetic.h,
  speech-independent-{constants,math,operators}.h and
  speech-tensor-kernels.cpp. Also the `src/engines/kokoro-*.js` shaders,
  wasm-ocr-*.js, ocr-worker-runtime.js and the build scripts that generate
  constants and binaries. An unused softmax candidate was audited too, then
  removed before release.
- **Retired code** (18 files at f997850, the last commit with the notices).
  These include kokoro-engine.cpp and ocr-engine.cpp, both of which were
  marked MPL-2.0 OR GPL-3.0 for their Eigen adaptations.
- **Upstream sources.**
  - MLAS from ONNX Runtime v1.31.1: `onnxruntime/core/mlas`, 285 files.
  - Eigen 1d8b82b0740839c0de7f1242a3585e3390ff5f33:
    `Core/arch/{Default,SSE}`, GenericPacketMath.h and MathFunctions*.h.
  - ONNX Runtime Web v1.31.1: `ort.all.mjs`.

## Method

1. Exact token runs of at least 12 tokens between new code and every reference.
2. Normalized runs of at least 40 tokens, with identifiers and numbers masked.
   This finds renamed copies.
3. Numeric literals in new code that also occur in a reference, each classified
   as a mathematical value or a fitted value.
4. Comment phrases of 7 or more words shared with any reference.
5. For each retired file, which of its lines still occur in new code. Each line
   that carried upstream material was then reviewed by hand.
6. Algorithms the old notice credited upstream were compared with their MLAS
   or Eigen counterparts by hand. These were layer normalization, activation
   polynomials, softmax, projection blocking, quantized recurrent scale and
   bias, packet reduction order, trigonometric range reduction and arctangent.

The scripts and downloaded sources stay outside the repository.

## Findings

**Text matches against upstream.** These are all trivial:

| Reference | Longest exact run | Longest normalized run | What matched |
| --- | --- | --- | --- |
| ONNX Runtime Web | 27 tokens | 53 tokens | WGSL buffer declarations and a `vec2<f32>` function signature |
| Eigen | none of 12+ | 51 tokens | Table of n! (a mathematical sequence) |
| MLAS | 15 tokens | 47 tokens | Shape of numeric tables, such as factorials and 2/pi digits beside unrelated tables |

**Constants.** None of the fitted values remain:

- Eigen's sin and cos polynomials.
- The pi/2 splits (1.5703125...) and the 12582912 rounding constant.
- The 25966/18838 range thresholds.
- The 0x28be60db 2/pi table.
- The rational arctangent (.112026982...).
- The rational tanh (-2.76076847742355e-16...).

Shared literals are mathematical or published:

- ln2, pi, 1/n!, powers of two and IEEE-754 masks.
- The 2/pi digits, generated from the definition by
  `tooling/scripts/lib/speech-math-constants.mjs`.
- GELU's 0.044715 and sqrt(2/pi), from the published formula.
- The Abramowitz and Stegun 7.1.26 erf coefficients, from the 1964 US
  government handbook.
- The Cody-Waite split of ln2 in `engine.cpp`. That file has not changed
  since 2026-11-04 and was never covered by the old notice.

**Retired files.**

- kokoro-engine.cpp keeps 400 of 486 code lines and ocr-engine.cpp keeps 174
  of 326. Both keep only PageNarrator's own ABI glue, indexing, cumulative
  sum, resize, number reading, FFT geometry and integer operators.
- The Eigen-derived lines are all gone: `packet_trig`, `packet_sine_four`,
  `packet_atan`, the rational `hyperbolic` and the GPU packet reduction.
- The STFT and resize shaders are kept whole. They were PageNarrator's
  original FFT and resize code.
- The 295 shared comment phrases all match retired PageNarrator code. None
  match upstream.

**Arithmetic orders still shared.** These keep CPU layer norm, matmul and
convolution bit-equal to ONNX Runtime:

| Order | Where | Upstream counterpart |
| --- | --- | --- |
| Four-lane row sum `(l0+l2)+(l1+l3)` | `speech-arithmetic.h` | Eigen SSE `predux`. It is also the standard halving reduction of a 4-wide vector |
| Layer norm: mean over 4 double partials, then centered squares over 8 float FMA partials, both folded by halving | `speech-independent-operators.h` `sp_layer_norm` | The two-pass algorithm documented in MLAS `layernorm_kernel_avx2.cpp`. The code expressing it is new |
| Quantized LSTM gate: `acc*(scale_x*scale_w) + acc*(scale_h*scale_r) + (Wb+Rb)`, units in blocks of 8, then 4, then single | `speech-independent-operators.h` `sp_dynamic_lstm` | ONNX DynamicQuantizeLSTM semantics as evaluated by ONNX Runtime and MLAS. The block tail is a generic loop pattern |
| Projection spans of 256 terms in 4-row tiles | `speech-arithmetic.h` | None found (MLAS SGEMM uses a stride of 128) |

Algorithms checked and found different from upstream:

- **Softmax** (`sp_speech_softmax`). It uses the reciprocal-factorial
  exponential, eight strided partial sums folded in adjacent pairs, and one
  multiply by the reciprocal. MLAS's generic kernel uses a single four-lane
  accumulator with a scalar tail.
- **exp, tanh, sigmoid, sin, cos and atan.** Reciprocal-factorial series,
  exponential identities, Maclaurin and Gregory series, with integer 2/pi
  reduction.
- **GPU shaders.** 64-lane tree reductions and double-float pair arithmetic.

## Assessment

Copyright protects expression, not arithmetic methods or the order of a sum
needed to reproduce another program's results. The shared orders above are
short, functional and constrained by compatibility, and they are written in
new code. MPL-2.0 applies to files that contain Covered Software. No Eigen
expression is left in any file, so its file-level terms no longer apply. MIT
requires its notice only with substantial portions of the software, and none
remain. On that basis, removing both notices and license files is supported.
Instead of a license notice, the shipped notice states which addition orders
are shared.

## Limits

- Text and token matching cannot rule out a paraphrase shorter than the
  thresholds. The hand review covered every region that the old notice
  credited.
- Only the pinned upstream revisions were compared.
- The voice models, OmniVoice bridge and other retained material were out of
  scope. Their notices remain in `THIRD_PARTY_NOTICES.txt`.
