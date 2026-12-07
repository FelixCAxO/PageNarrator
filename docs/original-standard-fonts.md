# Original Times, Helvetica-fallback, Symbol and Dingbats fonts

Unembedded Times, Helvetica/Arial, Symbol and ZapfDingbats text in a PDF, and
the visual fallback for unembedded CID fonts, are now drawn with PageNarrator's
own fonts. The six Foxit programs, the four Liberation Sans files and both
notices are removed. Together with the earlier Courier family, every bundled
PDF font is original.

## What they are

- **Serif (Times), four styles.** The original Courier strokes
  (`original-courier-font.mjs`) refitted glyph by glyph to the standard Times
  advance. Narrowing dilates the squeezed strokes back to pen width; widening
  is thinned again by intersecting the outline with shifted copies of itself.
  Italics are slanted after fitting. It is a monoline slab serif, so it does
  not look like Times; it occupies the same space.
- **Fallback (Helvetica), four styles, 667 characters.** TrueType files
  written by `truetype-writer.mjs`. Latin uses the same strokes fitted to the
  Helvetica advances; accented letters are composed from Unicode
  decompositions; Greek, Cyrillic, extra Latin letters, symbols, box drawing
  and block elements are drawn in `original-sans-glyphs.mjs`. It is a slab
  serif, not a true sans. Line metrics keep the Arial-compatible 0.905/0.212
  the engine already reported, so text item heights are unchanged. The
  private-use code U+F005 of the retired font is not covered.
- **Symbol, 190 glyphs.** Greek letters, operators, arrows, suits and the
  extensible bracket pieces are drawn in a unit square
  (`original-symbol-glyphs.mjs`) and placed into each glyph's standard
  bounding box; shapes shared with Latin reuse the Courier outlines.
- **Dingbats, 202 glyphs.** Simple geometric renderings of each character's
  meaning (`original-dingbat-glyphs.mjs`): stars, asterisks, arrows, circled
  digits, check marks, and plain pictograms for scissors, pencils and hands.

Glyph names, advances and bounding boxes come from the Adobe Core 14 AFM files,
which the font build downloads at the hashes pinned in
`tooling/metrics/adobe-core14/SOURCE.json` (Apache PDFBox commit e314c40); they
are not committed or distributed. No font program or outline was an input.

## Verification

`node tooling/scripts/probe-original-standard-fonts.mjs REFERENCE_DIR` renders
codes 32-255 of a widthless, unembedded font through the engine twice, once
with the retired program and once with the original, and requires identical
text, selection geometry and paint positions. All 22 font/encoding
combinations pass (Times in built-in, WinAnsi and MacRoman encodings;
Helvetica in WinAnsi and MacRoman; Symbol; ZapfDingbats). The retired programs
are kept only as an ignored local reference under
`artifacts/third-party/foxit-reference/`.

Two intentional differences. Euro in Times is 500 units wide, as in Adobe's
metrics; three of the retired programs had 722. The fallback's missing-glyph
advance is the standard space width (278) where Liberation had 365; it applies
to 16 MacRoman math codes the engine maps to no glyph, and to any other
unmapped code. Every one of the 315 glyph names in each Helvetica style has its Adobe
advance in the fallback, so the engine reads widths from the font and ships no
AFM file. Advances of characters outside the Helvetica metrics (Greek,
Cyrillic, symbols) are our own; they matter only where a PDF supplies no
widths for them.

`tests/pdf-engine/original-standard-fonts.test.js` checks the manifest and
that every built-in code is positioned by its standard advance.

## Not verified

- Appearance was reviewed only from rendered glyph sheets during development;
  there is no reading-accuracy qualification like the Courier family's 600
  paired cases, and no comparison against real documents that rely on these
  fonts.
- Pictographic Dingbats (hands, telephone, tape drive) are rough.
- Greek and Cyrillic were checked by eye on a glyph sheet only. No reader of
  those scripts reviewed them and the English-only reading oracle cannot.
- The CID fallback path was exercised by the existing engine tests, not by a
  paired document comparison.
- The extensible Symbol pieces were not checked for seamless joins in built-up
  brackets and integrals.

## Rebuilding

    node tooling/scripts/build-original-standard-fonts.mjs
    node tooling/scripts/build-original-standard-fonts.mjs --check

This needs the same development outline tool as Courier (Skia PathOps in
`.cache/toolchain/courier-vector`). Ordinary builds and
`import-pdf-data.mjs --check` only verify the committed bytes.
