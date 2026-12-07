// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { InferenceSession, Tensor } from './browser-inference.js';
import { WasmOcrCompute } from './wasm-ocr-compute.js';
import { recognizePdfOcrNeuralLines } from '../lib/pdf-ocr-neural-batch.js';
import { createWasmOcrRuntime } from './wasm-ocr-runtime.js';
import { boundedPdfOcrVerifier } from '../lib/pdf-ocr-independent.js';
import { defaultLogger } from '../lib/logger.js';

// The second reader is a separately trained original recognizer (different width, seed and training run).
const CHECK_MODEL = '7cbbfbf307304e774c54014f088cf5858e29c17790d2fa2799234fe0b1249aec';
const CHECK_ALPHABET = '345bfc7ae794cf449ff17e008da67923c636c2909273778c4bc263d158cd6daf';
async function read(root, path, expected = null) {
  const response = await fetch(new URL(path, root), { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Packaged independent OCR data unavailable (${response.status}).`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (expected) {
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('');
    if (hash !== expected) throw new Error('Packaged independent OCR learned data are corrupt.');
  }
  return bytes;
}

/** One worker, one bounded arena; GPU verification never loads CPU primary graphs. */
export function createOcrWorkerRuntime(runtimeRoot) {
  const root = new URL(runtimeRoot);
  if (!['chrome-extension:', 'moz-extension:', 'http:', 'https:'].includes(root.protocol)) throw new Error('Invalid OCR worker root.');
  let compute, primary, english, active, closing, closed = false;
  const unavailable = error => defaultLogger.warn('Independent OCR verification was unavailable; primary text retained.', error);
  const getCompute = () => compute ||= read(root, 'native/ocr-engine.wasm').then(bytes => WasmOcrCompute.create(bytes)).catch(error => { compute = null; throw error; });
  const getEnglish = () => english ||= (async () => {
    const [engine, model, letters] = await Promise.all([getCompute(), read(root, 'assets/ocr/line-checker.onnx', CHECK_MODEL), read(root, 'assets/ocr/line-recognizer-alphabet.json', CHECK_ALPHABET)]);
    const alphabet = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(letters));
    if (!Array.isArray(alphabet) || alphabet[0] !== '' || alphabet.at(-1) !== ' ' || alphabet.some(value => typeof value !== 'string')) throw new Error('Invalid OCR second-reader alphabet.');
    const session = await InferenceSession.create(model, { executionProviders: ['wasm'], engine });
    return { session, alphabet, dispose: () => session.release() };
  })().catch(error => { english = null; throw error; });
  const recognizeLine = async source => {
    const { session, alphabet } = await getEnglish();
    const [data] = await recognizePdfOcrNeuralLines([source], { Tensor }, session, alphabet);
    return data;
  };
  const getPrimary = () => primary ||= (async () => createWasmOcrRuntime(runtimeRoot, {
    engine: await getCompute(),
    verifyLine: cancelled => boundedPdfOcrVerifier(recognizeLine, () => closed || cancelled(), unavailable),
  }))().catch(error => { primary = null; throw error; });
  async function run(operation) {
    if (closed || active) throw new Error('OCR worker runtime is closed or busy.');
    active = operation();
    try { const result = await active; if (closed) throw new Error('OCR worker runtime was closed.'); return result; }
    finally { active = null; }
  }
  return {
    recognize(canvas, options) { return run(async () => (await getPrimary()).recognize(canvas, options)); },
    recognizeLine(canvas) { return run(() => recognizeLine(canvas)); },
    dispose() {
      if (closing) return closing;
      closed = true;
      return closing = (async () => {
        await active?.catch(() => null);
        try { await Promise.allSettled([(await primary?.catch(() => null))?.dispose(), (await english?.catch(() => null))?.dispose()]); }
        finally { await (await compute?.catch(() => null))?.dispose(); primary = english = compute = null; }
      })();
    },
  };
}
