// Copyright 2026 Felix Olsson. SPDX-License-Identifier: GPL-3.0-or-later
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const helperName = '__vite__mapDeps';
const loaderPath = fileURLToPath(new URL('../../src/lib/module-loader.js', import.meta.url));
const identifier = (node, name) => node?.type === 'Identifier' && node.name === name;
const member = (node, object, property, computed = false) => node?.type === 'MemberExpression'
  && !node.optional && node.computed === computed && identifier(node.object, object) && identifier(node.property, property);
const assignment = (node, name) => node?.type === 'AssignmentPattern' && identifier(node.left, name);
const arrow = node => node?.type === 'ArrowFunctionExpression' && !node.async && !node.generator && node.expression !== false;
const invalidMap = () => { throw new Error('Unverified Vite dependency map; review the build adapter before packaging.'); };

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'parent') continue;
    if (Array.isArray(value)) for (const child of value) walk(child, visit);
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

/** Validate the emitted program's structure; never evaluate its initializer. */
function readDependencyTable(statement) {
  if (statement.type !== 'VariableDeclaration' || statement.kind !== 'const' || statement.declarations.length !== 1) invalidMap();
  const declaration = statement.declarations[0], fn = declaration.init;
  if (!identifier(declaration.id, helperName) || !arrow(fn) || fn.params.length !== 3
    || !identifier(fn.params[0], 'i') || !assignment(fn.params[1], 'm')
    || !identifier(fn.params[1].right, helperName) || !assignment(fn.params[2], 'd')) invalidMap();
  const fallback = fn.params[2].right;
  if (fallback?.type !== 'LogicalExpression' || fallback.operator !== '||' || !member(fallback.left, 'm', 'f')
    || fallback.right?.type !== 'AssignmentExpression' || fallback.right.operator !== '='
    || !member(fallback.right.left, 'm', 'f')) invalidMap();
  const table = fallback.right.right;
  if (table?.type !== 'ArrayExpression' || table.elements.some(item => item?.type !== 'Literal' || typeof item.value !== 'string')) invalidMap();
  const call = fn.body, callback = call?.arguments?.[0];
  if (call?.type !== 'CallExpression' || call.optional || !member(call.callee, 'i', 'map')
    || call.arguments.length !== 1 || !arrow(callback) || callback.params.length !== 1
    || !identifier(callback.params[0], 'i') || !member(callback.body, 'd', 'i', true)) invalidMap();
  return table.elements.map(item => item.value);
}

/** Expand verified URL references, then discard the generated runtime helper. */
export function expandDependencyMap(code, parse) {
  if (!code.includes(helperName)) return code;
  const ast = parse(code);
  const declarations = ast.body.filter(statement => statement.type === 'VariableDeclaration'
    && statement.declarations.some(item => identifier(item.id, helperName)));
  if (declarations.length !== 1) invalidMap();
  const declaration = declarations[0], table = readDependencyTable(declaration);
  const edits = [{ start: declaration.start, end: declaration.end, text: '' }], references = new Set();
  walk(ast, node => {
    if (node.start >= declaration.start && node.end <= declaration.end) return;
    if (node.type !== 'CallExpression' || !identifier(node.callee, helperName)) return;
    const indexes = node.arguments[0];
    if (node.optional || node.arguments.length !== 1 || indexes?.type !== 'ArrayExpression'
      || indexes.elements.some(item => item?.type !== 'Literal' || !Number.isSafeInteger(item.value)
        || item.value < 0 || item.value >= table.length)) invalidMap();
    references.add(node.callee.start);
    edits.push({ start: node.start, end: node.end, text: JSON.stringify(indexes.elements.map(item => table[item.value])) });
  });
  walk(ast, node => {
    if (identifier(node, helperName) && !(node.start >= declaration.start && node.end <= declaration.end)
      && !references.has(node.start)) invalidMap();
  });
  for (const edit of edits.sort((a, b) => b.start - a.start)) code = code.slice(0, edit.start) + edit.text + code.slice(edit.end);
  if (code.includes(helperName)) invalidMap();
  return code;
}

export function findViteBrowserRuntime(path, source = '') {
  const name = path.replace(/\\/g, '/');
  return /(?:^|\0|\/node_modules\/)vite(?:\/|$)|@vite\/(?:client|env)|\/vite\/dist\/client\//.test(name)
    || /(?:^|\0|\/)__vite-browser-external(?:$|[.:/-])/.test(name)
    || /(?:^|\/)(?:modulepreload-polyfill|preload-helper|dynamic-import-helper|wasm-helper)(?:[-.][^/]*)?\.m?js$/i.test(name)
    || /__vite__mapDeps|__VITE_PRELOAD__|vite\/(?:modulepreload-polyfill|preload-helper|dynamic-import-helper|wasm-helper)/.test(source);
}

export function assertOriginalModuleBundle(bundle) {
  for (const [path, item] of Object.entries(bundle)) {
    if (item.type === 'chunk') {
      for (const id of Object.keys(item.modules || {})) {
        if (findViteBrowserRuntime(id)) throw new Error('Vite browser runtime reached the module graph: ' + id);
      }
    }
    if (/\.(?:[cm]?js|html?|xhtml)$/i.test(path)
      && findViteBrowserRuntime(path, String(item.type === 'chunk' ? item.code : item.source))) {
      throw new Error('Vite browser runtime remains in the package: ' + path);
    }
  }
}

function checkDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) checkDirectory(path);
    else if (/\.(?:[cm]?js|html?|xhtml)$/i.test(entry.name) && findViteBrowserRuntime(path, readFileSync(path, 'utf8'))) {
      throw new Error('Vite browser runtime remains after asset copying: ' + path);
    }
  }
}

export function originalModuleLoading() {
  let outputDirectory;
  return {
    name: 'original-browser-module-loading',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      if (!config.isWorker && config.build.write !== false) outputDirectory = resolve(config.root, config.build.outDir);
    },
    resolveId(id) { if (id === '\0vite/preload-helper.js') return loaderPath; },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        for (const item of Object.values(bundle)) {
          if (item.type === 'chunk') item.code = expandDependencyMap(item.code, code => this.parse(code));
        }
        assertOriginalModuleBundle(bundle);
      },
    },
    writeBundle: { order: 'post', sequential: true, handler() { if (outputDirectory) checkDirectory(outputDirectory); } },
  };
}
