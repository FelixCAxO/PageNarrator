// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Development-only boolean cleanup of original construction paths.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function mergeCourierOutlines(glyphs) {
  const cached = fileURLToPath(new URL('../../../.cache/toolchain/courier-vector/'
    + (process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'), import.meta.url));
  const python = process.env.PN_COURIER_PYTHON || (existsSync(cached) ? cached : 'python');
  const result = spawnSync(python, [fileURLToPath(new URL('./courier-outline.py', import.meta.url))], {
    input: JSON.stringify(glyphs), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true,
  });
  if (result.status !== 0) throw new Error('Original Courier outline merge failed. Install tooling/scripts/lib/courier-requirements.txt in PN_COURIER_PYTHON. ' + (result.stderr || result.error || ''));
  return JSON.parse(result.stdout);
}
