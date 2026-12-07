// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { WasmOcrCompute } from '../../src/engines/wasm-ocr-compute.js';
import { WasmKokoroCompute, WasmKokoroBatch } from '../../src/engines/kokoro-cpu-compute.js';
import { buildOriginalTranspose } from '../../tooling/scripts/build-original-transpose.mjs';

const compiler = process.env.PN_ZIG || resolve('.cache/toolchain/upgrade-v1.0.3/zig-x86_64-windows-0.17.0/zig.exe');
const golden = JSON.parse(readFileSync('tests/fixtures/original-transpose-exact.json','utf8'));
const cases = [
  [1, 2, 2, 1, 3, 1, 1, false], [2, 2, 3, 2, 9, 2, 2, true], [1, 7, 8, 2, 35, 3, 1, true],
  [1, 129, 3, 1, 7, 2, 1, true], [1, 257, 2, 1, 33, 2, 2, false], [1, 3, 5, 1, 65, 4, 1, false],
];
describe.skipIf(!existsSync(compiler))('original coordinate transposed convolution', () => {
  let directory, baseline, fast, software;
  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), 'pn-original-transpose-'));
    for (const softwareFma of [false, true]) await buildOriginalTranspose(join(directory, softwareFma ? 'software' : 'fast'), { compiler, softwareFma });
    baseline = await WasmKokoroCompute.create(readFileSync('extension/public/native/kokoro-engine.wasm'));
    fast = await WasmOcrCompute.create(readFileSync(join(directory, 'fast/transpose.wasm')));
    software = await WasmOcrCompute.create(readFileSync(join(directory, 'software/transpose.wasm')));
  }, 120_000);
  afterAll(async () => {
    for (const engine of [baseline, fast, software]) await engine?.dispose();
    if (directory && resolve(directory).startsWith(join(resolve(tmpdir()), 'pn-original-transpose-'))) rmSync(directory, { recursive: true, force: true });
  });
  async function run(engine, config) {
    const [batches, inner, outer, groups, length, stride, dilation, bias] = config;
    const values = (count, scale) => Float32Array.from({ length: count }, (_, i) => Math.sin(i * .713) * scale + Math.cos(i * .21) * .1);
    const input = engine.upload(values(batches * inner * groups * length, 2), [batches, inner * groups, length]);
    const weight = engine.upload(values(inner * groups * outer * 3, .2), [inner * groups, outer, 3]);
    const b = bias ? engine.upload(values(outer * groups, .3), [outer * groups]) : null;
    const batch = new WasmKokoroBatch(engine, { capture: true });
    try {
      const out = batch.convolution(input, weight, b, { transpose: true, group: groups, strides: [stride], dilations: [dilation], pads: [1, 2], relu: bias });
      batch.submit(); const result = await engine.read(out); batch.replay(); expect(await engine.read(out)).toEqual(result); return result;
    } finally { engine.releaseMany([input, weight, ...(b ? [b] : []), ...batch.outputs], batch.scratchBuffers()); }
  }
  it.each(cases)('preserves installed output and replay: %j/%j/%j/%j/%j/%j/%j/%j', async (...config) => {
    const expected = await run(baseline, config);
    expect(createHash('sha256').update(Buffer.from(expected.buffer)).digest('hex')).toBe(golden.cases.find(value=>JSON.stringify(value.config)===JSON.stringify(config)).sha256);
    expect(await run(fast, config)).toEqual(expected);
    expect(await run(software, config)).toEqual(expected);
    for (const engine of [baseline, fast, software]) { expect(engine.buffers.size).toBe(0); expect(engine.tensors.size).toBe(0); }
  });
});
