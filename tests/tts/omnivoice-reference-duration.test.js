import { expect, it } from 'vitest';
import { durationClass, durationClasses, estimateOmniVoiceFrames } from '../../src/tts/omnivoice/duration.js';
import catalog from '../../src/tts/omnivoice/speaker-data.js';

it.each(['recording', 'recording-derived', undefined])('reproduces a %s reference from its own text', durationSource => {
  const reference = { durationSource, text: 'The morning light fills the room.', frames: 120 };
  expect(estimateOmniVoiceFrames(reference.text, 1, reference)).toBe(120);
  expect(estimateOmniVoiceFrames(reference.text, 1.25, reference)).toBe(96);
});

it('takes every catalog voice\'s pace from its own card', () => {
  for (const speaker of catalog.speakers) {
    const speed = speaker.source?.generation?.speed ?? 1;
    expect(estimateOmniVoiceFrames(speaker.text, speed, speaker)).toBe(speaker.frames);
  }
});

it.each([
  { generationSpeed: 0.8, frames: 250 },
  { generationSpeed: 1.25, frames: 160 },
])('applies speed once when a card was generated at $generationSpeed', ({ generationSpeed, frames }) => {
  const reference = { durationSource: 'recording-derived', text: 'abcdefgh', frames, source: { generation: { speed: generationSpeed } } };
  expect(estimateOmniVoiceFrames(reference.text, generationSpeed, reference)).toBe(frames);
  expect(estimateOmniVoiceFrames(reference.text, 1, reference)).toBe(200);
});

it('gives each utterance a fixed share, so length grows less than in proportion', () => {
  const reference = { text: 'One two three four.', frames: 100 };
  const one = estimateOmniVoiceFrames('One two three four.', 1, reference);
  const two = estimateOmniVoiceFrames('One two three four. One two three four.', 1, reference);
  expect(two).toBeGreaterThan(one * 1.5); expect(two).toBeLessThan(one * 2);
});

it('ignores edge punctuation, format controls and the tatweel', () => {
  expect(estimateOmniVoiceFrames('«Hello there.»', 1)).toBe(estimateOmniVoiceFrames('Hello there', 1));
  expect(estimateOmniVoiceFrames('مــــرحبا', 1)).toBe(estimateOmniVoiceFrames('مرحبا', 1));
  expect(estimateOmniVoiceFrames('re­ad', 1)).toBe(estimateOmniVoiceFrames('read', 1));
});

it('times signs that are read as words like numerals, and quotes as near silence', () => {
  expect(['5', '%', '€', '+', '&'].map(durationClass)).toEqual(['digit', 'digit', 'digit', 'digit', 'digit']);
  expect(['(', '"', '©'].map(durationClass)).toEqual(['quiet', 'quiet', 'quiet']);
  expect([',', '.', '—'].map(durationClass)).toEqual(['pause', 'pause', 'pause']);
  expect(durationClasses('  ¿Qué? ')).toEqual(['Latin', 'Latin', 'Latin']);
  expect(durationClasses('(5%).')).toEqual(['digit', 'digit']);
});

it.each([
  ['ሰ', 'ひ', 'カ'], ['অ', 'क', 'ก'], ['ܐ', 'ب', 'ש'], ['Ա', 'a', 'д'],
])('times unfitted %s between its family members %s and %s', (borrowed, first, second) => {
  const frames = char => estimateOmniVoiceFrames(char.repeat(40), 1);
  expect(typeof durationClass(borrowed)).toBe('number');
  expect(frames(borrowed)).toBeGreaterThanOrEqual(Math.min(frames(first), frames(second)));
  expect(frames(borrowed)).toBeLessThanOrEqual(Math.max(frames(first), frames(second)));
});
