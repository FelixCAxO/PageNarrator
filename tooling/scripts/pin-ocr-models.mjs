// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Records the bundled original OCR models: writes assets/ocr/models.json and the
// SHA-256 pins the runtimes verify before use. --check fails if anything differs.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const directory = new URL('../../extension/public/assets/ocr/', import.meta.url), check = process.argv.includes('--check');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const models = [
  ['page-unwarp.onnx', 'unwarp.py', 'Predicts a 45 x 31 sampling grid that flattens a photographed or curled page.'],
  ['line-detector.onnx', 'detector.py', 'Marks the x-height band of each text line.'],
  ['line-recognizer.onnx', 'recognizer.py', 'Reads one text line; convolution-only CTC model.'],
  ['line-recognizer-alphabet.json', 'recognizer.py', 'Output classes of both line readers: CTC blank first, space last.'],
  ['line-checker.onnx', 'recognizer.py', 'Second line reader for spacing and punctuation checks; separately trained with a different width and seed.'],
].map(([file, script, purpose]) => {
  const bytes = readFileSync(new URL(file, directory));
  return { file, bytes: bytes.length, sha256: sha(bytes), purpose,
    source: { name: 'PageNarrator original model', training: `tooling/ocr-training/${script}`, license: 'GPL-3.0-or-later',
      data: 'Synthetic images rendered from repository prose in locally installed fonts and the original PageNarrator fonts; no pretrained weights, third-party datasets or teacher outputs.' } };
});
const pin = name => models.find(model => model.file === name).sha256;
const edits = [
  ['../../extension/public/assets/ocr/models.json', () => JSON.stringify(models, null, 2) + '\n'],
  ['../../src/engines/wasm-ocr-runtime.js', text => text
    .replace(/('line-detector\.onnx': ')[0-9a-f]{64}/, `$1${pin('line-detector.onnx')}`)
    .replace(/('line-recognizer\.onnx': ')[0-9a-f]{64}/, `$1${pin('line-recognizer.onnx')}`)
    .replace(/('line-recognizer-alphabet\.json': ')[0-9a-f]{64}/, `$1${pin('line-recognizer-alphabet.json')}`)],
  ['../../src/engines/ocr-worker-runtime.js', text => text
    .replace(/(const CHECK_MODEL = ')[^']+/, `$1${pin('line-checker.onnx')}`)
    .replace(/(const CHECK_ALPHABET = ')[^']+/, `$1${pin('line-recognizer-alphabet.json')}`)],
];
for (const [path, update] of edits) {
  const url = new URL(path, import.meta.url), before = readFileSync(url, 'utf8'), after = update(before);
  if (after === before) continue;
  if (check) throw new Error('OCR model record or pin is stale: ' + path.replace('../../', ''));
  writeFileSync(url, after);
}
console.log(`${check ? 'Verified' : 'Recorded'} ${models.length} original OCR model files.`);
