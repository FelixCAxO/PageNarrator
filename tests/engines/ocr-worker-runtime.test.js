import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createOcrWorkerRuntime } from '../../src/engines/ocr-worker-runtime.js';
const mocks = vi.hoisted(() => ({ compute: vi.fn(), session: vi.fn(), lines: vi.fn(), primary: vi.fn() }));
vi.mock('../../src/engines/wasm-ocr-compute.js', () => ({ WasmOcrCompute: { create: mocks.compute } }));
vi.mock('../../src/engines/browser-inference.js', () => ({ InferenceSession: { create: mocks.session }, Tensor: class {} }));
vi.mock('../../src/lib/pdf-ocr-neural-batch.js', () => ({ recognizePdfOcrNeuralLines: mocks.lines }));
vi.mock('../../src/engines/wasm-ocr-runtime.js', () => ({ createWasmOcrRuntime: mocks.primary }));
// The pins the runtime verifies; the stubbed digest answers with them by file kind.
const source = readFileSync('src/engines/ocr-worker-runtime.js', 'utf8');
const pins = { model: /const CHECK_MODEL = '([0-9a-f]{64})'/.exec(source)[1], alphabet: /const CHECK_ALPHABET = '([0-9a-f]{64})'/.exec(source)[1] };
let engine, session, primary, failFetch;
beforeEach(() => {
  vi.resetAllMocks(); failFetch = false;
  engine = { dispose: vi.fn(async () => null) }; session = { release: vi.fn(async () => null) };
  primary = { recognize: vi.fn(async () => ({ data: { blocks: [] } })), dispose: vi.fn(async () => null) };
  mocks.compute.mockResolvedValue(engine); mocks.session.mockResolvedValue(session); mocks.primary.mockResolvedValue(primary); mocks.lines.mockResolvedValue([{ blocks: [] }]);
  vi.stubGlobal('fetch', vi.fn(async url => ({ ok: !(failFetch && String(url).endsWith('.json')), status: 404, arrayBuffer: async () => String(url).endsWith('.json')
    ? new TextEncoder().encode('["","a"," "]').buffer : Uint8Array.of(String(url).endsWith('.onnx') ? 7 : 9).buffer })));
  vi.stubGlobal('crypto', { subtle: { digest: async (_, bytes) =>
    Uint8Array.from((new Uint8Array(bytes)[0] === 7 ? pins.model : pins.alphabet).match(/../g), value => parseInt(value, 16)).buffer } });
});
afterEach(() => vi.unstubAllGlobals());

it('loads only the second reader for GPU verification and reuses one arena and session', async () => {
  const runtime = createOcrWorkerRuntime('https://localhost/');
  expect(fetch).not.toHaveBeenCalled();
  await runtime.recognizeLine({}); await runtime.recognizeLine({});
  expect(mocks.compute).toHaveBeenCalledOnce(); expect(mocks.session).toHaveBeenCalledOnce(); expect(mocks.primary).not.toHaveBeenCalled();
  expect(mocks.session.mock.calls[0][1]).toEqual({ executionProviders: ['wasm'], engine }); expect(fetch).toHaveBeenCalledTimes(3);
  expect(mocks.lines.mock.calls[0][2]).toBe(session); expect(mocks.lines.mock.calls[0][3]).toEqual(['', 'a', ' ']);
  await runtime.dispose(); await runtime.dispose(); expect(engine.dispose).toHaveBeenCalledOnce(); expect(session.release).toHaveBeenCalledOnce();
});

it('keeps the second reader unloaded during clear CPU primary recognition and shares its native arena', async () => {
  const runtime = createOcrWorkerRuntime('https://localhost/');
  await runtime.recognize({ width: 100, height: 100 });
  expect(mocks.primary.mock.calls[0][1].engine).toBe(engine); expect(mocks.session).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(1);
  await runtime.dispose(); expect(primary.dispose).toHaveBeenCalledOnce(); expect(engine.dispose).toHaveBeenCalledOnce();
});

it('reports missing model data, permits a later explicit retry and keeps the valid arena', async () => {
  const runtime = createOcrWorkerRuntime('https://localhost/'); failFetch = true;
  await expect(runtime.recognizeLine({})).rejects.toThrow('unavailable');
  failFetch = false; await runtime.recognizeLine({}); expect(mocks.compute).toHaveBeenCalledOnce(); expect(mocks.session).toHaveBeenCalledOnce();
  await runtime.dispose(); expect(engine.dispose).toHaveBeenCalledOnce();
});

it('rejects a second-reader alphabet without the blank first and the space last', async () => {
  fetch.mockImplementation(async url => ({ ok: true, arrayBuffer: async () => String(url).endsWith('.json')
    ? new TextEncoder().encode('["a"," "]').buffer : Uint8Array.of(String(url).endsWith('.onnx') ? 7 : 9).buffer }));
  const runtime = createOcrWorkerRuntime('https://localhost/');
  await expect(runtime.recognizeLine({})).rejects.toThrow('alphabet');
  await runtime.dispose();
});

it('waits for active line work before cleanup, rejects stale results and enforces serial ownership', async () => {
  let complete;
  mocks.lines.mockImplementation(() => new Promise(resolve => { complete = resolve; }));
  const runtime = createOcrWorkerRuntime('https://localhost/'), active = runtime.recognizeLine({});
  const assertion = expect(active).rejects.toThrow('closed'); await vi.waitFor(() => expect(complete).toBeTypeOf('function'));
  await expect(runtime.recognizeLine({})).rejects.toThrow('busy');
  const closing = runtime.dispose(); expect(session.release).not.toHaveBeenCalled(); complete([{ blocks: [] }]);
  await assertion; await closing; expect(session.release).toHaveBeenCalledOnce(); expect(engine.dispose).toHaveBeenCalledOnce();
});
