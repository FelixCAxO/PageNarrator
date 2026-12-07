import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyOriginalPdfAssets } from '../../tooling/build/pdf-assets.js';

describe('original PDF packaged assets', () => {
  it('ships only the original import-free parser and every pinned original data file, and no Adobe data', async () => {
    const emitted = new Map(), plugin = copyOriginalPdfAssets();
    plugin.configResolved({ root: resolve('.') });
    plugin.generateBundle.call({ emitFile: asset => {
      expect(emitted.has(asset.fileName), asset.fileName).toBe(false);
      emitted.set(asset.fileName, asset.source);
    } });
    const parser = await WebAssembly.compile(emitted.get('assets/pdf-engine/pdf.wasm'));
    expect(WebAssembly.Module.imports(parser)).toEqual([]);
    const manifestBytes = readFileSync('engines/vendor/pdf-data/manifest.json');
    expect(emitted.get('assets/pdf-data/manifest.json')).toEqual(manifestBytes);
    const manifest = JSON.parse(manifestBytes);
    for (const file of manifest.files) {
      const source = emitted.get(`assets/pdf-data/${file.path}`);
      expect(source.length, file.path).toBe(file.bytes);
      expect(createHash('sha256').update(source).digest('hex'), file.path).toBe(file.sha256);
    }
    expect(emitted.size).toBe(manifest.files.length + 2);
    expect([...emitted.keys()].filter(path => /pdf-cmaps|pdf-glyphs|LICENSE/u.test(path))).toEqual([]);
    expect([...emitted.keys()].filter(path => /\.(?:js|mjs|wasm)$/u.test(path))).toEqual(['assets/pdf-engine/pdf.wasm']);
  });
});
