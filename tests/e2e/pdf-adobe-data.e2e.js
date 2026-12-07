// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// PDFs that need Adobe data the package no longer contains: the engine downloads it from Adobe's
// repository once (replayed here from .cache/adobe-pdf), caches it, and then works offline.
import { expect, test } from '@playwright/test';
import { verticalCidCffPdf } from '../pdf-engine/cmap-cff-fixture.js';
import { show, simplePdf } from '../pdf-engine/fixtures.js';
import { launchExtensionContext, openPdfViewer } from './extension-fixture.js';
import { routeAdobePdfData } from '../../tooling/scripts/lib/adobe-route.mjs';

const dataUrl = bytes => `data:application/pdf;base64,${Buffer.from(bytes).toString('base64')}`;
const textLayer = page => page.locator('.pdf-page').first().locator('.textLayer');
const helvetica = differences => dataUrl(simplePdf(show('AB'), {
  font: `/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << /BaseEncoding /WinAnsiEncoding /Differences [65 ${differences}] >>` }));

test('downloads a CMap once, explains an offline first open, and reopens offline from the cache', async () => {
  const { context, cleanup } = await launchExtensionContext();
  try {
    const adobe = await routeAdobePdfData(context);
    const cjk = dataUrl(verticalCidCffPdf());

    adobe.setOffline(true);
    const offline = await openPdfViewer(context, cjk);
    await expect(offline.locator('#pdf-status')).toContainText('one-time download of character data');
    await offline.close();

    adobe.setOffline(false);
    const online = await openPdfViewer(context, cjk);
    await expect(textLayer(online)).toContainText('A、A');
    expect(new Set(adobe.requests)).toContain('90ms-RKSJ-V');
    await online.close();

    adobe.setOffline(true);
    const requestCount = adobe.requests.length;
    const cached = await openPdfViewer(context, cjk);
    await expect(textLayer(cached)).toContainText('A、A');
    expect(adobe.requests.length, 'a cached CMap must not be requested again').toBe(requestCount);
  } finally {
    await cleanup();
  }
});

test('reads Latin glyph names without any download and fetches the glyph list for Cyrillic names', async () => {
  const { context, cleanup } = await launchExtensionContext();
  try {
    const adobe = await routeAdobePdfData(context);
    const latin = await openPdfViewer(context, helvetica('/Aogonek /Lslash'));
    await expect(textLayer(latin)).toContainText('ĄŁ');
    expect(adobe.requests).toEqual([]);

    const cyrillic = await openPdfViewer(context, helvetica('/afii10017 /afii10066'));
    await expect(textLayer(cyrillic)).toContainText('Аб');
    expect(adobe.requests).toContain('glyphlist.txt');
  } finally {
    await cleanup();
  }
});
