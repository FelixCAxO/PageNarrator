# Original CPU transposed convolution

The original coordinate kernel in `engines/native/original-speech-transpose.h`
processes two output channels and eight positions together. It reuses input
loads and validates accelerated IEEE fused arithmetic once per operation. It
preserves rounding-segment and overlap-add order. It uses first-party FMA code
from immutable `independent-speech-06`, excluding that header's projection and
reduction schedules. No fitted approximation constants enter this new kernel.

The final standalone candidate is `artifacts/third-party/original-transpose-02`.
The full candidate `original-transpose-speech-02` replaces only this operation
over the previous installed implementation. Its source still contains the other retained
numerical material and the compatibility rounding policy. The old transpose
symbol is renamed in the development entry point; the replacement gets the
actual native export. This controlled overlay is not a complete provider-source
replacement or authorization to remove Microsoft/MLAS or Eigen notices.

V1.0.6 compiles this kernel through
`engines/native/original-transpose-entry.cpp`. The legacy numerical translation
units stay byte-identical, preserving concurrent extraction inputs. The shared
build redirects exactly one include in a temporary translation unit, checks its
expected input, and pins both build recipes and all their source dependencies.
The installed serial/shared binaries reproduce the final tested candidate
byte for byte: respectively 70,446 bytes with no imports and 73,675 bytes with
only the platform memory import. Their SHA-256 values are
`478ed5043ac936f326d4a1a89e965faf10c918798712a3b2e025348a75f0a56b`
and `8c4da531953c52f31687c7e9c2bc5cb0a7d2287e4e62a131f12da8c62d86cd8c`.
The four previous native files remain in
`artifacts/third-party/original-transpose-baseline-20261113`.

Models, styles, dictionaries, other voice material, concurrent development work
and historical archives remain unchanged. Generated candidate directories are
exclusive and retain source/binary/manifest hashes. The dedicated candidate kind
declares that other numerical material is retained; the diagnostic reader
rejects unknown kinds or missing inventory.

## Numerical and performance evidence

- Six standalone configurations match installed output and captured replay
  exactly, in accelerated and forced-software FMA builds. Cases cover batches,
  groups, channel/vector/tile tails, stride, dilation, asymmetric padding, bias
  and fused ReLU; all arena objects are released. Six golden output hashes were
  frozen from the previous installed binary before activation; standalone tests
  continue checking those hashes after the installed implementation changes.
- All three real Hello-graph transposed-convolution captures match byte for
  byte. The final warmed counterbalanced kernel-only benchmark records 72.68%,
  74.28% and 85.32% lower median process CPU time, with lower wall time in each
  shape, on the observed host. Each arm has eight timing samples. The first
  trial's third shape failed because short batches produced zero CPU-time
  samples; that failure remains. The second trial uses longer common batches
  and passes the unchanged validity/speed rules. The pre-review candidate and
  both its trials remain preserved; the final fixed candidate's separate
  `original-transpose-02/benchmark.json` also passes those rules.
- The full serial/shared speech candidate passes all 140 unchanged exact
  numerical tests. The test selectors come from concurrent development; their
  expectations are unchanged.
- Full-model q8 A/B passes all three controls: Heart selection, Michael
  technical and Emma numbers. All 27 warmup/timed PCM pairs are byte-identical.
  Median runtime ratios are 0.8751, 0.8838 and 0.8811; sampled p95 ratios are
  0.8475, 0.8879 and 0.8898. Arena sizes match and cleanup retains no buffers
  or tensors. These are eight timed samples per arm per control on the observed
  host, under the measurement lock, using identical model/style/token/graph
  bytes. `original-transpose-speech-02/cpu-q8/report.json` remains explicitly
  local validation, not complete release qualification.
- Fresh kernel review found an unsafe FMA capability-cache publication in shared
  memory. Commit `a05eb29` fixes it with acquire/release atomics and publishes
  only completed verdicts. A concurrent shared-WASM regression reproduces the
  old failure and passes with the fix. All final `02` measurements and binaries
  include that fix. Earlier `01` evidence is retained and superseded.

## Local integration verification

The installed-code suite passes 45,859 tests with four skipped. Native artifact
checks, lint, both type checks, the actual Vite/CRX build and final package scan
pass. Both `dist/native/` WASM files equal the final tested candidate bytes.
These results are recorded in `.cache/original-transpose-integration-checks.log`
and `.cache/original-transpose-installed-tests.json`.

Fresh read-only integration review found that the expanded source inventory
broke the still-documented speech-candidate builder. A real build regression
reproduced the failure, then passed after the builder accepted only the known
entry/header/recipe additions and reused the canonical entry. All seven focused
tests pass, including both rebuilt candidate binaries matching installed bytes.
RED/GREEN logs are preserved under
`.cache/original-transpose-integration-reproduction-{red,green}.log`.
The review has no remaining integration findings. Its deferred kernel review,
physical hardware, GPU/listening qualification and unrelated concurrent work
remain outside that verdict; no deferred qualification is counted as passing.

Seven packaged browser checks pass: extension/PDF startup, popup/content-script
reading and controls, and a real document-free module worker. Two additional
real q8 CPU narration journeys pass using the actual built extension: all 12
article chunks and all four PDF chunks play without synthesis failures or voice
fallback. Maximum observed media-clock gaps are 15.23 ms and 13.35 ms; both
unchanged 500 ms assertions pass. Logs and output directories are
`.cache/original-transpose-browser-{checks,runner}.log` and
`artifacts/third-party/original-transpose-browser-20261113`.

The final LF-normalized source rebuild still produces the exact tested WASM
bytes. Source/recipe checks, 12 focused tests (including shared-cache publication
and candidate reconstruction), lint, the final production build and package scan
pass again; `.cache/original-transpose-final-checks.log` records that run. This
ensures source digests use the repository's checkout line-ending policy.

These controls do not establish fresh holdout, physical weak-hardware, WebGPU,
four-worker throughput or listening qualification. This is not a new release.
No additional notice
has been removed. The original softmax candidate's mathematical improvement,
46 exact regression failures and three failed CPU controls remain separate
evidence; this convolution work does not turn those failures into passes.

## Reproduction

```text
node tooling/scripts/build-original-transpose.mjs --output artifacts/third-party/NEW_STANDALONE
node tooling/scripts/benchmarks/original-transpose.mjs --fixtures artifacts/third-party/original-transpose-capture-01/manifest.json --candidate artifacts/third-party/NEW_STANDALONE/transpose.wasm --output artifacts/third-party/NEW_STANDALONE/benchmark.json
```

Use Node 26.12.1 and Zig 0.17.0 (`PN_ZIG` may select it). Add `--software-fma`
to the standalone build to exercise the original software fallback. All output
directories/files must be new. Captures and model data stay outside release
packages. Full-model A/B uses the same eight-sample, exact-PCM, runtime and arena
conditions as the softmax driver; it pins both the shared driver and entry point.
The A/B driver requires the baseline binary recorded by the candidate manifest.
Existing `02` reports compare against the preserved pre-installation baseline;
running the old candidate against the newly installed binary is rejected. A new
candidate built today compares against today's baseline and does not recreate
the historical speed comparison. The installed build is reproduced with
`build-kokoro-engine.mjs` followed by `build-kokoro-parallel.mjs`; both support
`--check` for source/recipe/binary verification.
