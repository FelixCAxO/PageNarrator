// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Ordinary builds verify committed source/data without a Python compiler.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

export async function readCourierQualification() {
  const root = new URL('../../../', import.meta.url);
  let qualification;
  try { qualification = JSON.parse(await readFile(new URL('docs/original-courier-qualification.json', root), 'utf8')); }
  catch { throw new Error('Original Courier has no committed qualification. Use --output-dir for development candidates.'); }
  if (qualification.status !== 'qualified' || qualification.finalCaseCount < 600 || qualification.freshCasesAtFirstUse < 120
    || qualification.allPerCaseNonregression !== true || qualification.paintFailures !== 0 || qualification.counterFailures !== 0
    || qualification.glyphsPerFace !== 244 || qualification.styles !== 4
    || !Array.isArray(qualification.assets) || qualification.assets.length !== 5)
    throw new Error('Original Courier quality qualification is incomplete.');
  const expected = new Set(['Regular.cff', 'Bold.cff', 'Oblique.cff', 'BoldOblique.cff', 'NOTICE.txt']
    .map(name => 'standard_fonts/PageNarratorCourier-' + name));
  for (const file of qualification.assets) if (!expected.delete(file.path) || !/^[a-f0-9]{64}$/.test(file.sha256)
    || !Number.isInteger(file.bytes) || file.bytes <= 0 || file.bytes > 2 * 1024 * 1024)
    throw new Error('Invalid original Courier qualified asset: ' + file.path);
  const sources = ['courier-assets.mjs', 'original-courier-font.mjs', 'courier-latin.mjs', 'courier-geometry.mjs', 'courier-cff.mjs',
    'courier-outline.mjs', 'courier-outline.py', 'courier-requirements.txt'].map(name => 'tooling/scripts/lib/' + name);
  for (const path of sources) {
    const hash = createHash('sha256').update(await readFile(new URL(path, root))).digest('hex');
    if (qualification.generatorSourceHashes?.[path] !== hash) throw new Error('Original Courier source changed after qualification: ' + path);
  }
  return qualification;
}

export async function verifyQualifiedCourierFiles(directory, qualification) {
  for (const file of qualification.assets) {
    const bytes = await readFile(resolve(directory, file.path));
    if (bytes.length !== file.bytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256)
      throw new Error('Qualified Courier artifact mismatch: ' + file.path);
  }
}
