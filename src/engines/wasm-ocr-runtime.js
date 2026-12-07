// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { InferenceSession, Tensor } from './browser-inference.js';
import { WasmOcrCompute } from './wasm-ocr-compute.js';
import { detectPdfOcrLines, recognizePdfOcrDetectedLines } from '../lib/pdf-ocr-detector.js';
import { orderPdfOcrMarginalLines } from '../lib/pdf-ocr-lines.js';
import { initializeNativeKernels } from '../lib/native-kernels.js';

const FILES = Object.freeze({
  'line-detector.onnx': 'fc31e23e48e0442a401c8db988f98c1575b388d2d9b1a304250a1f062e840b26',
  'line-recognizer.onnx': '0a9b059a1609e7c29c91c4cb325c391eb6ec56699707e1fb35095d1d292f6c2a',
  'line-recognizer-alphabet.json': '345bfc7ae794cf449ff17e008da67923c636c2909273778c4bc263d158cd6daf',
});

async function fetchData(url, expectedHash = null) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Packaged OCR data unavailable (${response.status}). Reinstall or retry the extension.`);
  const bytes = await response.arrayBuffer();
  if (expectedHash) {
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(value => value.toString(16).padStart(2, '0')).join('');
    if (hash !== expectedHash) throw new Error('Packaged OCR model data are corrupt. Reinstall the extension.');
  }
  return bytes;
}

/** One English CPU fallback, using the same original models as the GPU path. */
export async function createWasmOcrRuntime(runtimeRoot, { engine: sharedEngine = null, verifyLine = null } = {}) {
  const root = new URL(runtimeRoot);
  if (!['chrome-extension:', 'moz-extension:', 'http:', 'https:'].includes(root.protocol)) throw new Error('Invalid OCR runtime root.');
  let engine, detector, recognizer;
  try {
    const [wasm, ...models] = await Promise.all([
      sharedEngine ? null : fetchData(new URL('native/ocr-engine.wasm', root)),
      ...Object.entries(FILES).map(([file, hash]) => fetchData(new URL(`assets/ocr/${file}`, root), hash)),
    ]);
    engine = sharedEngine || await WasmOcrCompute.create(wasm);
    detector = await InferenceSession.create(models[0], { executionProviders: ['wasm'], engine });
    recognizer = await InferenceSession.create(models[1], { executionProviders: ['wasm'], engine });
    const alphabet = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(models[2]));
    if (!Array.isArray(alphabet) || alphabet.length < 2 || alphabet[0] !== '' || alphabet.at(-1) !== ' '
      || alphabet.some(value => typeof value !== 'string')) throw new Error('Invalid OCR recognition alphabet.');
    await initializeNativeKernels(new URL('native/kernels.wasm', root).href);
    let closed = false;
    return {
      async recognize(canvas, { mode = 'page' } = {}) {
        if (closed) throw new Error('OCR CPU runtime is closed.');
        if (!['page', 'crop'].includes(mode) || !Number.isInteger(canvas.width) || !Number.isInteger(canvas.height)
          || canvas.width < 1 || canvas.height < 1 || canvas.width * canvas.height > 4_000_000) throw new RangeError('Invalid OCR image or retry mode.');
        // A retry examines more source pixels; the weights do not become an independent verifier.
        const boxes = await detectPdfOcrLines(canvas, { Tensor }, detector, mode === 'crop' ? 1280 : 640);
        const lines = await recognizePdfOcrDetectedLines(canvas, { Tensor }, detector, recognizer, alphabet, () => closed, boxes, verifyLine?.(() => closed));
        if (closed) throw new Error('OCR CPU runtime is closed.');
        return { data: { blocks: [{ paragraphs: [{ lines: orderPdfOcrMarginalLines(lines || []) }] }] } };
      },
      async dispose() {
        if (closed) return;
        closed = true;
        try { await Promise.allSettled([detector.release(), recognizer.release()]); }
        finally { if (!sharedEngine) await engine.dispose(); }
      },
    };
  } catch (error) {
    await Promise.allSettled([detector?.release(), recognizer?.release()]);
    if (!sharedEngine) await engine?.dispose(); throw error;
  }
}
