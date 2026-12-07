# Third-party notices for PageNarrator v1.0.6

The extension fetches model weights on demand and runs speech processing on the device. It bundles encoded speaker references and the [full third-party notices](extension/public/legal/THIRD_PARTY_NOTICES.txt).

## Replacement count for v1.0.6

Compared with the archived local `releases/pagenarrator-1.0.5.zip`, the
extension's `legal/` directory has **5 files instead of 33**, and the package
writes out **3 third-party license texts**: Apache-2.0, Boson Higgs Audio 2 and
Meta Llama 3, all for the voice models. The 5 files are those 3 texts,
PageNarrator's GPL and `THIRD_PARTY_NOTICES.txt`.
1.0.5 also carried MIT, MPL-2.0, SIL OFL, CC BY 4.0, CC BY-SA 4.0, CC0,
Unicode, IETF stringprep, Foxit/PDFium, Adobe AFM, Adobe BSD-3-Clause and
CMUdict terms; none of those texts is packaged now (the CC0 voice datasets keep
courtesy credits). Outside `legal/`, the only notices left are PageNarrator's
own font notices. Adobe's PDF character data and the English pronunciation
dictionaries are downloaded from their publishers when needed, and the AFM files
only by the font build, so neither the package nor the source archive contains them.
Vite remains a development dependency.

| Material | v1.0.6 result | Effect on retained notices |
| --- | --- | --- |
| Vite browser loading helpers | Replaced by original loader/build adapter; production checks passed | One component notice and one license file removed |
| Ten Foxit font programs (Courier, Times, Symbol, Dingbats) | Replaced by original fonts: the qualified Courier family, a four-style serif fitted to the standard Times widths, and newly drawn Symbol and Dingbats sets. Text, selection geometry and paint positions match the retired fonts for every code; the look differs | Foxit/PDFium notice (`standard_fonts/LICENSE_FOXIT`) removed. Widths and glyph boxes follow Adobe's Core 14 metrics; the AFM files are build inputs only (see the AFM rows below) |
| OCR and English line-verifier numerical implementations | Both binaries use independent PageNarrator numerical code | No retained numerical notice applies to OCR |
| Four Liberation Sans fonts | Replaced by an original 667-character fallback family (Latin, Greek, Cyrillic, symbols, box drawing) fitted to the Helvetica metrics. Positions match for every WinAnsi and MacRoman code the engine can map; the look differs (slab serif) | SIL OFL notice (`standard_fonts/LICENSE_LIBERATION`) removed |
| Kokoro speech numerics (CPU WebAssembly and WebGPU shaders) | Replaced by original series/identity math and tensor loops with no ONNX Runtime/MLAS or Eigen code or coefficients; layer normalization and some row sums keep ONNX Runtime's addition order for matching results ([provenance audit](docs/speech-numerics-provenance-audit.md)). Audio is not bit-identical to the previous engine: CPU q8 and WebGPU pass the frozen ASR gate on all six cases and the CPU runtime/arena A/B on three voices | `legal/ONNX-Runtime-MIT.txt` and `legal/Eigen-MPL-2.0.txt` removed |
| Font Awesome and MarVoSym PDF symbol metadata | Replaced by an original rule over font and glyph names; no upstream metadata retained | Font Awesome MIT, MarVoSym OFL and the PDF symbols notice removed |
| Times-Roman regular candidate | Failed metric/layout compatibility; superseded by the four-style serif in the Foxit row above | None of its own |
| OCR models (PaddleOCR UVDoc, PP-OCRv6 detector and recognizer; Tesseract English LSTM data) | Replaced by four original models trained from scratch on synthetic pages: 0.58% word error on 24 generated pages through the real pipeline against 0.73% before. Real photographs and scans were not available to test | Apache-2.0 model and learned-data notices removed, with `english-lstm-COPYING.txt` and `english-lstm-LICENSE.txt` |
| Unicode 3.2 normalization and IETF stringprep tables (PDF passwords) | Replaced by original mapping code on the browser's own Unicode normalization; equal to an independent Unicode 3.2 oracle on every accepted password except six later-corrected CJK compatibility ideographs | Unicode and IETF stringprep notices removed |
| Four packaged Helvetica AFM files | Removed: the original fallback fonts carry all 315 Adobe advances per style and supply them directly; the AFMs are build inputs only | AFM data files no longer packaged |
| CGATS001Compat CMYK ICC profile (CC0) | Replaced by an original profile generated from PageNarrator's own press model; CMYK colours differ by about 16/255 per channel on average | CC0 statement removed |
| Adobe CMaps, CID-to-Unicode maps and glyph list | Original rules name every glyph of the PDF built-in encodings, accented Latin and Greek (825 of Adobe's names identical, 34 deliberately different). A CMap, CID-to-Unicode map or other glyph name is downloaded from Adobe's GitHub repository at a pinned, hash-checked commit only when a PDF needs it, then cached. Offline, such PDFs need one connection first | `Adobe-BSD-3-Clause-LICENSE.txt` removed |
| CMUdict and ipa-dict UK pronunciation records | Downloaded from GitHub at pinned, hash-checked commits during Kokoro's first-use download and compiled in the browser into the same table as before; pronunciations unchanged | `CMUdict-LICENSE.txt` and `Pronunciation-DATA-NOTICE.txt` removed; no GPL-3.0-only data in the package |
| Adobe Core 14 AFM files | Removed from the repository and source archive; the font build fetches them at pinned hashes and regenerates every font byte for byte | AFM permission no longer distributed anywhere |
| OmniVoice duration estimate (script weights, one-second reference, short-text boost) | Replaced by an original estimate fitted to the speech timing of 24,640 CC0 clips (Common Voice 17, NST, VoxPopuli); every voice takes its pace from its own card or recording | No notice removed: the OmniVoice language table and Kokoro keep Apache-2.0 packaged |
| Microsoft Arial and Segoe UI Symbol subsets in ten acceptance test PDFs (source archive only) | Replaced by fonts drawn from PageNarrator Sans that keep each subset's glyph order, character map and widths; the engine's text, geometry and narration are identical on all 19 pages | No Microsoft or Monotype font program, hinting code or notice in the source archive |
| Kokoro tokenizer test fixtures | Removed from the repository and source archive; tests rebuild the data from PageNarrator's phoneme table and check it against the pinned download | No Kokoro model file in the source archive |
| Sidon noise cleanup (on-demand MIT models) | Replaced by original spectral noise reduction: no model, no 493 MB download and no WebGPU requirement. It removes steady noise and rumble, not music or other voices | `Sidon-NOTICE.txt`, `Sidon-MIT.txt` and `Descript-Audio-Codec-MIT.txt` removed |
| OmniVoice voices from attribution and share-alike datasets | 277 voices retired: LibriTTS-R, FLEURS, Multilingual LibriSpeech, Samrómur, SpiCE (CC BY 4.0), JVNV (CC BY-SA 4.0), AISHELL-3 (Apache-2.0). 63 voices designed by OmniVoice without a recording replace them where a language would otherwise be empty or thin (English, Icelandic, Slovak, Hebrew). 617 voices remain in 32 languages; saved choices of a retired voice fall back to another voice of the same language and type | `CC-BY-4.0.txt`, `CC-BY-SA-4.0.txt` and seven dataset notices removed |
| CC0 voice datasets (Common Voice, NST) | Retained; CC0 requires no notice | Three notice files folded into courtesy credits in `THIRD_PARTY_NOTICES.txt` |

OmniVoice and Kokoro model terms and the OmniVoice codec terms remain in force. Unqualified development
candidates do not count as removals. Historical archives and their notices
remain unchanged. See the [replacement record](docs/third-party-replacement.md),
[qualified Courier result](docs/original-courier.md) and
[rejected Times result](docs/original-times-roman.md).

## Voice model notices

| Model or component | Source | License and notices |
| --- | --- | --- |
| Kokoro-82M v1.0 and English voice styles | [hexgrad model](https://huggingface.co/hexgrad/Kokoro-82M) · [ONNX export used by PageNarrator](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231) | [Apache-2.0](extension/public/legal/Apache-2.0.txt). Preserve the upstream license and [training-source credits](https://huggingface.co/hexgrad/Kokoro-82M#creative-commons-attribution) for Koniwa and SIWIS. [Selected voice IDs](docs/third-party-voice-licenses.md#runtime-ready-catalog). |
| OmniVoice for narration and personal voices | [k2-fsa model](https://huggingface.co/k2-fsa/OmniVoice) · [MarkShark2 ONNX export used by PageNarrator](https://huggingface.co/MarkShark2/omnivoice-onnx-kv-b1-fp16/tree/0111dd42766f32e6ebb91434ded76f0e697d834a) | Pretrained weights are [CC BY-NC](https://huggingface.co/k2-fsa/OmniVoice#license), including the converted weights. Commercial use requires separate permission. The upstream source code is [Apache-2.0](https://github.com/k2-fsa/OmniVoice/blob/master/LICENSE). Credit k2-fsa and Xiaomi Corp. for OmniVoice and MarkShark2 for the export. [Maintainer clarification](https://huggingface.co/k2-fsa/OmniVoice/discussions/37). |
| Higgs Audio 2 encoder and decoder used by OmniVoice | [Upstream audio tokenizer](https://huggingface.co/k2-fsa/OmniVoice/tree/main/audio_tokenizer) | [Boson Higgs Audio 2 Community License](extension/public/legal/Boson-Higgs-Audio-2-LICENSE.txt) and [Meta Llama 3 Community License](extension/public/legal/Meta-Llama-3-LICENSE.txt). Preserve both agreements and the required Boson and Meta credits in the [packaged notice](extension/public/legal/THIRD_PARTY_NOTICES.txt). The Boson agreement requires an expanded license above its 100,000 annual active user threshold. |
| NVIDIA NemotronLabs RE-USE for preparing bundled references | [NVIDIA model and license](https://huggingface.co/nvidia/NVIDIA-NemotronLabs-RE-USE/blob/main/LICENSE) | OpenMDW-1.1. The weights were used during reference preparation. The license requires its text and notices when distributing model materials and places no restrictions on model outputs. |

Voice cards derive only from CC0 recordings or from no recording; their courtesy credits are in the [packaged notices](extension/public/legal/THIRD_PARTY_NOTICES.txt).
