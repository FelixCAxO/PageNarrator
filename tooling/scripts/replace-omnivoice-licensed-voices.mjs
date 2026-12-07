// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Retires voice cards from datasets with attribution or share-alike terms and fills the gaps with
// voices OmniVoice designed from a gender cue alone. See docs/omnivoice-fixed-voices.md.
//   --phase=select: screened designed pool -> selected cards and a plan for their scoring clips
//   --phase=write:  scored clips -> speaker-data.js and omnivoice-voice-scores.json
import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import catalog from '../../src/tts/omnivoice/speaker-data.js';
import { getOmniVoiceVoiceId } from '../../src/tts/omnivoice/voice-id.js';
import { selectOmniVoiceSpeakers, toOmniVoiceCatalogEntry, getOmniVoicePlaybackSeed } from './lib/omnivoice-speaker-selection.mjs';
import qualityTexts from '../../tests/fixtures/omnivoice-language-quality.json' with { type: 'json' };

const option = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const pool = option('pool') ?? 'artifacts/omnivoice-design-pool-v106', phase = option('phase');
const RETIRED = ['JVNV', 'AISHELL/AISHELL-3', 'SpiCE', 'facebook/multilingual_librispeech', 'LibriTTS-R', 'language-and-voice-lab/samromur_asr', 'google/fleurs'];
const MINIMUM = { speech: 2.5, background: 2, overall: 2.5, maximumCer: 0.10 };
// A language left without voices gets a full set; a thinned one keeps at least a small choice.
const FULL = 10, FLOOR = 3;
const json = async path => JSON.parse(await readFile(path, 'utf8'));
// analyze-omnivoice-reference-bank.py writes one reference-analysis-N.json per shard.
const analysed = async directory => new Map((await Promise.all((await readdir(directory)).filter(name => /^reference-analysis-\d+\.json$/u.test(name))
  .map(name => json(`${directory}/${name}`)))).flat().map(row => [row.id, row]));
const reasons = row => [row.signal.physicalFailure && 'signal',
  (row.signal.dnsmos.speech < MINIMUM.speech || row.signal.dnsmos.background < MINIMUM.background || row.signal.dnsmos.overall < MINIMUM.overall) && 'acoustics',
  !(row.recognition?.cer <= MINIMUM.maximumCer) && 'transcript', row.style.expectedMargin <= 0 && 'style'].filter(Boolean);

const kept = catalog.speakers.filter(speaker => !RETIRED.includes(speaker.source?.dataset));
assert.ok(kept.every(speaker => speaker.source.license === 'CC0-1.0'), 'Only CC0 recording-derived cards remain');

if (phase === 'select') {
  const candidates = (await json(`${pool}/speakers.json`)).speakers;
  const analysis = await analysed(`${pool}-analysis`);
  const selected = [], jobs = [], coverage = [];
  for (const [lang, gender] of new Set(candidates.map(speaker => `${speaker.lang}|${speaker.gender}`)).values().map(key => key.split('|'))) {
    const remaining = kept.filter(speaker => speaker.lang === lang && speaker.gender === gender);
    const needed = remaining.length ? Math.max(0, FLOOR - remaining.length) : FULL;
    const passing = candidates.filter(speaker => speaker.lang === lang && speaker.gender === gender).map(speaker => {
      const result = analysis.get(speaker.id);
      assert.equal(result?.speakerHash, speaker.hash, `Missing analysis for ${speaker.id}`);
      return { speaker, result, reasons: reasons(result) };
    });
    coverage.push({ lang, gender, kept: remaining.length, needed, passing: passing.filter(item => !item.reasons.length).length });
    if (!needed) continue;
    const chosen = selectOmniVoiceSpeakers(passing.filter(item => !item.reasons.length), needed);
    let next = Math.max(0, ...catalog.speakers.filter(speaker => speaker.lang === lang && speaker.gender === gender && !RETIRED.includes(speaker.source?.dataset)).map(speaker => speaker.variation));
    for (const { speaker, result } of chosen) {
      const variation = ++next;
      const card = toOmniVoiceCatalogEntry({ ...speaker, id: `${lang}-${gender}-${variation}`, variation, source: { kind: 'generated', generation: {
        modelId: 'MarkShark2/omnivoice-onnx-kv-b1-fp16', modelRevision: catalog.modelRevision, lang, seed: speaker.seed, numStep: speaker.numStep,
        guidanceScale: speaker.guidanceScale, speed: speaker.speed, pronunciationVariant: null, instruct: speaker.instruct,
        nativeGeneratedCodes: true, generatedWavSha256: result.wavSha256 } } });
      selected.push({ card, poolId: speaker.id, analysis: result });
      // Score clips use playback's settings: the card as reference, its playback seed and the gender cue.
      jobs.push({ id: `${getOmniVoiceVoiceId(card)}-new`, lang, gender, seed: getOmniVoicePlaybackSeed(card), variation, referenceKey: speaker.id,
        instruct: gender, text: qualityTexts.languages[lang] });
    }
  }
  assert.ok(coverage.every(group => group.passing >= group.needed), `Not enough passing designed voices: ${JSON.stringify(coverage)}`);
  await writeFile(`${pool}-selected.json`, JSON.stringify({ minimum: MINIMUM, coverage, selected }, null, 2) + '\n');
  await writeFile(`${pool}-score-plan.json`, JSON.stringify({ jobs }, null, 2) + '\n');
  console.log(JSON.stringify({ retired: catalog.speakers.length - kept.length, kept: kept.length, selected: selected.length, coverage }));
} else if (phase === 'write') {
  const { selected } = await json(`${pool}-selected.json`);
  const clips = (await json(`${pool}-scores/speakers.json`)).speakers;
  const clipAnalysis = await analysed(`${pool}-scores-analysis`);
  const scoreFile = 'tooling/config/omnivoice-voice-scores.json', scores = await json(scoreFile);
  const keptIds = new Set(kept.map(getOmniVoiceVoiceId));
  scores.voices = Object.fromEntries(Object.entries(scores.voices).filter(([id]) => keptIds.has(id)));
  for (const { card, analysis } of selected) {
    const id = getOmniVoiceVoiceId(card), clip = clips.find(speaker => speaker.id === `${id}-new`), heard = clipAnalysis.get(`${id}-new`);
    assert.equal(heard?.speakerHash, clip?.hash, `Missing scoring clip for ${id}`);
    const similarity = analysis.embedding.reduce((sum, value, index) => sum + value * heard.embedding[index], 0);
    const originalQuality = analysis.signal.dnsmos.overall, newQuality = heard.signal.dnsmos.overall;
    scores.voices[id] = { hash: card.hash, similarity: +similarity.toFixed(6), originalQuality: +originalQuality.toFixed(6), newQuality: +newQuality.toFixed(6),
      reviewFlags: [...(originalQuality - newQuality >= 0.1 ? ['quality-score-drop'] : []), ...(!(heard.recognition?.cer <= MINIMUM.maximumCer) ? ['content-review'] : [])] };
  }
  const speakers = [...kept, ...selected.map(item => item.card)];
  await writeFile('src/tts/omnivoice/speaker-data.js', `// Generated OmniVoice voice cards. See docs/omnivoice-fixed-voices.md.\nexport default {\n  "version":${catalog.version},\n  "modelRevision":${JSON.stringify(catalog.modelRevision)},\n  "speakers":[\n${speakers.map(speaker => `    ${JSON.stringify(speaker)}`).join(',\n')}\n  ]\n};\n`);
  await writeFile(scoreFile, `{\n  "about":${JSON.stringify(scores.about)},\n  "metrics":${JSON.stringify(scores.metrics)},\n  "scoringAssets":${JSON.stringify(scores.scoringAssets)},\n  "voices":{\n${Object.entries(scores.voices).map(([id, score]) => `    ${JSON.stringify(id)}:${JSON.stringify(score)}`).join(',\n')}\n  }\n}\n`);
  console.log(JSON.stringify({ speakers: speakers.length, designed: selected.length, scores: Object.keys(scores.voices).length }));
} else throw new Error('Use --phase=select or --phase=write [--pool=DIRECTORY]');
