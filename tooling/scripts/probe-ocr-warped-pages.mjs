// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Dense pages through the production viewer orchestration on WebGPU (which unwarps) and CPU (which does not).
//   node tooling/scripts/probe-ocr-warped-pages.mjs make DIR   -> writes DIR/flat.png and DIR/expected.txt
//   python tooling/ocr-training/make_warped_pages.py DIR        -> adds DIR/warped-N.png
//   node tooling/scripts/probe-ocr-warped-pages.mjs run DIR    -> word error of every DIR/*.png on both backends
// With PN_RETAINED_DIR set to a folder holding the retired models, `run` reads the pages with those on WebGPU instead.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { createCpuOcrBrowser } from './ocr-cpu-browser.mjs';
import { ocrWordErrorRate } from '../../tests/helpers/ocr-word-error-rate.js';

const [mode, directory] = process.argv.slice(2);
if (!['make', 'run'].includes(mode) || !directory) throw new Error('Usage: node tooling/scripts/probe-ocr-warped-pages.mjs make|run DIR');
if (mode === 'make') {
  const prose = (await readFile('docs/reading-model.md', 'utf8')).split(/\r?\n/).filter(line => /^[A-Z][^|`#*[\]<>]{60,}$/.test(line)).join(' ').split(/\s+/);
  const lines = []; let word = 0;
  for (let i = 0; i < 28; i++) { let line = ''; while ((line + ' ' + prose[word % prose.length]).length <= 70) line += (line ? ' ' : '') + prose[word++ % prose.length]; lines.push(line); }
  const svg = `<svg width="1200" height="1740" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#f4f1ea"/>${lines.map((line, i) =>
    `<text x="90" y="${150 + i * 54}" font-size="29" font-family="Georgia">${line.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`).join('')}</svg>`;
  await writeFile(join(directory, 'flat.png'), await sharp(Buffer.from(svg)).png().toBuffer()); await writeFile(join(directory, 'expected.txt'), lines.join(' '));
} else {
  const expected = await readFile(join(directory, 'expected.txt'), 'utf8');
  const rate = text => { const score = ocrWordErrorRate(expected, text ?? ''); return (typeof score === 'number' ? score : score.rate ?? score.wer).toFixed(3); };
  const names = (await readdir(directory)).filter(name => name.endsWith('.png')).sort(), table = {};
  const retained = process.env.PN_RETAINED_DIR, assetOverrides = retained ? {
    '/assets/ocr/line-detector.onnx': await readFile(join(retained, 'tiny-det.onnx')), '/assets/ocr/line-recognizer.onnx': await readFile(join(retained, 'small-rec.onnx')),
    '/assets/ocr/line-recognizer-alphabet.json': await readFile(join(retained, 'small-rec-alphabet.json')), '/assets/ocr/page-unwarp.onnx': await readFile(join(retained, 'uvdoc.onnx')) } : {};
  for (const backend of retained ? ['webgpu'] : ['webgpu', 'cpu']) {
    const browser = await createCpuOcrBrowser({ backend, candidate: 'verified-retained', assetOverrides });
    try { for (const name of names) (table[name] ||= {})[backend] = rate((await browser.recognizePdfSource(await readFile(join(directory, name)))).text); }
    finally { await browser.close(); }
  }
  for (const [name, row] of Object.entries(table)) console.log(name, 'WER webgpu', row.webgpu, 'cpu', row.cpu ?? 'n/a');
}
