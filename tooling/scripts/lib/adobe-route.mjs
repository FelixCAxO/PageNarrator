// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Browser tests answer the engine's pinned Adobe data requests from .cache/adobe-pdf instead of the network.
import { existsSync, readFileSync } from 'node:fs';
import { ADOBE_DATA_PINS } from '../../../src/pdf/adobe-data.js';
import { ADOBE_PDF_CACHE, fetchAdobePdfData } from '../fetch-adobe-pdf-data.mjs';

const files = new Map([...ADOBE_DATA_PINS.values()].map(file => [file.source, file.path]));
export const isPinnedAdobeUrl = url => files.has(url);
const fulfilment = path => ({ body: readFileSync(ADOBE_PDF_CACHE + path), headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' } });
/** Playwright fulfil options for a pinned, cached Adobe URL; null for any other URL or an uncached file, so the
 * caller records and aborts it instead of throwing inside a route handler. @param {string} url */
export const cachedAdobeResponse = url => files.has(url) && existsSync(ADOBE_PDF_CACHE + files.get(url)) ? fulfilment(files.get(url)) : null;

/** @param {import('@playwright/test').BrowserContext | import('@playwright/test').Page} target */
export async function routeAdobePdfData(target) {
  await fetchAdobePdfData();
  const requests = [];
  let offline = false;
  await target.route('https://raw.githubusercontent.com/adobe-type-tools/**', route => {
    const path = files.get(route.request().url());
    if (!path) return route.abort();
    requests.push(path);
    if (offline) return route.abort('internetdisconnected');
    return route.fulfill(fulfilment(path));
  });
  return { requests, setOffline: value => { offline = value; } };
}
