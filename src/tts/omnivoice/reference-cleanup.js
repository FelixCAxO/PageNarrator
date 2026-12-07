// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original spectral noise reduction for personal voice samples: no model, training data or download.
import { trimOmniVoicePlaybackEdges } from './audio-quality.js';
import { REFERENCE_SAMPLE_RATE } from './reference-encoder.js';
import { MIN_SAMPLE_SECONDS } from './reference-import.js';

const SIZE = 1024, HOP = SIZE / 4, BINS = SIZE / 2 + 1;
// sin() is the square root of the periodic Hann window; analysis × synthesis windows sum to 2 at 75% overlap.
const WINDOW = Float64Array.from({ length: SIZE }, (_, i) => Math.sin(Math.PI * i / SIZE));
const COS = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.cos(2 * Math.PI * i / SIZE));
const SIN = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.sin(2 * Math.PI * i / SIZE));
const REVERSED = Uint16Array.from({ length: SIZE }, (_, i) => {
  let reversed = 0;
  for (let bit = 1; bit < SIZE; bit *= 2, i >>= 1) reversed = 2 * reversed + (i & 1);
  return reversed;
});
// A stationary noise bin's power is exponential: its 20th percentile is -ln(0.8) of its mean.
const PERCENTILE = 0.2, PERCENTILE_TO_MEAN = 1 / -Math.log(1 - PERCENTILE);
const SMOOTHING = 0.98, FLOOR = 10 ** (-15 / 20), RUMBLE_BINS = Math.ceil(70 * SIZE / REFERENCE_SAMPLE_RATE);

/** In-place radix-2 FFT; the inverse is unscaled. @param {Float64Array} re @param {Float64Array} im @param {1|-1} direction */
function fft(re, im, direction) {
  for (let i = 0; i < SIZE; i++) {
    const j = REVERSED[i];
    if (j > i) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let width = 2; width <= SIZE; width *= 2) {
    const half = width / 2, step = SIZE / width;
    for (let start = 0; start < SIZE; start += width) for (let j = 0; j < half; j++) {
      const a = start + j, b = a + half, c = COS[j * step], s = -direction * SIN[j * step];
      const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
}

/** Removes stationary background noise and rumble; clean speech passes nearly unchanged.
 * @param {Float32Array} pcm 24 kHz mono @returns {Float32Array<ArrayBuffer>} */
export function reduceOmniVoiceNoise(pcm) {
  const padded = new Float64Array(Math.ceil((pcm.length + 2 * SIZE) / HOP) * HOP);
  padded.set(pcm, SIZE);
  const frames = (padded.length - SIZE) / HOP + 1;
  const spectra = Array.from({ length: frames }, (_, frame) => {
    const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
    for (let i = 0; i < SIZE; i++) re[i] = padded[frame * HOP + i] * WINDOW[i];
    fft(re, im, 1);
    return { re, im };
  });
  const noise = new Float64Array(BINS), column = new Float64Array(frames);
  for (let bin = 0; bin < BINS; bin++) {
    for (let frame = 0; frame < frames; frame++) column[frame] = spectra[frame].re[bin] ** 2 + spectra[frame].im[bin] ** 2;
    column.sort();
    noise[bin] = Math.max(1e-12, column[Math.floor(PERCENTILE * (frames - 1))] * PERCENTILE_TO_MEAN);
  }
  const output = new Float64Array(padded.length), previous = new Float64Array(BINS);
  for (let frame = 0; frame < frames; frame++) {
    const { re, im } = spectra[frame];
    for (let bin = 0; bin < BINS; bin++) {
      const power = re[bin] ** 2 + im[bin] ** 2;
      // Decision-directed a priori SNR (Ephraim and Malah) suppresses musical noise.
      const snr = SMOOTHING * previous[bin] / noise[bin] + (1 - SMOOTHING) * Math.max(power / noise[bin] - 1, 0);
      const gain = bin < RUMBLE_BINS ? FLOOR : Math.max(FLOOR, snr / (1 + snr));
      previous[bin] = gain * gain * power;
      re[bin] *= gain; im[bin] *= gain;
      if (bin > 0 && bin < SIZE / 2) { re[SIZE - bin] *= gain; im[SIZE - bin] *= gain; }
    }
    fft(re, im, -1);
    for (let i = 0; i < SIZE; i++) output[frame * HOP + i] += re[i] * WINDOW[i] / (2 * SIZE);
  }
  return Float32Array.from(output.subarray(SIZE, SIZE + pcm.length));
}

/** @param {Float32Array<ArrayBuffer>} pcm @param {{signal:AbortSignal}} options */
export async function cleanOmniVoiceSample(pcm, { signal }) {
  signal.throwIfAborted();
  const cleaned = reduceOmniVoiceNoise(pcm);
  if (cleaned.some(sample => !Number.isFinite(sample)) || cleaned.reduce((energy, sample) => energy + sample * sample, 0) < 1e-6 * cleaned.length) {
    throw new Error('Noise cleanup returned silent or invalid audio.');
  }
  return trimOmniVoicePlaybackEdges(cleaned, MIN_SAMPLE_SECONDS * REFERENCE_SAMPLE_RATE);
}
