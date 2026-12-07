// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Integer derivation: pi = 16 atan(1/5) - 4 atan(1/239).
// Extra guard bits make truncation far smaller than a generated 256-bit unit.
export function speechMathConstants() {
  const scale = 1n << 384n;
  const atan = denominator => {
    const square = denominator * denominator;
    let power = scale / denominator, total = 0n;
    for (let k = 0n; power; k++) {
      const term = power / (2n * k + 1n);
      total += k & 1n ? -term : term; power /= square;
    }
    return total;
  };
  const pi = 16n * atan(5n) - 4n * atan(239n);
  const reciprocal = ((2n * scale) << 256n) / pi;
  const twoOverPi = Array.from({ length: 16 }, (_, i) => Number(reciprocal >> BigInt(i * 16) & 65535n));
  const factorial = [1]; for (let n = 1; n <= 21; n++) factorial.push(factorial[n-1] * n);
  return { derivation: 'Machin identity with 384-bit integer arithmetic; 256 fractional bits, little-endian radix 65536', twoOverPi, factorial };
}
// Exact contents of engines/native/speech-independent-constants.h.
export function speechConstantHeader() {
  const { twoOverPi, factorial } = speechMathConstants();
  return '// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later\n'
    + '// 2/pi to 256 fractional bits (16-bit words, least significant first) from\n'
    + "// Machin's identity, and factorials. Regenerate with\n"
    + '// tooling/scripts/lib/speech-math-constants.mjs; build-kokoro-engine.mjs checks it.\n'
    + `static constexpr u32 sp_two_over_pi[16] = {${twoOverPi.join(',')}};\n`
    + `static constexpr double sp_factorial[22] = {${factorial.map(x => x + '.0').join(',')}};\n`;
}
