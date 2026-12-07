// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { closeSync, openSync, readFileSync, readSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
const RETIRED_COURIER_DIGESTS = new Set([
  'b6c8fe53f134b8b6d4578cd2d544df4cee9624c4efa8d51a560fb40ea296101b',
  'f1b7159702973f54fc86254ea38bcf3712b2a736eb3a0995751e9f4bb45ad603',
  '5007faf8320fa1fcc08b8894b356ad976f60b992ba29ee5272578bbdebaf3876',
  '8a000945843bd31add06aee63bf9fd41b7578b4f3242a4b7cd46349ad9d24d4d',
]);

export const ORIGINAL_RUNTIME_FILES = Object.freeze([
  ...['kernels', 'engine', 'kokoro-engine', 'kokoro-parallel', 'ocr-engine'].flatMap(name =>
    ['wasm', 'json'].map(extension => ({ path: `native/${name}.${extension}`, source: `extension/public/native/${name}.${extension}` }))),
  ...['english.wasm', 'english.json'].map(name =>
    ({ path: `assets/phonemizer/${name}`, source: `extension/public/assets/phonemizer/${name}` })),
  { path: 'assets/pdf-engine/pdf.wasm', source: 'engines/native/pdf.wasm' },
  ...['Regular.cff', 'Bold.cff', 'Oblique.cff', 'BoldOblique.cff', 'NOTICE.txt'].map(name => ({
    path: 'assets/pdf-data/standard_fonts/PageNarratorCourier-' + name,
    source: 'engines/vendor/pdf-data/standard_fonts/PageNarratorCourier-' + name,
  })),
]);

/** Prebuild checks source hashes; packaging must retain those exact checked artifacts. */
export function verifyOriginalEngineFiles(directory, allFiles = []) {
  const binaries = new Set();
  for (const file of ORIGINAL_RUNTIME_FILES) {
    const bytes = readFileSync(resolve(directory, file.path));
    if (!bytes.equals(readFileSync(new URL(`../../../${file.source}`, import.meta.url)))) throw new Error(`Packaged original engine/data mismatch: ${file.path}`);
    if (file.path.endsWith('.wasm')) verifyOriginalEngineImports(file.path, WebAssembly.Module.imports(new WebAssembly.Module(bytes)));
    if (file.path.endsWith('.wasm')) binaries.add(createHash('sha256').update(bytes).digest('hex'));
  }
  for (const path of allFiles) {
    const kind = programKind(directory, path);
    if (!kind) continue;
    const digest = createHash('sha256').update(readFileSync(resolve(directory, path))).digest('hex');
    if (kind === 'cff' && RETIRED_COURIER_DIGESTS.has(digest)) throw new Error('Release package contains retired Courier bytes: ' + path);
    if (kind === 'wasm' && !binaries.has(digest)) throw new Error(`Unrecognized executable WASM in release package: ${path}`);
  }
}

/** Only the separately verified shared speech module may import platform memory. */
export function verifyOriginalEngineImports(path, imports) {
  if (path === 'native/kokoro-parallel.wasm') {
    if (imports.length === 1 && imports[0].module === 'env' && imports[0].name === 'memory' && imports[0].kind === 'memory') return;
  } else if (imports.length === 0) return;
  throw new Error(`Original engine imports an executable or unexpected runtime: ${path}`);
}

function programKind(directory, path) {
  if (/\.wasm$/i.test(path)) return 'wasm';
  const header = Buffer.alloc(4), file = openSync(resolve(directory, path), 'r');
  try {
    if (readSync(file, header, 0, 4, 0) !== 4) return null;
    if (header.readUInt32BE(0) === 0x0061736d) return 'wasm';
    if (header[0] === 1 && header[1] === 0 && header[2] === 4 && header[3] >= 1 && header[3] <= 4) return 'cff';
    return null;
  } finally { closeSync(file); }
}
