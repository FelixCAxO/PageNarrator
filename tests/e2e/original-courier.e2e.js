import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { simplePdf } from '../pdf-engine/fixtures.js';
import { launchExtensionContext, navigatePdfViewer } from './extension-fixture.js';

for (const [style, base] of [['Regular', 'Courier'], ['Bold', 'Courier-Bold'], ['Oblique', 'Courier-Oblique'], ['BoldOblique', 'Courier-BoldOblique']]) {
  test('packaged original Courier ' + style + ' paints and selects accented text without local fonts', async ({}, testInfo) => {
    const text = 'Résumé Ångström façade 0123456789', source = Buffer.from(text, 'latin1').toString('hex');
    const bytes = simplePdf('BT /F1 20 Tf 50 700 Td <' + source + '> Tj ET', {
      font: '/Type /Font /Subtype /Type1 /BaseFont /' + base + ' /Encoding /WinAnsiEncoding',
    });
    const server = createServer((request, response) => {
      if (request.url !== '/courier.pdf') { response.writeHead(404); response.end(); return; }
      response.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': bytes.length }); response.end(bytes);
    });
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    let cleanup = async () => {};
    try {
      const launched = await launchExtensionContext({ testInfo, hostPermissions: ['http://127.0.0.1/*'] }); cleanup = launched.cleanup;
      const page = await launched.context.newPage(), requests = [], errors = [], workers = [];
      page.on('request', request => requests.push(request.url())); page.on('pageerror', error => errors.push(error.message));
      page.on('worker', worker => workers.push(worker.url()));
      await page.addInitScript(() => {
        const NativeFontFace = globalThis.FontFace;
        globalThis.FontFace = new Proxy(NativeFontFace, { construct(target, args) {
          if (typeof args[1] === 'string' && args[1].includes('local(')) throw new Error('Local fonts unavailable in Courier qualification');
          return Reflect.construct(target, args);
        } });
      });
      await navigatePdfViewer(page, 'http://127.0.0.1:' + server.address().port + '/courier.pdf');
      const layer = page.locator('[data-page-number="1"] .textLayer');
      await expect(layer).not.toBeEmpty({ timeout: 30_000 });
      expect((await layer.innerText()).replace(/\s+/g, ' ').trim()).toBe(text);
      const selected = await layer.evaluate(layer => {
        const range = document.createRange(); range.selectNodeContents(layer);
        const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); return selection.toString().trim();
      });
      expect(selected).toBe(text);
      await expect.poll(() => requests.some(url => url.endsWith('/standard_fonts/PageNarratorCourier-' + style + '.cff'))).toBe(true);
      expect(requests.filter(url => /FoxitFixed/.test(url))).toEqual([]);
      expect(workers.some(url => url.includes('pdf.worker'))).toBe(true);
      const ink = await page.locator('[data-page-number="1"] canvas').evaluate(canvas => {
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let dark = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3] && data[i] < 128 && data[i + 1] < 128 && data[i + 2] < 128) ++dark;
        return dark;
      });
      expect(ink).toBeGreaterThan(500); expect(errors).toEqual([]);
      await testInfo.attach('courier-' + style, { body: await page.screenshot(), contentType: 'image/png' });
    } finally { await cleanup(); await new Promise(done => server.close(done)); }
  });
}
