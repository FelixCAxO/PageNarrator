# PDF font and compatibility data

These are PageNarrator's original PDF fonts and colour profile. `manifest.json` pins each file's source, size, SHA-256 and notice. No third-party data remains in this folder.

- `standard_fonts/`: original PageNarrator fonts only, under GPL-3.0-or-later: four Courier faces, four serif faces for Times, four general fallback faces for Helvetica/Arial and unembedded CID fonts, Symbol and Dingbats. See `../../../docs/original-courier.md` and `../../../docs/original-standard-fonts.md`. No Foxit or Liberation program is imported or packaged.
- `iccs/`: the original DeviceCMYK profile written by `tooling/scripts/build-original-cmyk-profile.mjs`.

Adobe's CMaps and glyph lists are not distributed; `../pdf-cmaps/` pins where the engine downloads them on demand. The Adobe Core 14 AFM files the fonts were fitted to are fetched only by the font build (`tooling/metrics/adobe-core14/SOURCE.json`).

No PDF.js worker, renderer, codec, QCMS, JBIG2, OpenJPEG, QuickJS, JavaScript fallback or WebAssembly executable is included here. Font charstrings and CMap records are interpreted as bounded font/mapping data, never evaluated as general-purpose code.

Run `node tooling/scripts/import-pdf-data.mjs --check` to verify this directory with Node, without installed PDF.js or Python. A fresh run rebuilds the Courier fonts in Node and rewrites the manifest from the committed original fonts and profile. Missing or changed data fails before writing font/profile copies. Keeping these data does not establish that the original engine has implemented every font, CMap, color or image variant; see its explicit unsupported errors and renderer acceptance results.
