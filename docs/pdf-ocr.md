# Scanned PDF reading

The PDF viewer uses local English OCR when a page has no usable text layer. Models ship in the extension. Images and recognized text stay on your device.

Accuracy depends on scan quality, typography, lighting, perspective, and layout. Photographs, curved pages, figures, and dense columns remain difficult. Check the text against the page. Highlight alignment does not prove correct transcription.

## Pipeline

PageNarrator's own ONNX models run through its WebGPU executor or C++ / WebAssembly fallback. A second, separately trained line reader checks bounded source crops. No executable runtime is downloaded.

All four models are original and were trained from scratch on synthetic pages; see [original OCR models](original-ocr-models.md) for how, how they were measured and what was not tested.

| Module in `src/lib/` | Job |
| --- | --- |
| `pdf-ocr.js` | Render regions and own resources. |
| `pdf-ocr-detector.js` | Locate text lines. |
| `pdf-ocr-unwarp.js` | Apply eligible page-unwarp correction. |
| `pdf-ocr-neural-batch.js` | Validate output and decode text. |
| `pdf-ocr-grid.js` | Map geometry to the source page. |
| `pdf-ocr-lines.js` | Order lines and columns. |

The recognizer returns `ocr_labels`, `ocr_scores`, and `ocr_spaces` as `[batch, steps]`. Only blank labels with enough space evidence become spaces; winning letters stay intact. Invalid output uses the fallback. These scores are heuristics, not calibrated confidence.

Fragments join only when size, baseline, and spacing support one word. Explicit spaces, normal gaps, raised letters, and separate lines stay distinct. Native and OCR text keep source geometry for selection and highlights; word boxes are estimates.

Automatic reading can skip compact symbolic numeric matrices. Nearby prose remains, and explicit selection still includes skipped cells.

## Models and checks

`extension/public/assets/ocr/models.json` records each model's hash, purpose and training script. `tooling/scripts/pin-ocr-models.mjs` rewrites that record and the runtime pins after a model changes. Private test documents and browser profiles stay out of packages.

Run `npm run test:pdf` and the packaged `tests/e2e/pdf-ocr.e2e.js` journeys. `tests/pdf/native-ocr.test.js` checks native preprocessing. Browser tests cover recognition, order, word geometry, selection, zoom, and rerendering. They do not qualify unseen documents, pronunciation, or physical hardware.

## Fixture provenance

`tests/fixtures/ocr/` contains GPL-3.0-or-later authored controls and owned UI captures. `tooling/scripts/generate-original-ocr-fixtures.mjs` and `tooling/scripts/generate-ocr-stacked-control.mjs` derive expected text and geometry from authored inputs before inference. The `source-word-*` captures have companion geometry and mask records. Model candidate manifests record hashes and licenses.

Private regression inputs stay outside Git and the packages. Set `PN_OCR_PRIVATE_FIXTURE_DIR` only when running those pinned checks. Missing or changed inputs fail. Authored controls cover their own layouts.
