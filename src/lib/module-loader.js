// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
// Original loader for the packaged browser module graph. Chrome 120+ supplies
// native modulepreload; only stylesheets must finish before module execution.
const documents = new WeakMap();

function dependency(document, href) {
  let requests = documents.get(document);
  if (!requests) { requests = new Map(); documents.set(document, requests); }
  if (requests.has(href)) return requests.get(href);

  const stylesheet = new URL(href).pathname.endsWith('.css');
  let link = [...document.getElementsByTagName('link')].find(element =>
    element.href === href && element.rel === (stylesheet ? 'stylesheet' : 'modulepreload'));
  const created = !link;
  if (created) {
    link = document.createElement('link');
    link.rel = stylesheet ? 'stylesheet' : 'modulepreload';
    link.href = href;
    link.crossOrigin = 'anonymous';
    const meta = document.querySelector('meta[property="csp-nonce"]');
    const nonce = meta?.nonce || meta?.getAttribute('nonce');
    if (nonce) link.setAttribute('nonce', nonce);
  }

  let pending;
  if (stylesheet && !link.sheet) {
    pending = new Promise((resolve, reject) => {
      const dispose = () => {
        link.removeEventListener('load', ready);
        link.removeEventListener('error', failed);
      };
      const ready = () => { dispose(); resolve(); };
      const failed = () => {
        dispose(); requests.delete(href); link.remove();
        reject(new Error('Unable to load stylesheet: ' + href));
      };
      link.addEventListener('load', ready);
      link.addEventListener('error', failed);
    });
  } else {
    pending = Promise.resolve();
  }
  requests.set(href, pending);
  if (created) document.head.appendChild(link);
  return pending;
}

function reportFailure(error) {
  if (typeof window !== 'undefined') {
    const event = new Event('vite:preloadError', { cancelable: true });
    event.payload = error;
    if (!window.dispatchEvent(event)) return;
  }
  throw error;
}

/** Internal build adapter; its export name is the bundler's calling convention. */
export async function __vitePreload(load, dependencies = [], importerUrl) {
  if (typeof document !== 'undefined') {
    const results = await Promise.allSettled(dependencies.map(path =>
      dependency(document, new URL(path, importerUrl).href)));
    for (const result of results) if (result.status === 'rejected') reportFailure(result.reason);
  }
  try { return await load(); }
  catch (error) { reportFailure(error); }
}
