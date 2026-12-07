import { expect, it } from 'vitest';
import { compareTimesMetrics, compareTimesLayouts } from '../../tooling/scripts/lib/times-metric-gate.mjs';

it('requires exact independently generated advances and all existing glyph names', () => {
  const reference = new Map([['A', 700], ['B', 500]]);
  expect(compareTimesMetrics(new Map(reference), reference)).toMatchObject({ passed: true, missing: [], mismatchCount: 0 });
  expect(compareTimesMetrics(new Map([['A', 701], ['B', 500]]), reference)).toMatchObject({ passed: false, mismatchCount: 1, maximumAbsoluteDelta: 1 });
  expect(compareTimesMetrics(new Map([['B', 500]]), reference)).toMatchObject({ passed: false, missing: ['A'] });
});

it('does not treat an empty or invalid oracle as a successful metric qualification', () => {
  expect(() => compareTimesMetrics(new Map(), new Map())).toThrow(/empty/);
  expect(() => compareTimesMetrics(new Map([['A', NaN]]), new Map([['A', 700]]))).toThrow(/metric/);
  expect(() => compareTimesMetrics(new Map([['A', 700]]), new Map([['A', Infinity]]))).toThrow(/metric/);
});

const layout = (x = .5, y) => ({
  items: [{ str: 'AB', width: 12, height: 12, transform: [12, 0, 0, 12, 50, 700] }],
  commands: [{ op: 'text', matrix: [12, 0, 0, 12, 50, 700], glyphs: [{ text: 'A', x: 0 }, { text: 'B', x, y }] }],
  inspection: { unmappedGlyphs: 0 },
});

it('compares horizontal paint positions with the renderer default of zero for omitted y', () => {
  expect(compareTimesLayouts(layout(), layout(.5, 0), 2)).toMatchObject({
    passed: true, paintPositionsCompared: 2, changedPaintPositions: 0, maximumPaintShiftEm: 0,
  });
  expect(compareTimesLayouts(layout(.51), layout(), 2)).toMatchObject({ passed: false, changedPaintPositions: 1 });
  expect(compareTimesLayouts(layout(.51), layout(), 2).maximumPaintShiftEm).toBeCloseTo(.01, 12);
});

it('refuses nonfinite, missing or incomplete layout evidence instead of emitting null shifts', () => {
  for (const x of [undefined, NaN, Infinity]) {
    const invalid = layout(); invalid.commands[0].glyphs[1].x = x;
    expect(() => compareTimesLayouts(invalid, layout(), 2)).toThrow(/position/);
  }
  expect(() => compareTimesLayouts(layout(.5, null), layout(), 2)).toThrow(/position/);
  expect(() => compareTimesLayouts(layout(), layout(), 3)).toThrow(/count/);
  const invalid = layout(); invalid.items[0].width = NaN;
  expect(() => compareTimesLayouts(invalid, layout(), 2)).toThrow(/geometry/);
  expect(() => compareTimesLayouts({ ...layout(), commands: [] }, layout(), 2)).toThrow(/count/);
});

it('requires selection geometry, text, text matrices and unmapped coverage to match', () => {
  for (const mutate of [
    value => { value.items[0].width += 1; }, value => { value.items[0].str = 'AC'; },
    value => { value.commands[0].matrix[4] += 1; }, value => { value.inspection.unmappedGlyphs += 1; },
  ]) {
    const changed = layout(); mutate(changed);
    expect(compareTimesLayouts(changed, layout(), 2).passed).toBe(false);
  }
});
