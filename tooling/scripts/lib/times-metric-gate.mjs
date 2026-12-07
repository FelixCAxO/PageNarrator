// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Evaluation only. Never imported by the original font generator.
export function compareTimesMetrics(actual, reference) {
  if (!(actual instanceof Map) || !(reference instanceof Map) || !reference.size) throw new Error('Invalid or empty Times metric oracle');
  for (const map of [actual, reference]) for (const [name, width] of map)
    if (typeof name !== 'string' || !Number.isFinite(width)) throw new Error('Invalid Times metric comparison value');
  const missing = [], rows = [];
  for (const [name, expected] of reference) {
    if (!actual.has(name)) { missing.push(name); continue; }
    const candidate = actual.get(name); rows.push({ name, reference: expected, candidate, delta: candidate - expected });
  }
  const mismatches = rows.filter(row => row.delta !== 0);
  return { passed: !missing.length && !mismatches.length, requiredGlyphs: reference.size, candidateGlyphs: actual.size,
    missing, compared: rows.length, matched: rows.length - mismatches.length, mismatchCount: mismatches.length,
    maximumAbsoluteDelta: mismatches.reduce((maximum, row) => Math.max(maximum, Math.abs(row.delta)), 0), rows };
}

export function compareTimesLayouts(actual, reference, requiredGlyphs) {
  if (!Number.isSafeInteger(requiredGlyphs) || requiredGlyphs <= 0) throw new Error('Invalid required glyph count');
  const evidence = value => {
    if (!Array.isArray(value.items) || !value.items.length || !Array.isArray(value.commands)) throw new Error('Missing layout geometry');
    const matrix = value => Array.isArray(value) && value.length === 6 && value.every(Number.isFinite);
    const items = value.items.map(({ str, width, height, transform }) => {
      if (typeof str !== 'string' || ![width, height].every(Number.isFinite) || !matrix(transform)) throw new Error('Invalid selection geometry');
      return { str, width, height, transform };
    });
    const commands = value.commands.filter(command => command.op === 'text');
    const positions = commands.flatMap(command => {
      if (!matrix(command.matrix) || !Array.isArray(command.glyphs)) throw new Error('Invalid paint geometry');
      return command.glyphs.map(({ x, y = 0 }) => {
        if (![x, y].every(Number.isFinite)) throw new Error('Invalid glyph paint position');
        return [x, y];
      });
    });
    if (positions.length !== requiredGlyphs) throw new Error('Incomplete glyph paint count');
    if (!Number.isSafeInteger(value.inspection?.unmappedGlyphs) || value.inspection.unmappedGlyphs < 0) throw new Error('Missing unmapped glyph count');
    return { items, positions, matrices: commands.map(command => command.matrix), unmapped: value.inspection.unmappedGlyphs };
  };
  const a = evidence(actual), b = evidence(reference);
  let changedPaintPositions = 0, maximumPaintShiftEm = 0;
  for (let i = 0; i < requiredGlyphs; ++i) {
    const shift = Math.max(Math.abs(a.positions[i][0] - b.positions[i][0]), Math.abs(a.positions[i][1] - b.positions[i][1]));
    if (shift !== 0) ++changedPaintPositions;
    maximumPaintShiftEm = Math.max(maximumPaintShiftEm, shift);
  }
  const textEqual = a.items.map(item => item.str).join('') === b.items.map(item => item.str).join('');
  const itemGeometryEqual = JSON.stringify(a.items) === JSON.stringify(b.items);
  const paintMatricesEqual = JSON.stringify(a.matrices) === JSON.stringify(b.matrices), unmappedGlyphsEqual = a.unmapped === b.unmapped;
  return { passed: textEqual && itemGeometryEqual && paintMatricesEqual && unmappedGlyphsEqual && !changedPaintPositions,
    textEqual, itemGeometryEqual, paintMatricesEqual, paintPositionsCompared: requiredGlyphs, changedPaintPositions,
    maximumPaintShiftEm, candidateTextWidth: a.items.reduce((sum, item) => sum + item.width, 0),
    referenceTextWidth: b.items.reduce((sum, item) => sum + item.width, 0), unmappedGlyphsEqual };
}
