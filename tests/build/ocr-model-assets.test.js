import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';
it('pins bundled OCR model bytes and records their original provenance', () => {
  const models = JSON.parse(readFileSync('extension/public/assets/ocr/models.json', 'utf8'));
  expect(models.map(m => m.file)).toEqual(['page-unwarp.onnx', 'line-detector.onnx', 'line-recognizer.onnx', 'line-recognizer-alphabet.json', 'line-checker.onnx']);
  for (const model of models) {
    const bytes = readFileSync(`extension/public/assets/ocr/${model.file}`);
    expect(bytes.length).toBe(model.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(model.sha256);
    expect(model.source.license).toBe('GPL-3.0-or-later');
    expect(existsSync(model.source.training)).toBe(true);
    expect(model.purpose.length).toBeGreaterThan(0);
  }
  // The runtime pins must match the same bytes.
  execFileSync(process.execPath, ['tooling/scripts/pin-ocr-models.mjs', '--check'], { stdio: 'pipe' });
});
it('packages no third-party OCR model or learned data', () => {
  const directory = execFileSync('git', ['ls-files', 'extension/public/assets/ocr'], { encoding: 'utf8' }).trim().split('\n').map(path => path.split('/').pop()).sort();
  expect(directory).toEqual(['line-checker.onnx', 'line-detector.onnx', 'line-recognizer-alphabet.json', 'line-recognizer.onnx', 'models.json', 'page-unwarp.onnx']);
});
