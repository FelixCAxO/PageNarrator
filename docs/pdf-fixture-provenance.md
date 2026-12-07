# PDF fixture provenance

Test documents, codec vectors, and original generators belong to matching source, not runtime assets. Python, ReportLab, image libraries, and external encoders are development tools and stay out of the extension.

## Frozen document fixtures

[pdf-fixture-fonts.json](pdf-fixture-fonts.json) records the SHA-256 of all 30 PDFs under `tests/fixtures/pdfs`, their producer metadata, and each embedded font's identity, hash, embedding flags and retained notice fields. The audit leaves documents unchanged and saves no extracted font programs.

The ten acceptance PDFs were generated with ReportLab and embedded 21 TrueType subsets of Microsoft's Arial, Arial Bold and, in the citations document, Segoe UI Symbol. Since 2026-12-07 those subsets are replaced by fonts drawn from PageNarrator Sans: `tooling/scripts/replace-acceptance-fixture-fonts.mjs` keeps each subset's glyph order, Macintosh character map and advance widths, takes every outline from the original Sans (with original drawings for ◆, ◇ and ❖ and a box for Arabic letters and one private-use code), and leaves every other PDF object byte for byte, including the ReportLab font dictionaries and their `ArialMT`/`SegoeUISymbol` names. The engine returns identical text items, geometry, inspection and narration on all 19 pages before and after, and the PageNarrator and PDF.js renderings of the Mac-cmap control stay pixel-identical. No Microsoft or Monotype font program, hinting code or notice remains in the fixtures; `--check` confirms that, and the audit test ties each record to the file's hash.

Other original PDF controls use standard font references or original geometric outlines. In particular, the miniature CID-keyed CFF control in `tests/pdf-engine/cmap-cff-fixture.js` has PageNarrator-authored outlines. The private downloaded research corpus and diagnostic font extractions are not matching-source package inputs.

## Original JBIG2 vectors

`tests/pdf-engine/fixtures/jbig2-original.json` contains PageNarrator-authored deterministic bitmaps and encoded test data under GPL-3.0-or-later. Its source image definitions are in `tooling/scripts/generate-jbig2-original-inputs.py`; `tooling/scripts/generate-jbig2-fixtures.py` records the original interval/refinement encoder and assembles the fixture. Numeric probability tables and format rules are facts from ITU-T T.88, not copied implementation code or published example bytes.

The generic-region, typical-prediction and symbol-dictionary image controls were encoded from those authored PBMs using the external development tool [agl/jbig2enc](https://github.com/agl/jbig2enc/tree/d0dfca46216c98f11312a9c9f15615ed490cd7b3), revision `d0dfca46216c98f11312a9c9f15615ed490cd7b3` (v0.32, Apache-2.0), with Leptonica 1.82.0 (BSD-2-Clause). The fixture records the input/output hashes, command arguments and tool pins. The encoder binary SHA-256 is `42427b8f41a565cb00b043b3065307f7d61453fc51b47149d2dee094711d9ade`; the isolated container image is `sha256:bf1a837c26f7154f014e146099550e02e711d3ed51b3dded5d995a73e00bc17c`.

Neither encoder code nor library/runtime executables are copied into the extension. The external encoder's refinement option refused execution, so it supplies no refinement acceptance evidence. Refinement/Huffman/halftone structural controls instead use original bitmaps and original writers. Tests compare decoded pixels against the authored pre-encoding images and, where available, the independent development decoder.

The former 860-byte T.88 Annex H.1 file and 30-byte Annex H.2 arithmetic literal were removed from matching source because the publication's terms did not establish redistribution permission for its examples. The single-context replacement uses 32 authored source bytes and a 36-byte original encoding; refinement templates use two original seven-byte encodings. No published Annex H byte slices are retained in the shipped fixtures. `tooling/scripts/probe-jbig2-normative.mjs` can inspect privately supplied standards vectors through an explicit environment variable; it contains none of their sample bytes.

## Recognized nontext symbol fonts

`src/pdf/symbol-fonts.js` identifies icon glyphs by rule: every Font Awesome glyph whose name is not a standard letter or digit, and every MarVoSym glyph the standard glyph list cannot resolve. It holds no provider metadata, artwork, icon paths, font programs or executables; the earlier 1,458-entry table, its importer and their three notices were removed on 2026-11-13.

`tests/pdf-engine/symbol-fixture.js` uses original geometric outlines, not recognizable copies of provider icons. The miniature fonts test declared font/glyph interpretation, source ranges, paint preservation and authoritative ToUnicode/ActualText overrides. A named icon's selectable text is U+FFFC, and a `uniXXXX` name in the Private Use Area keeps its own code point. MarVoSym's Microsoft symbol cmap is not a Unicode mapping; U+FFFC explicitly represents that identified inline object while metadata retain its original font, glyph and code. These objects remain selectable and are counted separately from meaningful narrative text. Unknown fonts or glyphs retain strict unmapped failures.

Private source PDFs and diagnostic font extractions used for compatibility checks are not copied into the extension or matching-source package.
