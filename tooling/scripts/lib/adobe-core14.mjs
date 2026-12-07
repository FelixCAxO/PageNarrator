// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Adobe Core 14 AFM files are build inputs fetched into .cache at pinned hashes; they are never committed or packaged.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const ADOBE_CORE14_SOURCE = JSON.parse(readFileSync(new URL('../../metrics/adobe-core14/SOURCE.json', import.meta.url), 'utf8'));
export const ADOBE_CORE14_CACHE = fileURLToPath(new URL('../../../.cache/adobe-core14/', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const verified = file => {
  const target = ADOBE_CORE14_CACHE + file.path;
  return existsSync(target) && sha(readFileSync(target)) === file.sha256 ? target : null;
};

export const hasAdobeCore14 = () => ADOBE_CORE14_SOURCE.files.every(verified);

/** Path of the verified cached AFM for a Core 14 font name. */
export function afmPath(name) {
  const file = ADOBE_CORE14_SOURCE.files.find(entry => entry.path === `${name}.afm`);
  if (!file) throw new Error(`No pinned AFM for ${name}.`);
  const target = verified(file);
  if (!target) throw new Error(`${name}.afm is not cached; run node tooling/scripts/fetch-adobe-core14.mjs.`);
  return target;
}

/** Downloads every missing AFM from its pinned source and rejects any byte drift. */
export async function fetchAdobeCore14() {
  await mkdir(ADOBE_CORE14_CACHE, { recursive: true });
  for (const file of ADOBE_CORE14_SOURCE.files) {
    if (verified(file)) continue;
    const response = await fetch(file.source);
    if (!response.ok) throw new Error(`${file.path}: HTTP ${response.status} from ${file.source}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length !== file.bytes || sha(bytes) !== file.sha256) throw new Error(`${file.path} does not match its pinned size and SHA-256.`);
    await writeFile(ADOBE_CORE14_CACHE + file.path, bytes);
  }
}
