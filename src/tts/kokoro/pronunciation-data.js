// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// PageNarrator does not redistribute pronunciation dictionaries. On first Kokoro use the browser downloads
// CMUdict (US) and ipa-dict en_UK (UK) from their publishers at pinned revisions and converts them here.
import { KOKORO_PHONEMES } from './phoneme-vocabulary.js';
import { loadVerifiedFile } from '../verified-download.js';

export const PRONUNCIATION_SOURCES = Object.freeze([
  Object.freeze({ id: 'cmudict', path: 'cmudict.dict', bytes: 3618488, sha256: '81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22',
    url: 'https://raw.githubusercontent.com/cmusphinx/cmudict/74790861f652b15e4ac49015a90074ad62a27690/cmudict.dict' }),
  Object.freeze({ id: 'ipa-dict', path: 'en_UK.txt', bytes: 1684124, sha256: '221394caef0cf723b4f2df81a98ac33191293257b88aed5b1fb89466d3a0dc77',
    url: 'https://raw.githubusercontent.com/open-dict-data/ipa-dict/43c3570eb3553bdd19fccd2bd0091534889af023/data/en_UK.txt' }),
]);
export const PRONUNCIATION_CACHE = 'kokoro-pronunciations';
// The compiled table is byte-identical to the one 1.0.5 shipped. It is cached under a local key that is never
// fetched, so later loads skip the compile (about 0.4 s and roughly 50 MB of transient heap).
export const PRONUNCIATION_TABLE = Object.freeze({ path: 'pronunciations.bin', bytes: 6648749,
  sha256: '76413b784b735b26d4e5b4823512974e23a2376ea837f80fde53f4804b93df39', url: 'https://pagenarrator.invalid/kokoro/pronunciations-76413b78.bin' });

/** @type {Record<string, string>} */
const ARPA = { AA: 'ɑː', AE: 'æ', AH: 'ʌ', AO: 'ɔː', AW: 'aʊ', AY: 'aɪ', B: 'b', CH: 'tʃ', D: 'd', DH: 'ð',
  EH: 'ɛ', ER: 'ɜːɹ', EY: 'eɪ', F: 'f', G: 'ɡ', HH: 'h', IH: 'ɪ', IY: 'iː', JH: 'dʒ', K: 'k', L: 'l', M: 'm',
  N: 'n', NG: 'ŋ', OW: 'oʊ', OY: 'ɔɪ', P: 'p', R: 'ɹ', S: 's', SH: 'ʃ', T: 't', TH: 'θ', UH: 'ʊ', UW: 'uː',
  V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ' };

/** @param {string[]} tokens */
export function arpaToPhones(tokens) {
  return tokens.map(token => {
    const match = /^([A-Z]+)([012])?$/.exec(token);
    if (!match || !ARPA[match[1]]) throw new Error(`Unknown ARPABET phone: ${token}`);
    const [, phone, stress] = match;
    const value = stress === '0' && phone === 'AH' ? 'ə' : stress === '0' && phone === 'ER' ? 'ɚ'
      : stress === '0' && phone === 'IY' ? 'i' : ARPA[phone];
    return `${stress === '1' ? 'ˈ' : stress === '2' ? 'ˌ' : ''}${value}`;
  }).join('');
}

/** @param {string} phones */
export function phoneIds(phones) {
  const ids = [...phones].map(phone => /** @type {Record<string, number>} */ (KOKORO_PHONEMES)[phone]);
  if (ids.some(id => !Number.isInteger(id) || id === 0)) throw new Error(`Unsupported Kokoro phone in ${phones}`);
  return Uint8Array.from(ids);
}

/** Converts the US and UK dictionary texts into the PNPRON01 table the native phonemizer reads.
 * @param {string} usText @param {string} ukText */
export function compilePronunciations(usText, ukText) {
  // Variants stay phone strings until the table is written: a typed array per record roughly doubled the
  // transient heap on the browser worker that compiles this table on first use.
  /** @type {Map<string, string[]>} */ const us = new Map();
  /** @type {Map<string, string[]>} */ const uk = new Map();
  /** @type {Array<Record<string, string>>} */ const excluded = [];
  /** @param {Map<string, string[]>} target @param {string} word @param {string} phones @param {string} source */
  function add(target, word, phones, source) {
    const sourceWord = word;
    word = word.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
    if (!/^[a-z]+(?:['-][a-z]+)*$/.test(word)) {
      const reason = word.startsWith("'") ? 'leading apostrophe contraction' : /\d/.test(word) ? 'contains digits'
        : /[^\x00-\x7f]/.test(word) ? 'unsupported non-ASCII letters' : 'punctuation or non-word record';
      excluded.push({ source, word: sourceWord, reason }); return;
    }
    let length;
    try { length = phoneIds(phones).length; } catch { excluded.push({ source, word, phones, reason: 'outside Kokoro phoneme vocabulary' }); return; }
    if (!length || length > 512 || word.length > 255) throw new Error(`Pronunciation record exceeds bounds: ${word}`);
    const variants = target.get(word);
    if (!variants) target.set(word, [phones]); else if (!variants.includes(phones)) variants.push(phones);
  }
  for (const line of usText.split(/\r?\n/)) {
    const fields = line.trim().split(/\s+/);
    if (!fields[0]) continue;
    const word = /** @type {string} */ (fields.shift()).replace(/\(\d+\)$/, '');
    const comment = fields.indexOf('#');
    add(us, word, arpaToPhones(comment < 0 ? fields : fields.slice(0, comment)), 'cmudict');
  }
  for (const line of ukText.split(/\r?\n/)) {
    if (!line) continue;
    const fields = line.split('\t');
    if (fields.length !== 2 || !/^\/[^/]+\/(?:, \/[^/]+\/)*$/.test(fields[1])) throw new Error('Invalid UK lexical record.');
    // Some upstream alternatives share one pair of slash delimiters.
    for (const variant of fields[1].split(/,\s*/)) add(uk, fields[0], variant.replace(/^\/|\/$/g, '').trim(), 'ipa-dict UK');
  }
  const groups = [us, uk].map(group => [...group].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  const records = groups.flat(), vocabulary = /** @type {Record<string, number>} */ (KOKORO_PHONEMES);
  const tableEnd = 32 + records.length * 16;
  // Accepted words are ASCII, so a word's byte length is its string length.
  const wordBytes = records.reduce((sum, [word]) => sum + word.length, 0);
  const pronunciationBytes = records.reduce((sum, [, variants]) => sum + variants.reduce((total, phones) => total + 2 + [...phones].length, 0), 0);
  const result = new Uint8Array(tableEnd + wordBytes + pronunciationBytes), view = new DataView(result.buffer);
  result.set(new TextEncoder().encode('PNPRON01'));
  [result.length, groups[0].length, groups[1].length, 32, tableEnd, tableEnd + wordBytes].forEach((value, index) => view.setUint32(8 + index * 4, value, true));
  let wordOffset = tableEnd, phoneOffset = tableEnd + wordBytes;
  records.forEach(([word, variants], index) => {
    const offset = 32 + index * 16, start = phoneOffset;
    view.setUint32(offset, wordOffset, true); view.setUint16(offset + 4, word.length, true);
    view.setUint16(offset + 6, variants.length, true); view.setUint32(offset + 8, phoneOffset, true);
    for (let i = 0; i < word.length; i++) result[wordOffset++] = word.charCodeAt(i);
    for (const phones of variants) {
      const at = phoneOffset; phoneOffset += 2;
      for (const phone of phones) result[phoneOffset++] = vocabulary[phone];
      view.setUint16(at, phoneOffset - at - 2, true);
    }
    view.setUint32(offset + 12, phoneOffset - start, true);
  });
  return { bytes: result, counts: { us: groups[0].length, uk: groups[1].length, variants: records.reduce((sum, [, variants]) => sum + variants.length, 0) }, excluded };
}

/** Downloads (or reads cached) pinned dictionaries and returns the compiled PNPRON01 table.
 * @param {{ fetcher?: typeof fetch|null, cacheStorage?: CacheStorage|null, signal?: AbortSignal|null, onProgress?: (event: any) => void }} [options] */
export async function loadPronunciationData({ fetcher = globalThis.fetch?.bind(globalThis), cacheStorage = globalThis.caches,
  signal = null, onProgress = () => {} } = {}) {
  const cache = await cacheStorage?.open(PRONUNCIATION_CACHE).catch(error => { onProgress({ status: 'cache-unavailable', message: String(error) }); return null; });
  const cached = await loadVerifiedFile(PRONUNCIATION_TABLE.url, PRONUNCIATION_TABLE, { label: 'Pronunciation table', cache, fetcher: null, signal })
    .catch(() => null);
  if (cached) return cached;
  const [usText, ukText] = await Promise.all(PRONUNCIATION_SOURCES.map(async file => {
    let downloaded = false;
    const bytes = await loadVerifiedFile(file.url, file, { label: 'Pronunciation dictionary', cache, fetcher, signal,
      onCacheError: error => onProgress({ status: 'cache-unavailable', file: file.path, message: String(error) }),
      onCacheInvalid: error => onProgress({ status: 'cache-invalid', file: file.path, message: String(error) }),
      onProgress: (loaded, total) => onProgress({ status: 'progress', file: file.path, loaded, total }),
      onDownload: () => { downloaded = true; onProgress({ status: 'download', file: file.path, loaded: 0, total: file.bytes }); } });
    if (downloaded) onProgress({ status: 'done', file: file.path, loaded: bytes.byteLength, total: file.bytes });
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }));
  signal?.throwIfAborted();
  const { bytes } = compilePronunciations(usText, ukText);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
  if (digest !== PRONUNCIATION_TABLE.sha256) throw new Error('The compiled pronunciation table differs from the qualified one.');
  await cache?.put(PRONUNCIATION_TABLE.url, new Response(bytes)).catch(error => onProgress({ status: 'cache-unavailable', file: PRONUNCIATION_TABLE.path, message: String(error) }));
  return bytes;
}
