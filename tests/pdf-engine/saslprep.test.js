import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { preparePdfPassword } from '../../src/pdf/saslprep.js';

// Preserve lone-surrogate inputs that the bundler's JSON parser rejects.
const oracle = JSON.parse(readFileSync(new URL('./fixtures/saslprep-python.json', import.meta.url), 'utf8'));

describe('PDF password preparation on platform Unicode data', () => {
  it('implements the RFC4013 mapping and case preservation examples', () => {
    expect(preparePdfPassword('I­X')).toBe('IX'); expect(preparePdfPassword('Ⅸ')).toBe('IX');
    expect(preparePdfPassword('ª')).toBe('a'); expect(preparePdfPassword('USER')).toBe('USER');
    expect(preparePdfPassword('x  ​y')).toBe('x  y');
    expect(preparePdfPassword('ا1ا')).toBe('ا1ا');
    expect(preparePdfPassword('각')).toBe('각');
  });
  it('leaves prohibited passwords to fail key verification instead of rejecting them up front', () => {
    for (const value of ['\u0007', 'ا1', '', '\u{1f600}']) expect(preparePdfPassword(value)).toBe(value);
  });
  it('agrees with an independent Python Unicode3.2/stringprep oracle on every password that oracle accepts', () => {
    expect(oracle.unicodeVersion).toBe('3.2.0');
    const accepted = oracle.samples.filter(sample => !sample.invalid);
    expect(accepted.length).toBeGreaterThan(300);
    for (const sample of accepted) expect(preparePdfPassword(sample.input)).toBe(sample.prepared);
  });
  it('bounds large input', () => {
    expect(() => preparePdfPassword('x'.repeat(65537))).toThrow(expect.objectContaining({ code: 'pdf_limit' }));
    expect(() => preparePdfPassword(7)).toThrow(expect.objectContaining({ code: 'pdf_corrupt' }));
  });
});
