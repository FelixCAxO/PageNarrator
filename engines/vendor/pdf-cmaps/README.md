# Adobe character-map pins

PageNarrator does not distribute Adobe's CMaps or CID-to-Unicode maps. `manifest.json` pins each of the 168 files the engine supports by immutable source revision, Git blob, size and SHA-256. When a PDF needs one, `src/pdf/adobe-data.js` downloads that single file from Adobe's repository, verifies it and caches it; Adobe's glyph lists (agl-aglfn) are fetched the same way, only for glyph names PageNarrator's own rules in `src/pdf/glyph-names.js` cannot resolve.

`src/pdf/cmap-data.js` is PageNarrator's bounded reader for code spaces, CID/Unicode mappings, writing modes and base maps. It never executes PostScript wrappers.

- `node tooling/scripts/import-pdf-cmaps.mjs` verifies the manifest and the runtime allowlist offline; `--download` rebuilds both from Adobe's trees and stores the files in `.cache/adobe-pdf`.
- `node tooling/scripts/fetch-adobe-pdf-data.mjs` downloads every pinned CMap and glyph list into `.cache/adobe-pdf` for tests, font builds and browser probes. The test setup runs it automatically.
