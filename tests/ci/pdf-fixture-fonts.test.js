import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const audit = JSON.parse(readFileSync('docs/pdf-fixture-fonts.json', 'utf8'));

describe('PDF fixture font audit', () => {
  it.each(audit.records.map(record => [record.path, record]))('describes the current %s with only original embedded fonts', (path, record) => {
    expect(createHash('sha256').update(readFileSync(path)).digest('hex')).toBe(record.sha256);
    for (const font of record.embeddedFonts) expect(font.retainedNames[0]).toBe('Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later');
  });
});
