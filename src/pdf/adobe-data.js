// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// PageNarrator does not redistribute Adobe's CMaps, CID-to-Unicode maps or glyph lists. When a PDF needs one,
// the engine downloads that single file from Adobe's repository at a pinned revision, verifies it and caches it.
import cmapManifest from '../../engines/vendor/pdf-cmaps/manifest.json' with { type: 'json' };
import { loadVerifiedFile } from '../tts/verified-download.js';
import { PdfEngineError } from './native-reader.js';

const AGL = 'https://raw.githubusercontent.com/adobe-type-tools/agl-aglfn/4036a9ca80a62f64f9de4f7321a9a045ad0ecfd6/';
/** Loader paths (relative to the PDF data folder) -> pinned upstream file. */
export const ADOBE_DATA_PINS = new Map([
  ...cmapManifest.files.map(file => [`../pdf-cmaps/${file.path}`, file]),
  ['../pdf-glyphs/glyphlist.txt', { path: 'glyphlist.txt', bytes: 78060, sha256: 'a3b2f61ced9f3644cc0d4ecde5c59df34ca286c689d9484a43a710a81c466789', source: `${AGL}glyphlist.txt` }],
  ['../pdf-glyphs/zapfdingbats.txt', { path: 'zapfdingbats.txt', bytes: 3879, sha256: 'f6394e3cb8a447e84a1dad75d4baaf2aa7f45dc104faf369f4720e1a774ef2dc', source: `${AGL}zapfdingbats.txt` }],
]);
export const ADOBE_DATA_CACHE = 'pdf-adobe-data';

/** @param {string} relative @param {{ fetcher?: typeof fetch|null, cacheStorage?: CacheStorage|null, signal?: AbortSignal|null }} [options] */
export async function fetchAdobeData(relative, { fetcher = globalThis.fetch?.bind(globalThis), cacheStorage = globalThis.caches, signal = null } = {}) {
  const file = ADOBE_DATA_PINS.get(relative);
  if (!file) throw new PdfEngineError(`Unknown Adobe PDF data: ${relative}.`, 'pdf_configuration');
  const cache = await cacheStorage?.open(ADOBE_DATA_CACHE).catch(() => null);
  try { return await loadVerifiedFile(file.source, file, { label: 'Adobe PDF data', cache, fetcher, signal }); }
  catch (cause) {
    signal?.throwIfAborted();
    const error = new PdfEngineError(`Could not download Adobe PDF data ${file.path}; this PDF needs a network connection the first time.`, 'pdf_network');
    error.cause = cause; throw error;
  }
}

/** Sends Adobe data requests to the publisher and everything else to the packaged asset loader.
 * @param {(relative: string) => Promise<Uint8Array>} loadAsset @param {AbortSignal|null} [signal] */
export const withAdobeData = (loadAsset, signal = null) => (/** @type {string} */ relative) =>
  ADOBE_DATA_PINS.has(relative) ? fetchAdobeData(relative, { signal }) : loadAsset(relative);
