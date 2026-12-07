// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// 2/pi to 256 fractional bits (16-bit words, least significant first) from
// Machin's identity, and factorials. Regenerate with
// tooling/scripts/lib/speech-math-constants.mjs; build-kokoro-engine.mjs checks it.
static constexpr u32 sp_two_over_pi[16] = {50529,57019,25515,65105,36929,15427,38297,56162,56768,62772,22481,64551,5417,20036,33646,41721};
static constexpr double sp_factorial[22] = {1.0,1.0,2.0,6.0,24.0,120.0,720.0,5040.0,40320.0,362880.0,3628800.0,39916800.0,479001600.0,6227020800.0,87178291200.0,1307674368000.0,20922789888000.0,355687428096000.0,6402373705728000.0,121645100408832000.0,2432902008176640000.0,51090942171709440000.0};
