# Changelog

## 1.0.6 (2026-12-07)

- Convert DeviceCMYK with an original profile generated from PageNarrator's own press model instead of the CC0 CGATS001Compat profile. CMYK colours change slightly, mostly lighter midtones.
- Read unembedded Helvetica-family widths from the original fallback fonts, now fitted to all 315 Adobe advances per style, and stop packaging the four Helvetica AFM files.
- Prepare PDF revision 6 passwords with original SASLprep mapping on the browser's own NFKC instead of bundled Unicode 3.2 and stringprep tables; the Unicode and IETF notices are removed. Passwords that stringprep would prohibit now report as incorrect rather than invalid.
- Replace shipped Vite browser loading helpers with original PageNarrator code and remove their component notice and Vite-MIT.txt. Vite remains a development dependency.
- Use independent numerical implementations for OCR and its English line verifier. Replace the Kokoro speech numerics (CPU and WebGPU) with original series math and tensor loops; the Microsoft/MLAS and Eigen notices are removed. Kokoro audio is equivalent but not bit-identical to 1.0.5.
- Identify Font Awesome and MarVoSym icon glyphs in PDFs with an original rule instead of imported metadata; their notices are removed. Named icons now copy as U+FFFC.
- Replace the ten Foxit font programs (Courier, Times, Symbol and Dingbats) with original fonts that keep the standard advances; the Foxit/PDFium notice is removed. Unembedded Courier and Times text keeps its positions but looks different.
- Replace the Liberation Sans fallback fonts with an original family covering Latin, Greek, Cyrillic, symbols and box drawing; the SIL OFL notice is removed. Unembedded Helvetica/Arial text keeps its positions but looks different.
- Replace the PaddleOCR models and the Tesseract English data with four original OCR models trained from scratch on synthetic pages; their Apache-2.0 notices are removed. The OCR assets shrink from about 56 MB to 34 MB.
- Replace Sidon noise cleanup for personal voices with original spectral noise reduction. It runs instantly with no 493 MB download or WebGPU, and removes steady noise and rumble but not music or other voices. The Sidon, DAC and w2v-BERT notices are removed.
- Retire the 277 OmniVoice voices that came from attribution or share-alike datasets (LibriTTS-R, FLEURS, Multilingual LibriSpeech, Samrómur, SpiCE, JVNV, AISHELL-3) and add 63 voices OmniVoice designed without a recording for English, Icelandic, Slovak and Hebrew. 617 voices remain in 32 languages; a saved retired voice falls back to another voice of the same language and type. The CC BY 4.0 and CC BY-SA 4.0 texts and ten dataset notices are removed; CC0 credits move into the main notice.
- Name PDF glyphs with original rules (the browser's Latin decoders, Unicode composition and the ISO 32000 Symbol and Dingbats glyphs) and stop bundling Adobe's CMaps, CID-to-Unicode maps and glyph list. A PDF that needs one of those files, or a rare glyph name, downloads it once from Adobe's GitHub repository at a pinned, hash-checked commit; offline, the viewer says the PDF needs a one-time download. TeX math and icon fonts never trigger the glyph-list download. Large-delimiter pieces, serif and sans ®©™, ȷ and Romanian Ț/ț now copy as real characters instead of private-use codes or cedilla forms.
- Download the CMUdict and UK ipa-dict pronunciation dictionaries from GitHub at pinned commits during Kokoro's first-use download and compile them in the browser instead of bundling a 6.6 MB table. Pronunciations are unchanged; the compiled table is cached, so only the first preparation compiles it.
- Remove the Adobe Core 14 AFM files and their permission from the repository and source archive; the font build fetches them at pinned hashes and regenerates the same fonts.
- Time OmniVoice speech with an original estimate fitted to CC0 recordings instead of OmniVoice's own script weights, and take every voice's pace from its own card, including the designed English, Icelandic, Slovak and Hebrew voices. Sentences and passages follow natural pace more closely, lines of one to four words read a little slower, quotes and brackets get a short pause, and signs such as % and € get time to be read. Intelligibility is unchanged in an automatic check across 31 languages.
- Remove Kokoro's tokenizer files from the repository and source archive. The browser already downloads them with the model; tests rebuild them from PageNarrator's phoneme table and check them against the pinned download.
- Read PDF table-of-contents rows as the entry and its page number ("Introduction, 12") instead of narrating dot, dash or underline leaders, in any script and in selected text. Long decorative dot runs elsewhere become a single pause.
- Open more real-world PDFs: CID fonts whose CFF program is name-keyed or wrapped in OpenType, TrueType glyph names resolved from the font's own glyph-name table, images that declare both a color-key mask and a soft mask (the soft mask wins, as the PDF standard specifies) and packed one-bit images with a zero-filled tail. Chart pages that exceed the operation budget by repeating a text-free marker now recover their text instead of failing.
- Rebuild the fonts embedded in the ten acceptance test PDFs from PageNarrator Sans, so the source archive no longer contains Microsoft font subsets. Extracted text, positions and narration are unchanged.
- Update the local license inventory: `legal/` has 5 files instead of 33, with three third-party license texts (Apache-2.0, Boson Higgs Audio 2, Meta Llama 3), all for the voice models.

The maintainer waived independent listening reviews (2026-11-18) and physical hardware testing (2026-12-07) for this version, and accepted the Kokoro numerical reference-parity failure as a limitation (2026-12-07). All three remain not performed or failed, never passed; listening quality and hardware performance are unverified. The [release policy](../tooling/config/release-policy.json) records them.

## 1.0.5 (2026-11-10)

- Add 831 OmniVoice voices in 32 languages, with saved choices per language.
- Create, record, preview, and save personal voices in Voice Cloning. Audio and speech processing stay on your device.
- Match voices to the page language automatically. New installations use OmniVoice when supported and Kokoro otherwise. Saved engine choices are kept.
- Open PDFs only after a read request. Skip equations and tables by default, with a switch in advanced settings to include them.

The maintainer waived physical hardware testing and independent listening reviews for this version. Both remain not performed; listening quality and hardware performance are unverified. The [release policy](../tooling/config/release-policy.json) records the waiver.

## 1.0.4 (2026-11-06)

- Keep PDF narration working with unfamiliar unembedded font names by substituting bundled fonts while preserving character mappings and PDF spacing.
- Recover readable PDF text when unsupported visual effects, annotation artwork, or canvas/font painting fails; show a selectable text view when needed and retain OCR detection for outlined text.
- Prioritize the requested PDF page over speculative neighbors, stop obsolete prefetch, and preserve navigation and narration highlights through zoom and background repaints.
- Reduce Kokoro CPU work and OmniVoice GPU projection work while preserving the tested speech output. Performance measurements cover the recorded host and requests; other hardware remains unqualified.
- Preserve integrated-GPU performance by using the existing small-grid projection kernel outside the measured NVIDIA Blackwell path.
- Require real packaged OmniVoice reading, settings, and continuity journeys during release verification, and reject source packaging when required new files are still untracked.
- Localize the PDF sign-in instructions, original-link action, and artwork warning.
- Remove unused files and tools, and simplify contributor documentation.

Published with independent listening and physical hardware qualification still open. Lower-spec timing measurements remain unqualified because host activity invalidated the samples. The full release gate has not passed, and no V1.0.4 qualification waiver is recorded. See the [verification report](https://github.com/FelixCAxO/PageNarrator/releases/download/v1.0.4/pagenarrator-1.0.4-verification.md).


## 1.0.3 (2026-11-04)

- Open PDF links with the browser session and hand sign-in redirects back to Chrome.
- Sort OmniVoice variations by measured acoustic quality while preserving saved voices. The catalog has 640 attributed presets across 32 languages.
- Reduce clicks, clipping, startup delays, and gaps between sections. Keep speech moving when background tabs delay highlights.
- Improve PDF font and artwork recovery, rendering cleanup, dark controls, and highlights for code expressions.
- Verify model downloads before caching. Reduce CPU storage and GPU work, and repair the tested Kokoro waveform comparisons.
- Target Chrome 120 explicitly, update the toolchain, and make paired ZIP replacement recoverable.

Independent listening and physical hardware qualification remain open. See the [verification report](https://github.com/FelixCAxO/PageNarrator/releases/download/v1.0.3/pagenarrator-1.0.3-verification.md).

## 1.0.2 (2026-10-27)

- Add stable OmniVoice references and deterministic whisper across 32 languages. Cantonese and Thai whisper carry a word-loss warning.
- Improve PDF table, sidenote, study-question, and font handling.
- Preserve saved whisper settings and reading errors. Localize and sort the language picker.
- Add bound review receipts and separate tests for local candidates and published packages.

The fixed PDF benchmark scored 97/100 for reading order. Independent reviews, physical hardware, and three continuity timings remained unqualified. See the [verification report](https://github.com/FelixCAxO/PageNarrator/releases/download/v1.0.2/pagenarrator-1.0.2-verification.md).

## 1.0.1

- Show voice download progress, cancel setup with Stop, and recover stalled Kokoro workers.
- Bound PDF fallback downloads and disable incognito access.
- Clarify ZIP updates and refresh the installation screenshots.

The [release policy](../tooling/config/release-policy.json) records the version-specific waivers and accepted PCM limitation.

## 1.0.0

Initial public release with local narration for webpages, selected text, and PDFs. Includes synchronized highlights, saved positions, English OCR, Kokoro, experimental OmniVoice, and matching source ZIPs. The [release policy](../tooling/config/release-policy.json) records its verification limits.
