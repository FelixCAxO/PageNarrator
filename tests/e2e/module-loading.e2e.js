import { test, expect, chromium } from '@playwright/test';
import { build } from 'vite';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { originalModuleLoading } from '../../tooling/build/module-loading.js';

test('production adapter loads lazy CSS, CSS-only chunks and document-free module workers', async () => {
  const root = await mkdtemp(join(tmpdir(), 'pagenarrator-original-loader-'));
  const loader = fileURLToPath(new URL('../../src/lib/module-loader.js', import.meta.url)).replace(/\\/g, '/');
  let browser, server;
  try {
    const files = {
      'index.html': '<!doctype html><html><head></head><body><script type="module" src="./entry.js"></script></body></html>',
      'entry.js': 'const worker=new Worker(new URL("./worker.js",import.meta.url),{type:"module"});'
        + 'const ready=new Promise((resolve,reject)=>{worker.onmessage=e=>resolve(e.data);worker.onerror=reject;});'
        + 'globalThis.loading=(async()=>{const lazy=await import("./lazy.js");await import("./only.css");'
        + 'const result={lazy:lazy.value,cssOnly:getComputedStyle(document.documentElement).getPropertyValue("--pn-only").trim(),worker:await ready};worker.terminate();return result;})();',
      'lazy.js': 'import "./lazy.css";export const value=getComputedStyle(document.documentElement).getPropertyValue("--pn-ready").trim();',
      'lazy.css': 'html{--pn-ready:42}',
      'only.css': 'html{--pn-only:owned}',
      'worker.js': 'import {__vitePreload} from "' + loader + '";'
        + 'self.postMessage((await __vitePreload(()=>import("./worker-value.js"),["./unused.css"],import.meta.url)).value);',
      'worker-value.js': 'export const value="worker-ready";',
    };
    await Promise.all(Object.entries(files).map(([name, source]) => writeFile(join(root, name), source)));
    await build({ root, configFile: false, logLevel: 'silent', base: './',
      plugins: [originalModuleLoading()],
      worker: { format: 'es', plugins: () => [originalModuleLoading()] },
      build: { target: 'chrome120', modulePreload: { polyfill: false } },
    });
    const output = join(root, 'dist');
    server = createServer(async (request, response) => {
      try {
        const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
        const path = resolve(output, '.' + (pathname === '/' ? '/index.html' : decodeURIComponent(pathname)));
        if (!path.startsWith(output + sep)) throw new Error('Outside fixture');
        response.setHeader('Content-Type', ({ '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' })[extname(path)] || 'application/octet-stream');
        response.end(await readFile(path));
      } catch { response.writeHead(404); response.end(); }
    });
    await new Promise(ready => server.listen(0, '127.0.0.1', ready));
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:' + server.address().port);
    expect(await page.evaluate(() => globalThis.loading)).toEqual({ lazy: '42', cssOnly: 'owned', worker: 'worker-ready' });
    expect(errors).toEqual([]);
  } finally {
    await browser?.close();
    if (server) await new Promise((done, fail) => server.close(error => error ? fail(error) : done()));
    if (!root.startsWith(resolve(tmpdir()) + sep + 'pagenarrator-original-loader-')) throw new Error('Unsafe fixture cleanup path');
    await rm(root, { recursive: true, force: true });
  }
});
