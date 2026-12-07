// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original glyph-name rules. Names in the PDF Latin encodings take their characters from the browser's own
// windows-1252 and macintosh decoders; accented Latin and Greek names compose through Unicode normalization;
// the Symbol, ZapfDingbats, ligature and remaining letter names are PageNarrator's reading of the glyphs
// printed in ISO 32000-1 Annex D. Adobe's glyph list is downloaded only for names these rules cannot resolve.
import { pdfLatinGlyphName } from './latin-encodings.js';
import { predefinedPdfGlyphNames } from './predefined-encodings.js';

const NAMED = {
  // The original fallback fonts select glyphs by these code points and carry the Core 14 advances there.
  Delta: '∆', Omega: 'Ω', commaaccent: '',
  Lslash: 'Ł', lslash: 'ł', Dcroat: 'Đ', dcroat: 'đ', Dslash: 'Đ', Hbar: 'Ħ', hbar: 'ħ', Tbar: 'Ŧ', tbar: 'ŧ', Eng: 'Ŋ', eng: 'ŋ',
  kgreenlandic: 'ĸ', napostrophe: 'ŉ', Ldot: 'Ŀ', ldot: 'ŀ', IJ: 'Ĳ', ij: 'ĳ', longs: 'ſ', dotlessj: 'ȷ', ff: 'ﬀ', ffi: 'ﬃ', ffl: 'ﬄ',
  nbspace: ' ', sfthyphen: '­', middot: '·', overscore: '¯',
  theta1: 'ϑ', phi1: 'ϕ', omega1: 'ϖ', Upsilon1: 'ϒ', tonos: '΄', dieresistonos: '΅', anoteleia: '·', questiongreek: ';',
  universal: '∀', existential: '∃', suchthat: '∋', asteriskmath: '∗', minus: '−', congruent: '≅', therefore: '∴', perpendicular: '⊥',
  similar: '∼', minute: '′', second: '″', lessequal: '≤', greaterequal: '≥', infinity: '∞', proportional: '∝', partialdiff: '∂',
  notequal: '≠', equivalence: '≡', approxequal: '≈', club: '♣', diamond: '♦', heart: '♥', spade: '♠', arrowboth: '↔', arrowleft: '←',
  arrowup: '↑', arrowright: '→', arrowdown: '↓', carriagereturn: '↵', aleph: 'ℵ', Ifraktur: 'ℑ', Rfraktur: 'ℜ', weierstrass: '℘',
  circlemultiply: '⊗', circleplus: '⊕', emptyset: '∅', intersection: '∩', union: '∪', propersuperset: '⊃', reflexsuperset: '⊇',
  notsubset: '⊄', propersubset: '⊂', reflexsubset: '⊆', element: '∈', notelement: '∉', angle: '∠', gradient: '∇', product: '∏',
  radical: '√', dotmath: '⋅', logicaland: '∧', logicalor: '∨', arrowdblboth: '⇔', arrowdblleft: '⇐', arrowdblup: '⇑', arrowdblright: '⇒',
  arrowdbldown: '⇓', lozenge: '◊', angleleft: '〈', angleright: '〉', summation: '∑', integral: '∫',
  registerserif: '®', copyrightserif: '©', trademarkserif: '™', registersans: '®', copyrightsans: '©', trademarksans: '™',
  // Pieces of large delimiters, integrals and arrows; the radical extender has no character of its own.
  parenlefttp: '⎛', parenleftex: '⎜', parenleftbt: '⎝', parenrighttp: '⎞', parenrightex: '⎟', parenrightbt: '⎠',
  bracketlefttp: '⎡', bracketleftex: '⎢', bracketleftbt: '⎣', bracketrighttp: '⎤', bracketrightex: '⎥', bracketrightbt: '⎦',
  bracelefttp: '⎧', braceleftmid: '⎨', braceleftbt: '⎩', braceex: '⎪', bracerighttp: '⎫', bracerightmid: '⎬', bracerightbt: '⎭',
  integraltp: '⌠', integralex: '⎮', integralbt: '⌡', arrowvertex: '⏐', arrowhorizex: '⎯', radicalex: '',
};
const GREEK = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma1 sigma tau upsilon phi chi psi omega'.split(' ');
const MARKS = { dblacute: '̋', dieresisbelow: '̤', grave: '̀', acute: '́', tonos: '́', circumflex: '̂', tilde: '̃', macron: '̄', breve: '̆',
  dotaccent: '̇', dot: '̇', dieresis: '̈', dieresistonos: '̈́', hookabove: '̉', ring: '̊', hungarumlaut: '̋',
  caron: '̌', dblgrave: '̏', invertedbreve: '̑', horn: '̛', dotbelow: '̣', ringbelow: '̥', commaaccent: '̦',
  cedilla: '̧', ogonek: '̨', circumflexbelow: '̭', brevebelow: '̮', tildebelow: '̰', linebelow: '̱' };
const MARK_WORDS = Object.keys(MARKS).sort((a, b) => b.length - a.length);
// ITC Zapf Dingbats positions that Unicode unified with existing characters instead of the U+2700 block.
const DINGBAT_ELSEWHERE = { 0x25: 0x260e, 0x2a: 0x261b, 0x2b: 0x261e, 0x48: 0x2605, 0x6c: 0x25cf, 0x6e: 0x25a0, 0x73: 0x25b2, 0x74: 0x25bc,
  0x75: 0x25c6, 0x77: 0x25d7, 0xa8: 0x2663, 0xa9: 0x2666, 0xaa: 0x2665, 0xab: 0x2660, 0xd5: 0x2192, 0xd6: 0x2194, 0xd7: 0x2195 };
const dingbatPoint = code => code === 0x20 ? 0x20 : DINGBAT_ELSEWHERE[code] ?? (code >= 0xac && code <= 0xb5 ? 0x2460 + code - 0xac
  : code < 0x80 ? 0x2700 + code - 0x20 : 0x2700 + code - 0x40);

/** @type {Map<string, string>|null} */ let latin = null;
/** @type {Map<string, string>|null} */ let dingbats = null;
/** @type {{ agl: Map<string, string>, dingbats: Map<string, string> }|null} */ let adobe = null;
/** @type {Promise<boolean>|null} */ let adobeLoad = null;
let generation = 0, unresolved = 0;

function tables() {
  if (latin) return;
  latin = new Map();
  for (const encoding of ['WinAnsiEncoding', 'MacRomanEncoding']) {
    const decoder = new TextDecoder(encoding === 'WinAnsiEncoding' ? 'windows-1252' : 'macintosh');
    for (let code = 32; code < 256; code++) {
      const name = pdfLatinGlyphName(encoding, code), text = decoder.decode(Uint8Array.of(code));
      // WinAnsi reuses names at codes the decoder leaves as controls; the first real character wins.
      if (name !== '.notdef' && !latin.has(name) && !/\p{Cc}/u.test(text)) latin.set(name, text);
    }
  }
  for (const [name, text] of Object.entries(NAMED)) if (!latin.has(name)) latin.set(name, text);
  GREEK.forEach((name, i) => {
    if (!latin.has(name)) latin.set(name, String.fromCodePoint(0x3b1 + i));
    const capital = name[0].toUpperCase() + name.slice(1);
    if (name !== 'sigma1' && !latin.has(capital)) latin.set(capital, String.fromCodePoint(0x391 + i));
  });
  dingbats = new Map([...predefinedPdfGlyphNames('ZapfDingbats') ?? []].map(([code, name]) => [name, String.fromCodePoint(dingbatPoint(code))]));
}

/** @param {string} name */
function composed(name) {
  let rest = name, marks = '';
  for (let word; (word = MARK_WORDS.find(mark => rest.length > mark.length && rest.endsWith(mark)));) { marks = MARKS[word] + marks; rest = rest.slice(0, -word.length); }
  const base = rest.length === 1 ? rest : latin?.get(rest);
  if (!marks || !base || [...base].length !== 1) return null;
  // Baltic "commaaccent" letters are cedilla letters in Unicode.
  for (const sequence of [marks, marks.replace('̦', '̧')]) {
    const text = (base + sequence).normalize('NFC'); if ([...text].length === 1) return text;
  }
  return null;
}

/** Characters for one glyph-name component, or null when neither the rules nor downloaded Adobe data know it.
 * @param {string} name @param {boolean} [dingbatsFont] */
export function glyphNameCharacters(name, dingbatsFont = false) {
  tables();
  if (dingbatsFont) { const text = dingbats?.get(name) ?? adobe?.dingbats.get(name); if (text !== undefined) return text; }
  const text = latin?.get(name) ?? composed(name) ?? adobe?.agl.get(name);
  if (text !== undefined && text !== null) return text;
  if (!adobe) unresolved++;
  return null;
}

/** TeX math and icon font families name their glyphs in their own schemes (summationdisplay, parenleftbig,
 * envelope), which Adobe's list does not cover; their unresolved names never justify downloading it.
 * @param {string} baseFont */
export const ownGlyphNameScheme = baseFont => /^(?:[A-Z]{6}\+)?(?:CM(?:EX|SY|MI|BSY|MIB)\d+|LMMath[A-Za-z]+\d*-[A-Za-z]+|MSAM\d+|MSBM\d+|EU(?:EX|SM|SB|FM|FB)\d+|[tp]x(?:ex|sy|mi|sya|syb)[a-z]*|FontAwesome[\w-]*|MarVoSym)$/u.test(baseFont ?? '');

/** `generation` changes once Adobe's lists load; `unresolved` counts names the rules missed before that. */
export const glyphNameState = () => ({ generation, unresolved });

/** Adobe's semicolon-separated name;scalar records. @param {Uint8Array} bytes */
export function parseAdobeGlyphList(bytes) {
  const map = new Map();
  for (const line of new TextDecoder('utf-8', { fatal: true }).decode(bytes).split(/\r?\n/)) {
    const record = /^([A-Za-z0-9]+);([0-9A-F]{4}(?: [0-9A-F]{4})*)$/.exec(line);
    if (record) map.set(record[1], String.fromCodePoint(...record[2].split(' ').map(value => parseInt(value, 16))));
  }
  return map;
}

/** Loads Adobe's glyph lists once and resolves to whether they loaded; offline, the rules' result stands for the
 * rest of this session and those glyphs stay unmapped.
 * @param {(relative: string) => Promise<Uint8Array>} loadAsset */
export function ensureAdobeGlyphNames(loadAsset) {
  adobeLoad ??= Promise.all(['glyphlist.txt', 'zapfdingbats.txt'].map(file => loadAsset(`../pdf-glyphs/${file}`)))
    .then(([agl, dingbatList]) => { adobe = { agl: parseAdobeGlyphList(agl), dingbats: parseAdobeGlyphList(dingbatList) }; generation++; return true; })
    .catch(() => false);
  return adobeLoad;
}
