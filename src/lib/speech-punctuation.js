const DECORATIVE_DOT_RUN = /[.․．。·‧・･](?:[\p{Zs}\p{Cf}]*[.․．。·‧・･]){5,}|[‥…](?:[\p{Zs}\p{Cf}]*[‥…]){3,}/gu;

/** Bound long dot runs to a single pause. @param {string} text */
export function collapseDecorativeDotRuns(text) {
  return text.replace(DECORATIVE_DOT_RUN, '…');
}
