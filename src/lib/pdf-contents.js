// Tab leaders can be emitted as individual glyphs, including spaces and bidi marks.
const LEADER_AND_PAGE = /(?<=[\p{L}\p{M}\p{N}\p{Pe}\p{Pf}])[\s\p{Cf}]*(?:(?:[.․．。·‧・･][\s\p{Cf}]*){4,}|(?:[‥…][\s\p{Cf}]*){2,}|(?:[-‐‑‒–—_＿][\s\p{Cf}]*){4,})(\p{Nd}+|[IVXLCDMivxlcdmⅠ-ⅿ]+)\p{Cf}*/u;
export const PDF_CONTENTS_ENTRY_END = new RegExp(`${LEADER_AND_PAGE.source}$`, 'u');
const SELECTED_CONTENTS_LEADERS = new RegExp(`${LEADER_AND_PAGE.source}(?=\\s|$)`, 'gu');

/** @param {string} text */
export function formatPdfContentsSelection(text) {
  return text.replace(SELECTED_CONTENTS_LEADERS, ', $1.');
}
