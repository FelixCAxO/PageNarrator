// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// OmniVoice target-length estimate. Weights are seconds per character class, fitted by
// tooling/scripts/fit-omnivoice-duration.mjs to the speech spans of CC0 recordings (Common Voice 17, NST,
// VoxPopuli); see docs/omnivoice-duration.md.

import { collapseDecorativeDotRuns } from '../../lib/speech-punctuation.js';

const FRAMES_PER_SECOND = 25;
const SECONDS = Object.freeze({
  intercept: 0.8231, space: 0.0598, pause: 0.1363, quiet: 0.26, digit: 0.2698, mark: 0.002, Arabic: 0.0981,
  Cyrillic: 0.06, Latin: 0.0574, Greek: 0.0611, Hebrew: 0.0624, Devanagari: 0.1265, Hiragana: 0.0928,
  Han: 0.2213, Katakana: 0.1064, Hangul: 0.1309, Thai: 0.0975,
});
// Scripts without CC0 speech here borrow the mean of their writing-system family's fitted scripts.
const FAMILIES = Object.freeze({
  alphabet: { fitted: ['Latin', 'Cyrillic', 'Greek'], others: [] },
  abjad: { fitted: ['Arabic', 'Hebrew'], others: ['Syriac', 'Samaritan', 'Mandaic'] },
  abugida: { fitted: ['Devanagari', 'Thai'], others: ['Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu',
    'Kannada', 'Malayalam', 'Sinhala', 'Tibetan', 'Myanmar', 'Khmer', 'Lao', 'Thaana', 'Javanese', 'Balinese',
    'Sundanese', 'Batak', 'Buginese', 'Tai_Tham', 'Tai_Viet', 'New_Tai_Lue', 'Tai_Le', 'Limbu', 'Lepcha',
    'Meetei_Mayek', 'Chakma', 'Cham', 'Saurashtra', 'Syloti_Nagri', 'Tagalog'] },
  syllabary: { fitted: ['Hiragana', 'Katakana'], others: ['Ethiopic', 'Yi', 'Cherokee', 'Canadian_Aboriginal', 'Vai', 'Bamum'] },
});
/** @param {string} script */
const scriptPattern = script => new RegExp(`\\p{Script_Extensions=${script}}`, 'u');
const FITTED = Object.keys(SECONDS).filter(key => /^[A-Z]/u.test(key)).map(script => /** @type {[string, RegExp]} */ ([script, scriptPattern(script)]));
const BORROWED = Object.values(FAMILIES).filter(family => family.others.length).map(family => /** @type {[RegExp, number]} */ ([
  new RegExp(family.others.map(script => `\\p{Script_Extensions=${script}}`).join('|'), 'u'),
  family.fitted.reduce((sum, script) => sum + SECONDS[/** @type {keyof typeof SECONDS} */ (script)], 0) / family.fitted.length,
]));
const ALPHABET = FAMILIES.alphabet.fitted.reduce((sum, script) => sum + SECONDS[/** @type {keyof typeof SECONDS} */ (script)], 0) / FAMILIES.alphabet.fitted.length;

/** @param {string} text @param {string} [lang] @param {string|null} [pronunciationVariant] */
export function normalizeSpokenText(text, lang, pronunciationVariant = null) {
  // Mathematical letter styling is visual; retain other compatibility characters such as superscripts.
  const normalized = collapseDecorativeDotRuns(text.replace(/[\u{1D400}-\u{1D7FF}]/gu, char => char.normalize('NFKC')).normalize('NFC'));
  // These written forms share the Cantonese reading nei5.
  if (lang === 'yue' && pronunciationVariant === 'yue-nei5') return normalized.replaceAll('您', '你');
  // The space-prefixed title-case BPE token mispronounces this Turkish word during cloning.
  return lang === 'tr' ? normalized.replace(/(?<!\p{L})Bugün/gu, 'bugün') : normalized;
}

/** Character class whose fitted weight applies; letters of unfitted scripts return their borrowed seconds.
 * @param {string} char @returns {string|number} */
export function durationClass(char) {
  // Format controls and the Arabic tatweel only shape the written line.
  if (/\p{Cf}|\u{640}/u.test(char)) return 0;
  if (/\s|\p{Z}/u.test(char)) return 'space';
  // Signs read as words take a numeral's time: the CC0 transcripts spell them out, so they have no weight of their own.
  if (/\p{N}|\p{Sc}|\p{Sm}|[%‰&@§#°]/u.test(char)) return 'digit';
  // Brackets, quotes, apostrophes and other symbols.
  if (/[\p{Ps}\p{Pe}\p{Pi}\p{Pf}\p{Pc}\p{S}"']/u.test(char)) return 'quiet';
  if (/\p{P}/u.test(char)) return 'pause';
  if (/\p{M}/u.test(char)) return 'mark';
  if (!/\p{L}/u.test(char)) return 0;
  return FITTED.find(([, pattern]) => pattern.test(char))?.[0] ?? BORROWED.find(([pattern]) => pattern.test(char))?.[1] ?? ALPHABET;
}

/** Character classes of the spoken part: edge punctuation and space fall in the trimmed silence (signs read as
 * words stay), and an apostrophe between letters (l'homme, don't) is spelling inside a word.
 * @param {string} text @returns {(string|number)[]} */
export function durationClasses(text) {
  return [...normalizeSpokenText(text).replace(/^(?:(?![%‰&@§#])[\s\p{P}])+|(?:(?![%‰&@§#])[\s\p{P}])+$/gu, '')
    .replace(/(?<=\p{L})['’ʼ](?=\p{L})/gu, '')].map(durationClass);
}

/** @param {string} text */
function speechSeconds(text) {
  return durationClasses(text).reduce((/** @type {number} */ total, item) => total
    + (typeof item === 'number' ? item : SECONDS[/** @type {keyof typeof SECONDS} */ (item)]), SECONDS.intercept);
}

/** Target frames for text spoken at `speed` in the pace of `reference`, the voice's own recording or card.
 * @param {string} text @param {number} speed
 * @param {{text:string,frames:number,source?:{generation?:{speed?:number}}}|null} [reference] */
export function estimateOmniVoiceFrames(text, speed, reference = null) {
  const seconds = speechSeconds(text);
  // A card generated at another speed is first brought back to its speed-1 pace; playback speed applies once.
  const estimate = reference ? seconds / speechSeconds(reference.text) * reference.frames * (reference.source?.generation?.speed ?? 1)
    : seconds * FRAMES_PER_SECOND;
  // The epsilon keeps float error in speed / speed from dropping a whole frame.
  return Math.max(1, Math.floor(estimate / speed + 1e-9));
}
