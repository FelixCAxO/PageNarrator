// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

let preload;
const importer = 'https://extension.test/assets/entry.js';
const tick = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

beforeEach(async () => {
  vi.resetModules();
  document.head.innerHTML = '';
  ({ __vitePreload: preload } = await import('../../src/lib/module-loader.js'));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('original browser module loading', () => {
  it('loads without dependencies and returns the module namespace', async () => {
    expect(await preload(async () => ({ value: 42 }), [], importer)).toEqual({ value: 42 });
  });

  it('preloads JavaScript natively without waiting for its link load event', async () => {
    expect(await preload(async () => 7, ['./lazy.js'], importer)).toBe(7);
    expect(document.querySelector('link').href).toBe('https://extension.test/assets/lazy.js');
    expect(document.querySelector('link').rel).toBe('modulepreload');
  });

  it('waits for shared CSS for both parallel callers and inserts one link', async () => {
    const calls = [];
    const first = preload(async () => { calls.push(1); return 1; }, ['./shared.css'], importer);
    const second = preload(async () => { calls.push(2); return 2; }, ['./shared.css'], importer);
    await tick();
    expect(calls).toEqual([]);
    expect(document.querySelectorAll('link')).toHaveLength(1);
    document.querySelector('link').dispatchEvent(new Event('load'));
    expect(await Promise.all([first, second])).toEqual([1, 2]);
    expect(calls).toEqual([1, 2]);
  });

  it('recognizes CSS query/hash URLs, copies CSP nonce, and resolves nested paths', async () => {
    const meta = document.createElement('meta');
    meta.setAttribute('property', 'csp-nonce'); meta.setAttribute('nonce', 'owned-nonce');
    document.head.append(meta);
    const pending = preload(async () => 'styled', ['../theme.css?v=2#color'], importer);
    await tick();
    const link = document.querySelector('link');
    expect(link.href).toBe('https://extension.test/theme.css?v=2#color');
    expect(link.rel).toBe('stylesheet');
    expect(link.nonce).toBe('owned-nonce');
    link.dispatchEvent(new Event('load'));
    expect(await pending).toBe('styled');
  });

  it('reuses an existing loaded stylesheet without a second load event', async () => {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = new URL('./shared.css', importer).href;
    Object.defineProperty(link, 'sheet', { value: {} });
    document.head.append(link);
    expect(await preload(async () => 3, ['./shared.css'], importer)).toBe(3);
    expect(document.querySelectorAll('link')).toHaveLength(1);
  });

  it('waits for an existing pending stylesheet rather than racing its consumers', async () => {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = new URL('./pending.css', importer).href;
    document.head.append(link);
    let loaded = false;
    const pending = preload(async () => { loaded = true; }, ['./pending.css'], importer);
    await tick(); expect(loaded).toBe(false);
    link.dispatchEvent(new Event('load')); await pending;
    expect(loaded).toBe(true);
    expect(document.querySelectorAll('link')).toHaveLength(1);
  });

  it('rejects CSS failures before executing the importing module and allows a retry', async () => {
    let loaded = false;
    const pending = preload(async () => { loaded = true; }, ['./bad.css'], importer);
    const rejected = expect(pending).rejects.toThrow(/stylesheet/i);
    await tick(); document.querySelector('link').dispatchEvent(new Event('error')); await rejected;
    expect(loaded).toBe(false);
    const retry = preload(async () => 4, ['./bad.css'], importer);
    await tick(); document.querySelector('link').dispatchEvent(new Event('load'));
    expect(await retry).toBe(4);
  });

  it('preserves failed imports and reports the original error through a cancelable event', async () => {
    const error = new Error('missing lazy module');
    const events = [];
    const listener = event => { events.push(event.payload); event.preventDefault(); };
    window.addEventListener('vite:preloadError', listener);
    try {
      expect(await preload(async () => { throw error; }, [], importer)).toBeUndefined();
      expect(events).toEqual([error]);
    } finally { window.removeEventListener('vite:preloadError', listener); }
    await expect(preload(async () => { throw error; }, [], importer)).rejects.toBe(error);
  });

  it('continues importing after a canceled stylesheet error', async () => {
    const listener = event => event.preventDefault();
    window.addEventListener('vite:preloadError', listener);
    try {
      const pending = preload(async () => 9, ['./bad.css'], importer);
      await tick(); document.querySelector('link').dispatchEvent(new Event('error'));
      expect(await pending).toBe(9);
    } finally { window.removeEventListener('vite:preloadError', listener); }
  });

  it('uses native loading without a document in workers', async () => {
    vi.stubGlobal('document', undefined);
    expect(await preload(async () => ({ worker: true }), ['./worker.js', './theme.css'], importer))
      .toEqual({ worker: true });
  });

  it('supports nested imports with independently loaded stylesheets', async () => {
    const pending = preload(() => preload(async () => 'nested', ['./inner.css'], importer), ['./outer.css'], importer);
    await tick(); document.querySelector('link').dispatchEvent(new Event('load'));
    await tick();
    expect([...document.querySelectorAll('link')].map(link => link.href)).toEqual([
      'https://extension.test/assets/outer.css', 'https://extension.test/assets/inner.css',
    ]);
    document.querySelectorAll('link')[1].dispatchEvent(new Event('load'));
    expect(await pending).toBe('nested');
  });
});
