# Original OCR models

Scanned-PDF reading now runs entirely on PageNarrator's own models. The three
PaddleOCR models (UVDoc, PP-OCRv6 tiny detector, PP-OCRv6 small recognizer),
the Tesseract English LSTM data and the code that only existed to run that
data are removed, together with their Apache-2.0 notices.

## The models

| File in `assets/ocr/` | Size | Role | Trainer |
| --- | ---: | --- | --- |
| `page-unwarp.onnx` | 7.0 MB | Predicts a 45 x 31 sampling grid that flattens a photographed or curled page | `tooling/ocr-training/unwarp.py` |
| `line-detector.onnx` | 4.3 MB | Marks the x-height band of each text line | `tooling/ocr-training/detector.py` |
| `line-recognizer.onnx` | 13.7 MB | Reads one line: convolution-only CTC model, 110 characters | `tooling/ocr-training/recognizer.py` |
| `line-checker.onnx` | 8.7 MB | Second reader for spacing and punctuation checks: same design, narrower, different seed and run | `tooling/ocr-training/recognizer.py --width 192 --seed 3` |

Together they are 34 MB; the retired set was about 56 MB. They keep the
retired models' input and output conventions, so the pipeline code is
unchanged apart from file names, pins and the second reader's adapter.

## Training data

Everything is synthetic and generated on the fly:

- **Text** is the repository's own prose (`docs/`, `README.md`), plus random
  digit, punctuation and character strings.
- **Fonts** are the fonts installed on the training machine and the original
  PageNarrator fonts. About a fifth of the font families are held out and
  never trained on.
- **Lines** are rendered at varied sizes with blur, noise, JPEG artefacts,
  rotation, slant, heavier and lighter strokes and low resolution.
- **Pages** for the detector and unwarp model are multi-column layouts with
  rules, frames and blocks as distractors. The detector also sees them tilted
  by up to 15 degrees. The unwarp model sees them inside the white border the
  pipeline adds, under random perspective, page curl and smooth displacement,
  or square-on; its target always crops to the page.
- **Grid smoothing.** At inference the unwarp offset is projected onto cubic
  polynomials along each axis (two fixed 31x31 and 45x45 matrices in the
  graph). Real page bends are smooth; the projection removes node-to-node
  ripple that otherwise made lines wobble and cost words.

No pretrained weights, third-party datasets or outputs of the retired models
were used. The retired models were opened only to compare results.

## Measurements

| Check | Original | Retired |
| --- | ---: | ---: |
| Word error, 24 generated pages (12 typefaces, 2 sizes) through the real worker pipeline | 0.58% | 0.73% |
| Median time per page in that run | 4.5 s | 4.2 s |
| Recognizer character error, 1,500 clean lines in held-out fonts | 0.61% | 0.71% |
| Recognizer character error, 1,500 degraded lines in held-out fonts | 0.89% | 1.07% |
| Second reader character error, same clean / degraded lines | 0.95% / 1.21% | n/a |
| Unwarp grid error on 43 synthetic warped pages (uncorrected: 40.5 px) | 2.45 px | n/a |
| Word error, dense page through the WebGPU viewer path: flat / 3 warped (set 1) | 0 / 0 / 0.7 / 0.3% | 0.3 / 0 / 0.7%\* |
| Same, 6 more warped pages from another seed (set 2) | 58 / 0 / 0.7 / 0 / 0 / 6.8% | 23 / 0 / 0 / 0.7 / 0.7 / 0.3% |

\* Set 1's retired figures are for the three pages measured with it at the time.

The weakest case is small text on a page that is both tilted and small in the
frame (set 2, first page): too few lines are found to start unwarping, and
both stacks lose words (58% against 23%). Courier New pages are the weak flat
case for both stacks.

Warped pages: `node tooling/scripts/probe-ocr-warped-pages.mjs make DIR`, then
`python tooling/ocr-training/make_warped_pages.py DIR [SEED]`, then
`node tooling/scripts/probe-ocr-warped-pages.mjs run DIR` (set
`PN_RETAINED_DIR` to score the retired models).

Reproduce:

    python tooling/ocr-training/recognizer.py compare --run RUN --retained DIR
    python tooling/ocr-training/unwarp.py compare --run RUN --retained DIR
    node tooling/scripts/probe-ocr-pages.mjs NEW_REPORT.json [--worker]

## Not verified

- **No real photographs or scans.** The private OCR fixtures are not available
  here, so every number above is on generated images. This is the main risk:
  real paper, lighting, handwriting-adjacent fonts and camera blur may behave
  differently from the synthetic data.
- **The unwarp grid has no like-for-like score.** The retired model uses a
  different cropping convention, so only the page-level word error above
  compares them; real curved pages were not tested.
- **The second reader is less independent than before.** It is a separately
  trained model of the same family, not a different kind of model.
- **English only, 110 characters.** The retired recognizer's alphabet covered
  far more scripts, although the pipeline was only used for English.
- Weak hardware and long documents were not measured.

## Retraining

    python tooling/ocr-training/recognizer.py train --out artifacts/ocr-training/NEW --steps 45000
    python tooling/ocr-training/recognizer.py export --run artifacts/ocr-training/NEW
    node tooling/scripts/build-original-ocr-model.mjs artifacts/ocr-training/NEW recognizer OUT.onnx
    node tooling/scripts/pin-ocr-models.mjs

Training needs Python with PyTorch and a GPU (about 75 minutes for the
recognizer on the machine used). The detector and unwarp model follow the
same train, export, build and pin steps with their own scripts.
