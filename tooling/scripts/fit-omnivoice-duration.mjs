// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Fits src/tts/omnivoice/duration.js weights to CC0 speech spans (tooling/scripts/measure-omnivoice-speech-spans.py)
// and compares the result with a previous estimator on held-out speakers.
// Usage: node tooling/scripts/fit-omnivoice-duration.mjs --spans=SPANS.jsonl [--write] [--baseline=COMMIT] [--report=FILE]
// --write stores the fitted weights in src/tts/omnivoice/duration.js before scoring.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { durationClasses } from '../../src/tts/omnivoice/duration.js';

const DURATION_SOURCE = new URL('../../src/tts/omnivoice/duration.js', import.meta.url);

const argument = (name, fallback) => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const spans = argument('spans');
if (!spans) throw new Error('Use --spans=SPANS.jsonl [--baseline=COMMIT] [--report=FILE].');
const rows = readFileSync(spans, 'utf8').trim().split('\n').map(line => JSON.parse(line));
// Speakers, not clips, are split so no held-out voice was seen during fitting.
const heldOut = row => createHash('sha256').update(row.speaker).digest()[0] % 2 === 1;
const group = row => `${row.pool}/${row.lang}`;
// VoxPopuli rows are segments cut from running speech; the other pools hold complete read sentences.
const complete = row => row.pool !== 'voxpopuli';
// These pools hold several clips per speaker, so a speaker's own pace can be separated from the text.
const multiClip = row => ['voxpopuli', 'cv17-speakers'].includes(row.pool);

/** @param {any[]} sample */
function features(sample) {
  return sample.map(row => {
    const counts = new Map(complete(row) ? [['intercept', 1]] : []);
    let fixed = 0;
    for (const item of durationClasses(row.text)) {
      if (typeof item === 'number') fixed += item;
      else counts.set(item, (counts.get(item) ?? 0) + 1);
    }
    return { row, counts, fixed };
  });
}

/** Non-negative weights minimizing group-balanced squared log error by damped Gauss-Newton. Speakers with several
 * clips get their own speaking-rate offset, because playback divides by a reference of the same voice; single-clip
 * pools keep absolute error and so fix each script's scale. */
function fit(sample) {
  const keys = [...new Set(sample.flatMap(item => [...item.counts.keys()]))];
  const sizes = sample.reduce((map, item) => map.set(group(item.row), (map.get(group(item.row)) ?? 0) + 1), new Map());
  const balance = sample.map(item => 1 / sizes.get(group(item.row)));
  const members = [...sample.reduce((map, item, i) => multiClip(item.row)
    ? map.set(item.row.speaker, [...(map.get(item.row.speaker) ?? []), i]) : map, new Map()).values()];
  /** @param {number[]} values */
  const centered = values => { const out = [...values]; for (const ids of members) {
    const total = ids.reduce((sum, i) => sum + balance[i], 0), mean = ids.reduce((sum, i) => sum + balance[i] * values[i], 0) / total;
    for (const i of ids) out[i] -= mean;
  } return out; };
  let weights = keys.map(key => key === 'intercept' ? 0.2 : 0.08);
  const predict = (item, w) => keys.reduce((sum, key, k) => sum + w[k] * (item.counts.get(key) ?? 0), item.fixed);
  const residuals = w => sample.map(item => Math.log(predict(item, w) / item.row.span));
  const loss = w => centered(residuals(w)).reduce((sum, r, i) => sum + balance[i] * r * r, 0);
  let damping = 1e-3, current = loss(weights);
  for (let iteration = 0; iteration < 500; iteration++) {
    const normal = keys.map(() => new Float64Array(keys.length)), gradient = new Float64Array(keys.length);
    const residual = centered(residuals(weights));
    const columns = keys.map(key => centered(sample.map(item => (item.counts.get(key) ?? 0) / predict(item, weights))));
    sample.forEach((item, i) => {
      const jacobian = columns.map(column => column[i]);
      jacobian.forEach((a, j) => { gradient[j] += balance[i] * a * residual[i]; jacobian.forEach((b, k) => { normal[j][k] += balance[i] * a * b; }); });
    });
    const system = normal.map((row, j) => [...row.map((value, k) => value + (j === k ? damping * (value || 1) : 0)), -gradient[j]]);
    for (let p = 0; p < keys.length; p++) {
      const pivot = system[p][p] || 1e-12;
      for (let r = 0; r < keys.length; r++) if (r !== p) {
        const factor = system[r][p] / pivot;
        for (let c = p; c <= keys.length; c++) system[r][c] -= factor * system[p][c];
      }
    }
    const candidate = weights.map((w, k) => Math.max(1e-6, w + system[k][keys.length] / (system[k][k] || 1e-12)));
    const next = loss(candidate);
    if (next < current) {
      const done = current - next < 1e-12;
      weights = candidate; current = next; damping = Math.max(damping / 3, 1e-9);
      if (done) break;
    } else damping *= 4;
  }
  return { weights: Object.fromEntries(keys.map((key, k) => [key, Number(weights[k].toFixed(4))])), loss: current };
}

/** Mean and median absolute log error of predicted against measured frames, and the mean signed error (bias). */
function score(pairs, estimate) {
  const signed = pairs.map(([reference, target]) => Math.log(estimate(target, reference) / (target.span * 25)));
  const errors = signed.map(Math.abs).sort((a, b) => a - b), round = value => Number(value.toFixed(4));
  return errors.length ? { pairs: errors.length, mean: round(errors.reduce((a, b) => a + b, 0) / errors.length),
    median: round(errors[errors.length >> 1]), bias: round(signed.reduce((a, b) => a + b, 0) / signed.length) } : { pairs: 0 };
}

const training = features(rows.filter(row => !heldOut(row)));
const result = fit(training);
console.log(JSON.stringify(result.weights));
if (process.argv.includes('--write')) {
  const order = ['intercept', 'space', 'pause', 'quiet', 'digit', 'mark'];
  const entries = [...order, ...Object.keys(result.weights).filter(key => !order.includes(key))].map(key => `${key}: ${result.weights[key] ?? 0}`);
  const lines = entries.reduce((out, entry) => (out.at(-1).length + entry.length > 110 ? out.push(`  ${entry},`) : out[out.length - 1] += ` ${entry},`, out), ['']);
  const source = readFileSync(DURATION_SOURCE, 'utf8').replace(/const SECONDS = Object\.freeze\(\{[\s\S]*?\}\);/u,
    `const SECONDS = Object.freeze({\n${lines.filter(Boolean).map(line => line.startsWith('  ') ? line : `  ${line.trim()}`).join('\n')}\n});`);
  writeFileSync(DURATION_SOURCE, source);
}
// Score whatever weights the module now holds.
const { estimateOmniVoiceFrames } = await import(`${DURATION_SOURCE.href}?fit=${Date.now()}`);

const evaluation = rows.filter(heldOut);
const byKey = (sample, key) => sample.reduce((map, row) => map.set(key(row), [...(map.get(key(row)) ?? []), row]), new Map());
// Same-speaker sentence pairs match playback with a voice's own reference; single-clip pools pair speakers of one language.
const pairs = [...byKey(evaluation, row => multiClip(row) ? row.speaker : group(row)).values()]
  .flatMap(sample => sample.sort((a, b) => a.id.localeCompare(b.id)).slice(1).map((target, i) => [sample[i], target]));
const subsets = {
  all: () => true,
  sameSpeakerSentences: ([, target]) => target.pool === 'cv17-speakers',
  sameSpeakerSegments: ([, target]) => target.pool === 'voxpopuli',
  crossSpeaker: ([, target]) => !multiClip(target),
  shortTarget: ([, target]) => target.span < 2,
  digits: ([, target]) => /\p{N}/u.test(target.text),
  punctuationHeavy: ([, target]) => (target.text.match(/\p{P}/gu)?.length ?? 0) >= 4,
  ...Object.fromEntries([[0, 1.5], [1.5, 2.5], [2.5, 4], [4, 6], [6, Infinity]].map(([low, high]) => [`sentences${low}to${high}s`,
    ([, target]) => target.pool === 'cv17-speakers' && target.span >= low && target.span < high])),
};
// Card-like: each held-out Common Voice speaker's longest text is the reference for their other sentences.
const bins = [[0, 1.5], [1.5, 2.5], [2.5, 4], [4, Infinity]];
const cardPairs = [...byKey(evaluation.filter(row => row.pool === 'cv17-speakers'), row => row.speaker).values()].flatMap(sample => {
  const [reference, ...targets] = [...sample].sort((a, b) => [...b.text].length - [...a.text].length || a.id.localeCompare(b.id));
  return targets.map(target => [reference, target]);
});
const recorded = reference => ({ durationSource: 'recording', text: reference.text, frames: Math.round(reference.span * 25) });
const candidate = {
  reference: (target, reference) => estimateOmniVoiceFrames(target.text, 1, recorded(reference)),
  absolute: target => estimateOmniVoiceFrames(target.text, 1),
};
const compare = async estimator => Object.fromEntries([
  ...Object.entries(subsets).map(([name, keep]) => [`reference.${name}`, score(pairs.filter(keep), estimator.reference)]),
  ...bins.map(([low, high]) => [`cardLike.${low}to${high}s`,
    score(cardPairs.filter(([, target]) => target.span >= low && target.span < high), estimator.reference)]),
  ...[...byKey(pairs, ([, target]) => group(target))].map(([name, sample]) => [`reference.${name}`, score(sample, estimator.reference)]),
  ['absolute.all', score(evaluation.filter(complete).map(target => [null, target]), estimator.absolute)],
  ...[...byKey(evaluation.filter(complete), group)].map(([name, sample]) => [`absolute.${name}`, score(sample.map(target => [null, target]), estimator.absolute)]),
]);

const report = { spans, clips: rows.length, training: training.length, heldOut: evaluation.length, pairs: pairs.length,
  loss: Number(result.loss.toFixed(6)), weights: result.weights, candidate: await compare(candidate) };
const baselineCommit = argument('baseline');
if (baselineCommit) {
  // The retired estimator is read from history so its constants stay out of the working tree.
  const source = execFileSync('git', ['show', `${baselineCommit}:src/tts/omnivoice/runtime.js`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const start = source.indexOf('const SCRIPT_WEIGHTS'), end = source.indexOf('/** @param {number} total @param {number} steps */');
  if (start < 0 || end < start) throw new Error(`No duration estimator in ${baselineCommit}.`);
  const { estimateOmniVoiceFrames: previous } = await import(`data:text/javascript;base64,${Buffer.from(source.slice(start, end)).toString('base64')}`);
  report.baseline = { commit: baselineCommit, ...await compare({
    reference: (target, reference) => previous(target.text, 1, recorded(reference)),
    absolute: target => previous(target.text, 1),
  }) };
}
const reportPath = argument('report');
if (reportPath) writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
for (const name of Object.keys(report.candidate).filter(name => !name.includes('/'))) {
  console.log(name.padEnd(28), JSON.stringify(report.candidate[name]), report.baseline ? JSON.stringify(report.baseline[name]) : '');
}
