import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

it('binds the OCR binary to the independent source', () => {
  const manifest = JSON.parse(readFileSync('extension/public/native/ocr-engine.json', 'utf8'));
  expect(manifest.sourcePath).toBe('engines/native/ocr-independent-engine.cpp');
  const source = readFileSync(manifest.sourcePath);
  expect(createHash('sha256').update(source).digest('hex')).toBe(manifest.sourceSha256);
  execFileSync(process.execPath, ['tooling/scripts/build-ocr-engine.mjs', '--check'], { stdio: 'pipe' });
});
