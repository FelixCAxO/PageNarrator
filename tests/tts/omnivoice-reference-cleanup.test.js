import { expect, it } from 'vitest';
import { cleanOmniVoiceSample, reduceOmniVoiceNoise } from '../../src/tts/omnivoice/reference-cleanup.js';

const RATE = 24_000;
// Deterministic white noise so the bounds below are stable.
function noise(length, amplitude) {
  let state = 12345;
  return Float32Array.from({ length }, () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return amplitude * (state / 2 ** 31 - 1);
  });
}
// Voiced bursts (200 Hz harmonics) every other half second stand in for speech with pauses.
function bursts(length) {
  return Float32Array.from({ length }, (_, i) => Math.floor(i / (RATE / 2)) % 2 ? 0
    : 0.2 * Math.sin(2 * Math.PI * 200 * i / RATE) + 0.1 * Math.sin(2 * Math.PI * 600 * i / RATE) + 0.05 * Math.sin(2 * Math.PI * 1400 * i / RATE));
}
const energy = (pcm, from, to) => pcm.subarray(from, to).reduce((sum, sample) => sum + sample * sample, 0) / (to - from);
const decibels = ratio => 10 * Math.log10(ratio);

it('removes stationary background noise in pauses and keeps speech energy', () => {
  const speech = bursts(5 * RATE), hiss = noise(5 * RATE, 0.03);
  const noisy = speech.map((sample, i) => sample + hiss[i]);
  const cleaned = reduceOmniVoiceNoise(noisy);
  expect(cleaned).toHaveLength(noisy.length);
  // Pause at 1.5–2 s; voiced burst at 2–2.5 s (steady state, away from onsets).
  const pause = [1.6 * RATE, 1.9 * RATE], voiced = [2.1 * RATE, 2.4 * RATE];
  expect(decibels(energy(noisy, ...pause) / energy(cleaned, ...pause))).toBeGreaterThan(10);
  expect(Math.abs(decibels(energy(cleaned, ...voiced) / energy(speech, ...voiced)))).toBeLessThan(1);
});

it('passes clean speech through nearly unchanged', () => {
  const speech = bursts(4 * RATE);
  const cleaned = reduceOmniVoiceNoise(speech);
  let error = 0;
  for (let i = 0; i < speech.length; i++) error += (cleaned[i] - speech[i]) ** 2;
  expect(decibels(energy(speech, 0, speech.length) / (error / speech.length))).toBeGreaterThan(30);
});

it('rejects silence and honours cancellation', async () => {
  await expect(cleanOmniVoiceSample(new Float32Array(3 * RATE), { signal: new AbortController().signal })).rejects.toThrow('silent or invalid');
  const controller = new AbortController();
  controller.abort();
  await expect(cleanOmniVoiceSample(bursts(3 * RATE), { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  const cleaned = await cleanOmniVoiceSample(bursts(4 * RATE), { signal: new AbortController().signal });
  expect(cleaned.length).toBeGreaterThanOrEqual(3 * RATE);
});
