// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Synthesizes identical OmniVoice requests with the current runtime and a baseline checkout so only the duration
// estimate differs; tooling/scripts/score-omnivoice-duration-audio.py then transcribes both arms.
// Usage: node tooling/scripts/compare-omnivoice-duration-audio.mjs --spans=SPANS.jsonl --baseline-root=DIR --output=DIR
// DIR for the baseline is a worktree inside this repository, e.g. `git worktree add --detach tmp/duration-baseline COMMIT`.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, relative, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';
import manifest from '../../tests/fixtures/browser-speech-models.json' with { type: 'json' };
import catalog from '../../src/tts/omnivoice/speaker-data.js';
import { waveBytes } from './lib/kokoro-speech-acceptance.mjs';
import { browserAdapterConfiguration } from './lib/browser-adapter.mjs';

const argument = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const root = process.cwd(), output = resolve(argument('output') ?? ''), baselineRoot = resolve(argument('baseline-root') ?? '');
if (!argument('spans') || !argument('output') || !argument('baseline-root') || !baselineRoot.startsWith(root + sep)) {
  throw new Error('Use --spans=SPANS.jsonl --baseline-root=DIR (inside this repository) --output=DIR.');
}
const digest = value => createHash('sha256').update(value).digest('hex');
const rows = readFileSync(argument('spans'), 'utf8').trim().split('\n').map(line => JSON.parse(line))
  // Same held-out half as fit-omnivoice-duration.mjs.
  .filter(row => createHash('sha256').update(row.speaker).digest()[0] % 2 === 1).sort((a, b) => digest(a.id).localeCompare(digest(b.id)));
// Original sentences for catalog languages without CC0 transcripts here.
const AUTHORED = {
  en: ['Thank you.', 'See you soon.', 'The library opens at nine and closes late on Thursdays.',
    'She folded the map carefully and put it back in her bag.', 'Rain kept falling on the old roof all through the night.',
    'We walked along the river until the bridge came into view.'],
  sv: ['Tack så mycket.', 'Vi ses snart.', 'Biblioteket öppnar klockan nio och stänger sent på torsdagar.',
    'Hon vek ihop kartan noga och stoppade den i väskan.', 'Regnet fortsatte att falla på det gamla taket hela natten.',
    'Vi gick längs ån tills bron syntes.'],
};
const languages = [...new Set(catalog.speakers.map(speaker => speaker.lang))].sort();
const jobs = languages.flatMap(lang => {
  // Complete sentences where possible; Slovak only has VoxPopuli segments here.
  const pool = rows.filter(row => row.lang === lang && (row.pool !== 'voxpopuli' || lang === 'sk'));
  // Languages with few held-out clips fall back to their shortest sentences and to whatever else remains.
  const byLength = [...pool].sort((a, b) => a.span - b.span);
  const shortRows = pool.filter(row => row.span < 2.2).slice(0, 2), shortFallback = shortRows.length < 2 ? byLength.slice(0, 2) : shortRows;
  const rest = pool.filter(row => !shortFallback.includes(row));
  const mediumRows = rest.filter(row => row.span >= 3 && row.span <= 6).slice(0, 4);
  const short = AUTHORED[lang]?.slice(0, 2) ?? shortFallback.map(row => row.text);
  const medium = AUTHORED[lang]?.slice(2) ?? (mediumRows.length < 4 ? rest.slice(0, 4) : mediumRows).map(row => row.text);
  if (short.length < 2 || medium.length < 4) { console.warn(`Skipping ${lang}: too few held-out sentences.`); return []; }
  const texts = [...short, ...medium.slice(0, 2), [medium[0], medium[2], medium[3]].join(' '), [medium[1], medium[3], medium[2]].join(' ')];
  return ['female', 'male'].flatMap(gender => texts.map((text, index) => ({ id: `${lang}-${gender}-${index}`, lang, gender, text,
    kind: index < 2 ? 'short' : index < 4 ? 'medium' : 'long' })));
});

const modelRoot = resolve('.cache/engine-models', manifest.modelId);
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
    if (pathname === '/') { response.writeHead(200, { ...headers, 'Content-Type': 'text/html' }); response.end('<!doctype html><title>Duration A/B</title>'); return; }
    const model = manifest.files.find(file => pathname === `/models/${file.path}`);
    if (model) { response.writeHead(200, { ...headers, 'Content-Type': 'application/octet-stream' }); createReadStream(resolve(modelRoot, model.path)).pipe(response); return; }
    const filename = resolve(root, `.${pathname}`), type = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' }[extname(filename)];
    if (!filename.startsWith(root + sep) || !type) { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { ...headers, 'Content-Type': type }); response.end(await readFile(filename));
  } catch { response.writeHead(404); response.end(); }
});
let browser;
try {
  await mkdir(output, { recursive: true });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  browser = await chromium.launch({ channel: 'chromium', headless: true, args: browserAdapterConfiguration().args });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const results = [];
  await page.exposeFunction('saveClip', async ({ pcm, ...clip }) => {
    await writeFile(resolve(output, `${clip.id}.${clip.arm}.wav`), waveBytes(Float32Array.from(pcm)));
    results.push(clip);
    console.log(JSON.stringify(clip));
  });
  for (const [arm, base] of [['candidate', ''], ['baseline', `/${relative(root, baselineRoot).replaceAll('\\', '/')}`]]) {
    await page.evaluate(async ({ arm, base, jobs }) => {
      const [{ createOmniVoiceRuntime }, { BytePairTokenizer }, inference, { createOmniVoiceRequest }] = await Promise.all([
        `${base}/src/tts/omnivoice/runtime.js`, `${base}/src/engines/bytepair-tokenizer.js`, `${base}/src/engines/browser-inference.js`,
        `${base}/src/lib/omnivoice-settings.js`].map(file => import(new URL(file, location.href).href)));
      const tokenizer = new BytePairTokenizer(await (await fetch('/models/tokenizer.json')).json(), await (await fetch('/models/tokenizer_config.json')).json());
      const runtime = createOmniVoiceRuntime({ ort: inference, decoderRuntime: inference, tokenizer, fetch: fetch.bind(globalThis) });
      try {
        await runtime.init(`${location.origin}/models`);
        for (const job of jobs) {
          const request = createOmniVoiceRequest(job.text, { detectCode: job.lang, omniVoice: { gender: job.gender, variation: 1, whisper: false } });
          const { pcm } = await runtime.synthesize(request);
          await globalThis.saveClip({ ...job, arm, speakerId: request.speakerId, frames: pcm.length / 960, pcm: Array.from(pcm) });
        }
      } finally { await runtime.dispose(); }
    }, { arm, base, jobs });
  }
  await writeFile(resolve(output, 'clips.json'), `${JSON.stringify({ model: manifest.revision, baselineRoot: relative(root, baselineRoot), browser: browser.version(), clips: results }, null, 2)}\n`);
} finally { await browser?.close(); await new Promise(done => server.close(done)); }
