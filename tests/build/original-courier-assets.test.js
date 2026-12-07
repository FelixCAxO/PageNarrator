import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { verifyQualifiedCourierFiles } from '../../tooling/scripts/lib/courier-qualification.mjs';

it('binds packaged font data to the qualified bytes independently of source artifact copies', async () => {
  const output = mkdtempSync(join(tmpdir(), 'pn-courier-'));
  try {
    const bytes = Buffer.from('qualified font'), path = 'font.cff';
    const qualification = { assets: [{ path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }] };
    writeFileSync(join(output, path), bytes);
    await expect(verifyQualifiedCourierFiles(output, qualification)).resolves.toBeUndefined();
    writeFileSync(join(output, path), 'unqualified font');
    await expect(verifyQualifiedCourierFiles(output, qualification)).rejects.toThrow(/Qualified Courier artifact mismatch/);
  } finally {
    if (!output.startsWith(join(tmpdir(), 'pn-courier-'))) throw new Error('Unexpected Courier test output path');
    rmSync(output, { recursive: true, force: true });
  }
});

it('checks committed Courier assets without the development Python compiler', () => {
  const result = spawnSync(process.execPath, ['tooling/scripts/build-original-courier.mjs', '--check'], {
    encoding: 'utf8', windowsHide: true, env: { ...process.env, PN_COURIER_PYTHON: 'unavailable-courier-python' },
  });
  expect(result.stderr).toBe(''); expect(result.status).toBe(0);
});

it('reproduces all four original Courier assets and rejects stale bytes or retired material', () => {
  const output = mkdtempSync(join(tmpdir(), 'pn-courier-'));
  const run = check => spawnSync(process.execPath, ['tooling/scripts/build-original-courier.mjs', '--output-dir', output, ...(check ? ['--check'] : [])], { encoding: 'utf8', windowsHide: true });
  try {
    writeFileSync(join(output, 'unrelated.txt'), 'preserve');
    writeFileSync(join(output, 'manifest.json'), JSON.stringify({ schemaVersion: 1, executableCode: false, files: [{ path: 'unrelated.txt' }] }));
    const built = run(false); expect(built.stderr).toBe(''); expect(built.status).toBe(0);
    const manifest = JSON.parse(readFileSync(join(output, 'manifest.json')));
    expect(manifest.files.filter(file => file.role === 'original-font')).toHaveLength(4);
    expect(manifest.files.some(file => /FoxitFixed/.test(file.path))).toBe(false);
    expect(readFileSync(join(output, 'unrelated.txt'), 'utf8')).toBe('preserve');
    expect(run(true).status).toBe(0);
    const font = join(output, 'standard_fonts/PageNarratorCourier-Regular.cff');
    const before = readFileSync(font); writeFileSync(font, before.subarray(1));
    expect(run(true).status).not.toBe(0);
    expect(run(false).status).toBe(0); expect(readFileSync(font)).toEqual(before);
    const retired = join(output, 'standard_fonts/FoxitFixed.pfb'); writeFileSync(retired, 'retired');
    expect(run(true).status).not.toBe(0);
    expect(run(false).status).toBe(0); expect(existsSync(retired)).toBe(false);
  } finally {
    if (!output.startsWith(join(tmpdir(), 'pn-courier-'))) throw new Error('Unexpected Courier test output path');
    rmSync(output, { recursive: true, force: true });
  }
}, 30_000);
