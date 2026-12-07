# Independent material replacement

The approved roadmap starts with Vite's shipped browser helpers, then independent
OCR numerics, original PDF fallback fonts, and independently trained OCR models.
Each production replacement must preserve existing capabilities and pass its
quality and resource gates before its third-party material or notices are removed.

OmniVoice, Kokoro, pronunciation dictionaries and codecs are excluded. Sidon and
the non-CC0 speaker references were replaced on 2026-11-17 (see the table below).
Development tools may remain. Compatibility tables remain unless a complete
independent equivalent is demonstrated. Historical releases and their notices
are unchanged.

## Speech numerics replaced in v1.0.6

The Kokoro speech kernels are now PageNarrator's own implementation on both
backends, and the ONNX Runtime/MLAS (MIT) and Eigen (MPL-2.0) notices and
license files are removed. See [independent speech numerics](independent-speech-numerics.md)
for the design, the acceptance evidence and what was not verified, and the
[provenance audit](speech-numerics-provenance-audit.md) for what the new code
still shares with upstream (addition orders only). The gate
is equivalent audio, not bit-identical audio: output differs from the previous
engine at float32 rounding level per operator, which the quantized model turns
into a different but equally intelligible waveform. Voice models, styles,
dictionaries and graph corrections are unchanged. This ships in 1.0.6; the
earlier engine is recoverable from git.

## What still carries a third-party licence, and why

| Material | Licence | Replaceable with own code? |
| --- | --- | --- |
| Six Foxit fonts (four serif, Symbol, Dingbats) | was PDFium BSD-style | **Replaced 2026-11-13** after the user approved importing Adobe's Times, Symbol and Dingbats metrics and accepted a different look. See [original standard fonts](original-standard-fonts.md): identical text, selection geometry and paint positions for every code in 14 font/encoding combinations; Euro follows Adobe's width. The Foxit notice is removed. Appearance has no reading qualification. |
| Four Liberation Sans fonts | was SIL OFL 1.1 | **Replaced 2026-11-14** on the user's decision. An original 667-character family covers the same repertoire except one private-use code. See [original standard fonts](original-standard-fonts.md). The Liberation notice is removed; appearance has no reading qualification. |
| Adobe Core 14 AFM files | Adobe | Replaced 2026-11-16 in the package: the original fallback fonts carry all 315 Adobe advances per style (11 symbols, three caron letters and the comma accent were refitted), so the engine reads widths from the font. **Removed from the repository and source archive 2026-11-17** on the owner's decision: `tooling/scripts/lib/adobe-core14.mjs` fetches the ten AFMs into `.cache/adobe-core14` at the hashes in `tooling/metrics/adobe-core14/SOURCE.json` when the fonts are rebuilt, and the permission goes with them. `build-original-standard-fonts.mjs --check` regenerates every font byte for byte from the fetched files. Tests that compare fonts with the AFMs skip when they are not cached. |
| CGATS001Compat ICC profile (CMYK conversion) | CC0 1.0 | **Replaced 2026-11-16.** `tooling/scripts/build-original-cmyk-profile.mjs` writes `PageNarratorCMYK.icc` from an original Yule-Nielsen-modified Neugebauer press model (16 overprint colours, n = 2, media-relative with black-point scaling), with no profile as input. CMYK colours differ: about 16/255 per channel on average, up to 62, mostly lighter midtones. |
| CMaps, CID-to-Unicode maps, glyph list | Adobe BSD-3-Clause | No independent equivalent (checked 2026-11-13 and again 2026-11-17: CID numbering is Adobe's own, and rules reproduce only the Latin core of the glyph list). **Moved out of the package and repository 2026-11-17** on the owner's decision. `src/pdf/glyph-names.js` names glyphs by original rules: the browser's windows-1252 and macintosh decoders for the Latin encodings, Unicode composition for accented Latin and Greek names, and PageNarrator's reading of the Symbol, ZapfDingbats and ligature glyphs in ISO 32000-1 Annex D. All 373 names of the built-in encodings resolve without Adobe data; against Adobe's list, 825 names agree and 34 differ deliberately (Unicode delimiter pieces, ®©™, ȷ and spacing accents instead of private-use codes; Romanian Ț/ț instead of Ţ/ţ). `Delta`, `Omega` and `commaaccent` keep the code points the original fallback fonts select glyphs by, and for every name the fallback fonts carry, the rules land on a glyph with the same advance. When a PDF needs a CMap, a CID-to-Unicode map or one of the other 3,422 glyph names, `src/pdf/adobe-data.js` downloads that single file from Adobe's GitHub repository at a pinned commit, checks its SHA-256 and caches it; a font whose names escaped the rules is rebuilt once the list arrives. TeX math and icon fonts (CMEX, CMSY, CMMI, Latin Modern Math, txfonts/pxfonts math, AMS, Font Awesome, MarVoSym) never trigger the list, because their names are their own scheme. Offline, the viewer says the PDF needs a one-time download of character data (CMaps), or those glyphs lose their text (rare names; an unembedded TrueType font that uses one cannot show its page) until it can connect once. `legal/Adobe-BSD-3-Clause-LICENSE.txt` is removed. |
| Unicode 3.2 and stringprep tables for PDF passwords | Unicode, IETF | Replaced 2026-11-16. A reader only needs the mapping and NFKC steps: the prohibition and bidi checks can only reject, and a password a conforming writer rejected cannot match the document key anyway. Mapping uses a short list of map-to-nothing characters and `\p{Zs}`; NFKC is the browser's. The result equals an independent Python Unicode 3.2 oracle on every password it accepts, except six CJK compatibility ideographs whose mappings Unicode later corrected. |
| Font Awesome and MarVoSym symbol metadata | was MIT, OFL | **Replaced 2026-11-13.** `src/pdf/symbol-fonts.js` now identifies icon glyphs by rule: every Font Awesome glyph whose name is not a standard letter or digit, and every MarVoSym glyph the standard glyph list cannot resolve. The 1,458-entry table, its importer and three notice files are removed. Differences: a named icon's selectable text is U+FFFC instead of Font Awesome's private code point (`uniXXXX` names keep theirs), labels are gone, all Font Awesome versions are covered, and other unresolvable MarVoSym pictograms are now objects too. |
| OCR models (PaddleOCR, Tesseract LSTM data) | was Apache-2.0 | **Replaced 2026-11-15** on the user's decision. See [original OCR models](original-ocr-models.md). Unwarp, detector, recognizer and second reader are original models trained on synthetic data; the Tesseract data and the code that ran it are removed. Not tested on real photographs or scans. |
| Kokoro speech model and voices | Apache-2.0 | No; checked 2026-11-16. An original model needs hours of licensed recorded speech (LibriTTS, VCTK and similar all carry their own terms) and weeks of training; the runtime that executes it is already original. |
| OmniVoice model and Higgs Audio 2 codec | CC BY-NC, Boson and Llama terms | No; checked 2026-11-16. Same reason at a larger scale (multilingual voice cloning); downloaded on demand and outside the release ZIPs. |
| Sidon noise cleanup | was MIT | **Replaced 2026-11-17** by original spectral noise reduction (`src/tts/omnivoice/reference-cleanup.js`: percentile noise estimate, decision-directed Wiener gain, rumble cut). A learned replacement would need licensed noisy/clean pairs; signal processing needs none. It removes steady noise only, needs no WebGPU and no 493 MB download. On three generated voices with white noise 10 dB below speech plus 50 Hz hum, DNSMOS background rose from 1.64–2.09 to 2.95–3.40 and overall from 1.93–2.20 to 2.54–2.84 (clean 3.24–3.43); Whisper transcripts were unchanged. Not compared with Sidon or tested on real microphone noise. Sidon, DAC and w2v-BERT notices removed. |
| Speaker reference recordings | CC0 only (Common Voice, NST); was also CC BY 4.0, CC BY-SA 4.0, Apache-2.0 | Kept by owner decision 2026-11-16, then **partly replaced 2026-11-17** on the owner's decision: the 277 voices from LibriTTS-R, FLEURS, MLS, Samrómur, SpiCE, JVNV and AISHELL-3 are retired, and 63 voices designed from a gender cue with no recording fill English, Icelandic and Slovak (ten per type) and top Hebrew up to three per type. 554 CC0-derived voices stay unchanged. Retired IDs stay registered; saved choices fall back within the language and type. `CC-BY-4.0.txt`, `CC-BY-SA-4.0.txt`, seven dataset notices and the three CC0 notice files are removed; CC0 credits stay in `THIRD_PARTY_NOTICES.txt`. |
| CMUdict and UK pronunciation records | CMU permissive, GPL-3.0 | No independent equivalent (checked 2026-11-16: a letter-to-sound model would have to be trained on them). **Moved out of the package and repository 2026-11-17** on the owner's decision. `src/tts/kokoro/pronunciation-data.js` downloads `cmudict.dict` and ipa-dict `en_UK.txt` from GitHub at pinned commits during Kokoro's first-use download, checks their SHA-256, caches them and compiles them in the browser (about 0.5 s) into a table byte-identical to the one 1.0.5 shipped, so pronunciations are unchanged; the regression probe gives the same 36/40 result. The compiled table is cached under a local key after its SHA-256 is checked, so only the first preparation pays the compile (about 0.4 s and roughly 50 MB of heap: the smallest V8 heap limit under which it succeeds is 57 MB, against 9 MB without compiling and 128 MB before variants stayed strings until the table is written); a damaged cached table is rebuilt from the cached dictionaries. `legal/CMUdict-LICENSE.txt`, `legal/Pronunciation-DATA-NOTICE.txt` and the 6.6 MB `pronunciations.bin` are removed, and the package no longer contains GPL-3.0-only data. |

| Kokoro tokenizer files (`tokenizer.json`, `tokenizer_config.json`) | Apache-2.0 model metadata | Never packaged: the browser downloads them with the model. **Removed from the repository and source archive 2026-11-18**: tests rebuild both from PageNarrator's phoneme table (`tests/helpers/kokoro-tokenizer-data.js`), and a test checks the result equals the pinned files, which `tests/global-setup.js` fetches into `.cache/kokoro`. The phoneme table itself stays in `src/tts/kokoro/phoneme-vocabulary.js`: it is the model's input interface. |
| Arial, Arial Bold and Segoe UI Symbol subsets in the ten acceptance test PDFs | Microsoft document embedding (Monotype copyright, an MIT note for Hebrew layout code) | **Replaced 2026-12-07.** `tooling/scripts/replace-acceptance-fixture-fonts.mjs` rebuilds each embedded subset from PageNarrator Sans outlines with the subset's glyph order, Macintosh cmap and advances, and changes no other PDF object. Engine text items, geometry, inspection and narration are identical on all 19 pages; the Mac-cmap raster control stays pixel-identical against PDF.js. Arabic letters and one private-use code are boxes, so the fixtures no longer look like Arial. See [PDF fixture provenance](pdf-fixture-provenance.md). |
| OmniVoice language table | Apache-2.0 (adapted from k2-fsa/OmniVoice) | No; checked 2026-11-18. The 646 language IDs are the model's prompt interface, and the browser's `Intl.DisplayNames` names only 242 of them, so the English names cannot come from the platform without unnamed languages. The ISO 639-3 aliases could (124 of 125 canonicalize back; `twi` is the exception). Kokoro's Apache-2.0 text stays packaged either way. |
| OmniVoice duration estimate (script weights, one-second reference, short-text boost) | was Apache-2.0 (adapted from k2-fsa/OmniVoice) | **Replaced 2026-11-18.** `src/tts/omnivoice/duration.js` is fitted to the speech spans of 24,640 CC0 clips (Common Voice 17, NST, VoxPopuli), and every voice now takes its pace from its own card or recording. On held-out speakers it predicts same-speaker sentence lengths with 0.201 mean log error against 0.224 for the retired rule. See [OmniVoice duration](omnivoice-duration.md). |

No bundled font, OCR model, cleanup model, voice card, pronunciation
dictionary or character map carries a third-party licence any more. What the
package still carries is the Kokoro and OmniVoice model and codec terms
(Apache-2.0, Boson, Meta Llama 3). Adobe's character data and the pronunciation
dictionaries are downloaded from their publishers when needed, and the AFM
files only by the font build; GitHub (`raw.githubusercontent.com`) is a new
network destination for both.
## Validation of the 2026-11-17 downloads

- **Pins:** with empty caches, all 168 CMaps, both glyph lists, the ten AFMs and both dictionaries downloaded live from the pinned URLs and matched their SHA-256 and the previously committed bytes. From inside the cross-origin-isolated extension origin, live fetches of both dictionaries, a CMap, a CID-to-Unicode map and both glyph lists returned 200 with matching hashes.
- **PDF text A/B:** every page (up to 60 per file) of the 864 distinct PDFs on this machine, including 90 arXiv papers, was extracted with the engine before the change and after it. With Adobe data reachable, 3,427 of 3,429 pages are identical in text, geometry and unmapped-glyph counts; the two others differ only by the intended real characters (© and ⎡⎤ instead of private-use codes). Offline, glyph text is still identical; only the four PDFs that need a CMap fail, with the network message. Before the font-family rule, 49 of these documents would have fetched the glyph list without gaining any text; after it, 4 would (a Dingbats font, txfonts typewriter and STIX text fonts).
- **Probes and lanes:** original PDF corpus 124/124, the summer-2026 lane on the 90 arXiv papers, the CMap, browser, password (8/8, no external requests) and raster (16/16 against PDF.js) probes all pass.
- **Extension e2e:** a CMap PDF shows the offline message on a first offline open, reads correctly once online and reopens offline from the cache with no further request; a Latin glyph-name PDF makes no request while a Cyrillic one fetches the glyph list and reads correctly. Kokoro prepares with downloaded dictionaries, offers Retry when only GitHub is unreachable and then recovers, and after an offline browser restart speaks with no dictionary request.
- **Kokoro:** the lifecycle probe passes all seven CPU and WebGPU phases in real workers: the first load downloads the dictionaries once, the WebGPU load reuses them, both offline restarts make no request, and corrupt-cache recovery re-fetches only the damaged model and voice. The full real-model e2e project (real narration of an article and a PDF, word timing with US and UK voices) passes 8/8, the extension e2e project and the 58 offline corpus flows pass. Compiling the table costs about 0.4 s and roughly 50 MB of heap once (about 120 MB before variants stayed strings); it is then cached.
- **Library acceptance (100 private pages):** one of the 31 library sources (3 pages) has since been deleted from the library drive, and the lane's naturalness gate needs human listening ratings that are not on this machine. With a scratch copy of the gold loader that keeps a missing source in every denominator instead of aborting, the lane's automatic gates ran on the engine before and after these changes: all 100 pages have identical outcomes and transcript hashes; reading order 97/100, narration errors 0, grounding 823/826, word alignment 27,679/27,682, image-only detection 5/5 and both native routing controls pass for both engines, with no unexpected requests. Every shortfall is one of the 3 deleted pages.
- **Real-producer CJK PDFs:** reportlab 4.4.10 wrote Japanese (two faces, plus vertical writing), Simplified Chinese, Traditional Chinese and Korean PDFs with non-embedded CID fonts, predefined Uni*-UCS2 CMaps and no ToUnicode. Both engines extract exactly the source text from all of them, each downloading only its CMap and CID-to-Unicode map; offline each fails with the download message. reportlab's default Traditional Chinese font pairs a CNS1 font with a GB1 CMap; both engines reject that file identically.
- **Speech input:** every sentence of the 2,632 English-text pages from the 864-PDF run (246,668 sentences per dialect, 2.27 million words across US and UK English) was phonemized with the table 1.0.5 bundled and with the table the browser now downloads and compiles. No sentence differs, so Kokoro receives identical input and the downloaded dictionaries cannot change what a listener hears.
- **Translations:** the one new viewer message was added in all 25 locales through the reviewed catalog. Each uses the same download verb and register as that locale's reviewed strings; no native speaker has reviewed them.
- **Naturalness passages (automated, not human):** the gate's rubric scores line-wrap repair, split-word repair, punctuation and structural pauses, and ignores voice timbre. The 49 of its 50 passages whose sources exist (4,380 words) match the lane's transcript hashes and are identical to the previous engine's. Against CMUdict's word list: no unrepaired line-wrap hyphen, one split word ("fo rm" in a math-heavy source, unchanged from 1.0.5), no space before or missing space after punctuation, no unpaused run over 60 words; the eight doubled-punctuation hits are source content ("i.e.,", ellipsis sequences, code).
- **Waived and not run:** the naturalness (human listening) gate is waived for 1.0.6 by the maintainer (2026-11-18, `tooling/config/release-policy.json`); it remains not performed. The 3 library pages whose source was deleted stay unverified, and the unmodified lane stops at that missing file.

## Implementation record

- Baseline: branch starts at f997850, with no uncommitted changes. The previously
  staged attribution work is already committed and remains intact.
- Workspace decision: use branch codex/independent-runtime-material in the
  existing checkout, preserving the user's selected working directory.
- Stage 1: original browser loader and strict build adapter replace Vite's
  polyfill, preload helper and emitted dependency-index helper. The final
  module-graph and post-copy package checks reject upstream helper remnants.
  Vite remains a development dependency.
- Stage 1 verification: 45,729 unit tests passed (4 skipped), six packaged
  popup/PDF browser journeys passed, production build and final package check
  passed. Unit tests cover CSS readiness/concurrency/errors/cancellation, nested
  imports, document-free loading, strict AST expansion and package rejection.
  Existing dynamic/static import build warnings remain unchanged.
- Vite notice removed only after that production verification. Other notices
  remain in place.
- Stage 1 additionally passed a production-build Chromium fixture exercising
  stylesheet-dependent execution, CSS-only chunks, and a real document-free
  module worker.
- Stage 2: both OCR binaries now build from the new OCR-only source. The retained
  shared numerical file, Kokoro sources, shaders and speech binaries are unchanged.
  MLAS/Eigen notices remain for that speech material.
- Stage 2 evidence: the focused numerical/data tests and 42,674 broader
  PDF/OCR/engine tests passed (4 skipped). The three packaged CPU OCR fallback
  journeys passed. An initial scalar candidate failed the 1.10x A/B runtime
  ceiling; profiling identified activation overhead and the vector candidate
  passed the same ceiling on Node 26.12.1. Detector median 585.00 -> 518.68 ms;
  recognizer median 148.26 -> 152.11 ms. Both graphs had zero output differences
  on those deterministic inputs and identical arena sizes.
- The first A/B report and its performance failures are preserved under
  artifacts/third-party. UVDoc remains unsupported on both CPU arms because their
  batch interface lacks Pad; its existing GPU production path is unchanged.
  Historical private OCR fixtures were unavailable in this environment, so this
  work adds no new photograph-quality or physical-hardware qualification.
- Later stages remain subject to their own measured acceptance gates; the roadmap
  does not qualify an untested font or model as an independent production replacement.

## Font and learned-data feasibility

Courier continuation: the original scalable four-face family now covers all
244 names and replaces the four retained Foxit Courier programs. It passed
600 strict paired reading cases, with the final 120 fresh at first use, and
the packaged viewer checks. [Original Courier qualification](original-courier.md)
documents the source-bound evidence, preserved failed trials and remaining
verification limits. Other font families, metrics, compatibility data and OCR
models remain retained. The earlier ASCII-grid feasibility result below is
historical and remains unchanged.

Four reproducible original CFF font candidates and an original learned
fixed-pitch line classifier were built. Their generator reads no provider font,
advance table, model checkpoint, pronunciation dictionary or teacher output.
The classifier learns class centroids from labelled original geometric glyph
pixels with bounded jitter/noise. These development modules stay out of the
extension's runtime graph; generated candidates stay under artifacts.

The first font candidate renders selectable ASCII PDF text with the expected fixed
advances, but it has 96 glyphs against the retained Courier font's 244 and lacks
148 required glyph names. Other font families have no qualified candidate.
It therefore could not replace the retained fonts or Adobe metrics.

The classifier's initial S/5 confusion was preserved in the first evaluation.
After adjusting the development training mix, it reads all three original-font
line controls exactly. It still has 87–95% character error on nine locally
rendered Arial/Courier New/Times New Roman development lines and lacks 17
retained English output classes. The model is explicitly candidate-only;
its scores are not calibrated confidence. No pretrained data were converted or
used for training.

Decision at that feasibility stop: retain the font/metric and OCR model assets
and notices. The later Courier-only qualification above supersedes that decision
for those four font programs; the remaining retention decisions still apply.
Page unwarping, page detection and the full recognizer remain deferred: there is
no independent annotated page/deformation corpus here, and the smaller verifier
has not crossed typography/class-coverage gates. This is the roadmap's bounded
feasibility stop, not completion of those replacements. Reusing extracted
provider measurements or weights would not resolve that independence requirement.
Compatibility mappings, password tables and the CC0 profile remain unchanged.

The scripts for these early trials (`evaluate-independent-material.mjs` and the
Tesseract-based probes) were retired when the original fonts and OCR models
replaced them; their reports remain under artifacts/third-party.

## Final review and verification

An independent read-only code review found no actionable correctness issues.
Vite's test input is generated by the installed development tool at test time,
so matching source does not retain a copied helper body. The final guards also
reject Vite's browser-external shim.

The production build and package checks passed, as did full lint, both type-check
configurations and the repository structure guard. The packaged browser lane
passed 12 tests; three historical/private/real-model journeys were skipped and
remain unverified. The final full unit suite passed 45,737 tests across 512
passing files, with four tests and one file skipped. Both additional
shim-rejection cases are included in that final run.

No voice implementation/data or historical release files were changed.
The changes remain on the local codex/independent-runtime-material branch.

The Courier continuation subsequently passed the full suite with 45,769 tests
and four skips, 514 passing files and one skipped file. Its packaged browser
lane initially passed 12 tests with three opt-in public-corpus journeys skipped.
The cached inputs were then enabled against the new source-bound archive, and
all 15 tests passed. Lint,
both type-check configurations, structure, production build and package scan
also passed. No excluded voice implementation/data was changed. Historical
release archives are preserved; new packaging uses a separate artifacts folder.
