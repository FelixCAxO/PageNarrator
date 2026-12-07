// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// RFC 4013 (SASLprep) password preparation for PDF revision 6 encryption, using the platform's own
// Unicode data: no bundled normalization or stringprep tables.
import { PdfEngineError } from './native-reader.js';

const MAX_INPUT_UNITS = 65536;
// Commonly mapped to nothing: soft hyphen, combining grapheme joiner, Mongolian free variation
// selectors and vowel separator, zero-width space/joiners, word joiner, variation selectors, BOM.
const MAPPED_TO_NOTHING = /[\u00ad\u034f\u1806\u180b-\u180d\u200b-\u200d\u2060\ufe00-\ufe0f\ufeff]/gu;
const NON_ASCII_SPACE = /(?!\u0020)\p{Zs}/gu;  // mapped to SPACE

// Of all characters assigned in Unicode 3.2, only these five NFKC differently today (Corrigendum #4);
// stringprep keeps the 3.2 results, so they are applied before the platform's normalization.
const UNICODE_32_MAPPINGS = new Map([[0x2f868, 0x2136a], [0x2f874, 0x5f33], [0x2f91f, 0x43ab], [0x2f95f, 0x7aae], [0x2f9bf, 0x4d57]]);
const UNICODE_32_CHANGED = /[\u{2f868}\u{2f874}\u{2f91f}\u{2f95f}\u{2f9bf}]/gu;

/**
 * Maps and NFKC-normalizes a Unicode password. The prohibited-output and bidi checks are not applied:
 * they can only reject a password, and a password a conforming writer would have rejected cannot
 * match the document's key anyway, so the reader reports it as incorrect instead.
 * Characters assigned after 3.2 (which stringprep prohibits) normalize with the browser's current data.
 */
export function preparePdfPassword(value) {
  if (typeof value !== 'string') throw new PdfEngineError('PDF Unicode password must be a string.', 'pdf_corrupt');
  if (value.length > MAX_INPUT_UNITS) throw new PdfEngineError('PDF Unicode password preparation exceeds its input limit.', 'pdf_limit');
  return value.replace(MAPPED_TO_NOTHING, '').replace(NON_ASCII_SPACE, ' ')
    .replace(UNICODE_32_CHANGED, character => String.fromCodePoint(UNICODE_32_MAPPINGS.get(character.codePointAt(0)))).normalize('NFKC');
}
