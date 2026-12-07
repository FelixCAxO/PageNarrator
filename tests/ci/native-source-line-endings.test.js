import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

// Engine records hash these files' bytes; a CRLF working copy records a hash no clean LF checkout reproduces.
const hashedSources = [
  ...readdirSync('engines/native', { recursive: true }).filter(name => /\.(cpp|h|c)$/.test(name)).map(name => join('engines/native', name)),
  ...readdirSync('tooling/scripts').filter(name => name.startsWith('build-') && name.endsWith('.mjs')).map(name => join('tooling/scripts', name)),
];

it('keeps hashed native sources and build scripts in LF form', () => {
  expect(hashedSources.length).toBeGreaterThan(10);
  expect(hashedSources.filter(path => readFileSync(path).includes(13))).toEqual([]);
});
