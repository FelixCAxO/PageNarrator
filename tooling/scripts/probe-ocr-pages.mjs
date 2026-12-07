// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Page-level OCR check through the real CPU pipeline (detection, recognition, line order)
// on generated pages of the repository's own prose in fonts installed on this machine.
// usage: node tooling/scripts/probe-ocr-pages.mjs REPORT.json [--recognizer RUN_DIR] [--detector RUN_DIR] [--checker RUN_DIR]
//   --recognizer serves RUN_DIR/recognizer.onnx and recognizer-alphabet.json in place of the packaged recognizer;
//   --detector serves RUN_DIR/detector.onnx in place of the packaged detector;
//   --checker runs the worker pipeline with RUN_DIR's recognizer as the second reader; --worker runs it with the packaged one.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { createCpuOcrBrowser } from './ocr-cpu-browser.mjs';
import { ocrWordErrorRate } from '../../tests/helpers/ocr-word-error-rate.js';

const [reportPath] = process.argv.slice(2), option = name => process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null;
const run = option('--recognizer'), detectorRun = option('--detector'), checkerRun = option('--checker');
if (!reportPath) throw new Error('Usage: node tooling/scripts/probe-ocr-pages.mjs REPORT.json [--recognizer RUN_DIR] [--detector RUN_DIR]');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
let runtime = await readFile('src/engines/wasm-ocr-runtime.js', 'utf8');
const assetOverrides = {}, repin = (file, bytes) => {
  const pin = new RegExp(`'${file.replace(/\./g, '\\.')}': '([0-9a-f]{64})'`).exec(runtime);
  if (!pin) throw new Error('Unexpected OCR runtime pin for ' + file);
  runtime = runtime.replace(pin[1], sha(bytes)); assetOverrides['/assets/ocr/' + file] = bytes;
};
if (run) {
  const alphabet = await readFile(join(run, 'recognizer-alphabet.json'));
  repin('line-recognizer.onnx', await readFile(join(run, 'recognizer.onnx'))); repin('line-recognizer-alphabet.json', alphabet);
}
if (detectorRun) repin('line-detector.onnx', await readFile(join(detectorRun, 'detector.onnx')));
const sourceOverrides = { '/src/engines/wasm-ocr-runtime.js': runtime };
if (checkerRun) {
  const model = await readFile(join(checkerRun, 'recognizer.onnx')), letters = await readFile(join(checkerRun, 'recognizer-alphabet.json'));
  const worker = await readFile('src/engines/ocr-worker-runtime.js', 'utf8');
  sourceOverrides['/src/engines/ocr-worker-runtime.js'] = worker.replace(/const CHECK_MODEL = '[^']+'/, `const CHECK_MODEL = '${sha(model)}'`).replace(/const CHECK_ALPHABET = '[^']+'/, `const CHECK_ALPHABET = '${sha(letters)}'`);
  assetOverrides['/assets/ocr/line-checker.onnx'] = model;
}
const options = { ...(Object.keys(assetOverrides).length ? { assetOverrides, sourceOverrides } : {}), ...(checkerRun || process.argv.includes('--worker') ? { candidate: 'verified-retained' } : {}) };// Plain prose from the repository's own documentation, one paragraph per page.
const prose = (await readFile('docs/reading-model.md', 'utf8') + await readFile('docs/reader-ui.md', 'utf8') + await readFile('docs/project-architecture.md', 'utf8'))
  .split(/\r?\n/).filter(line => /^[A-Z][^|`#*\[\]<>]{60,}$/.test(line)).join(' ').split(/\s+/);
const fonts = ['Arial', 'Times New Roman', 'Georgia', 'Verdana', 'Calibri', 'Cambria', 'Courier New', 'Tahoma', 'Segoe UI', 'Garamond', 'Trebuchet MS', 'Consolas'];
const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const pages = fonts.flatMap((font, f) => [30, 40].map((size, s) => {
  const perLine = Math.floor(1040 / (size * .52)), lines = [], start = (f * 2 + s) * 97 % (prose.length - 200); let word = start;
  for (let i = 0; i < 9; i++) { let line = ''; while (word < start + 190 && (line + ' ' + prose[word]).length <= perLine) line += (line ? ' ' : '') + prose[word++]; lines.push(line); }
  const svg = `<svg width="1200" height="${120 + lines.length * size * 1.7}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/>${lines.map((line, i) =>
    `<text x="80" y="${90 + i * size * 1.7}" font-size="${size}" font-family="${font}">${escape(line)}</text>`).join('')}</svg>`;
  return { font, size, expected: lines.join(' '), svg };
}));
const browser = await createCpuOcrBrowser(options), report = { recognizer: run || 'packaged', detector: detectorRun || 'packaged', checker: checkerRun || 'none',
  assets: Object.fromEntries(Object.entries(assetOverrides).map(([path, bytes]) => [path, sha(bytes)])), pages: [] };
try {
  for (const page of pages) {
    const image = await sharp(Buffer.from(page.svg)).png().toBuffer(), started = performance.now(), result = await browser.recognize(image);
    const score = ocrWordErrorRate(page.expected, result.text), rate = typeof score === 'number' ? score : score.rate ?? score.wer;
    report.pages.push({ font: page.font, size: page.size, words: page.expected.split(' ').length, wordErrorRate: rate, ms: Math.round(performance.now() - started), text: result.text });
    console.log(page.font, page.size, 'WER', rate.toFixed(4));
  }
} finally { await browser.close(); }
const words = report.pages.reduce((sum, page) => sum + page.words, 0);
report.wordErrorRate = report.pages.reduce((sum, page) => sum + page.wordErrorRate * page.words, 0) / words;
report.medianMs = report.pages.map(page => page.ms).sort((a, b) => a - b)[report.pages.length >> 1];
await writeFile(reportPath, JSON.stringify(report, null, 1) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ pages: report.pages.length, words, wordErrorRate: report.wordErrorRate, medianMs: report.medianMs }));
