import { beforeAll, describe, expect, it } from 'vitest';
import { build } from 'vite';
import { parseAst } from 'rolldown/parseAst';
import { expandDependencyMap, originalModuleLoading, assertOriginalModuleBundle } from '../../tooling/build/module-loading.js';

let declaration;
async function loadingFixture(owned = false) {
  return build({
    configFile: false, logLevel: 'silent', base: './',
    plugins: [...(owned ? [originalModuleLoading()] : []), {
      name: 'authored-loading-fixture',
      resolveId(id) { if (id.startsWith('pn:')) return id; },
      load(id) {
        if (id === 'pn:entry') return 'globalThis.loadFixture=()=>import("pn:lazy");';
        if (id === 'pn:lazy') return 'import "pn:theme.css"; export const value=42;';
        if (id === 'pn:theme.css') return 'body{color:rgb(1,2,3)}';
      },
    }],
    build: { write: false, minify: false, modulePreload: { polyfill: false },
      rolldownOptions: { input: 'pn:entry', output: { chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } },
  });
}

beforeAll(async () => {
  // Generate the upstream input with the installed development tool; do not
  // retain a copied upstream helper body in the matching-source package.
  const result = await loadingFixture();
  const entry = result.output.find(item => item.type === 'chunk' && item.isEntry).code;
  const statement = parseAst(entry).body.find(node => node.type === 'VariableDeclaration'
    && node.declarations.some(item => item.id.name === '__vite__mapDeps'));
  if (!statement) throw new Error('Installed Vite no longer emits the expected dependency-map input');
  declaration = entry.slice(statement.start, statement.end);
});

describe('original module build adapter', () => {
  it('replaces all dependency indexes with literal URLs and removes the generated program', () => {
    const result = expandDependencyMap(declaration + 'globalThis.deps=[__vite__mapDeps([1,0]),__vite__mapDeps([0])];', parseAst);
    const global = {};
    new Function('globalThis', result)(global);
    expect(global.deps).toEqual([['./pn_lazy.css', './pn_lazy.js'], ['./pn_lazy.js']]);
    expect(result).not.toContain('__vite__mapDeps');
  });

  it('does not rewrite unrelated code', () => {
    const code = 'globalThis.ready=true;';
    expect(expandDependencyMap(code, parseAst)).toBe(code);
  });

  it.each([
    ['runtime URL', code => code.replace('"./pn_lazy.js"', 'getUrl()') + '__vite__mapDeps([0]);'],
    ['out-of-range index', code => code + '__vite__mapDeps([2]);'],
    ['negative index', code => code + '__vite__mapDeps([-1]);'],
    ['fractional index', code => code + '__vite__mapDeps([0.5]);'],
    ['array hole', code => code + '__vite__mapDeps([,0]);'],
    ['runtime indexes', code => code + '__vite__mapDeps(indexes);'],
    ['extra arguments', code => code + '__vite__mapDeps([0], {});'],
    ['unhandled reference', code => code + 'globalThis.helper=__vite__mapDeps;'],
    ['changed callback', code => code.replace('i=>d[i]', 'i=>evil(i)') + '__vite__mapDeps([0]);'],
    ['changed initializer', code => code.replace('m.f||', 'm.g||') + '__vite__mapDeps([0]);'],
    ['duplicate declaration', code => code + code + '__vite__mapDeps([0]);'],
    ['missing declaration', () => 'globalThis.deps=__vite__mapDeps([0]);'],
  ])('fails closed for an unverified helper form: %s', (_name, mutate) => {
    expect(() => expandDependencyMap(mutate(declaration), parseAst)).toThrow(/dependency map/i);
  });

  it.each(['\0vite/preload-helper.js', '\0vite/modulepreload-polyfill.js', '\0vite/wasm-helper.js',
    '\0vite/dynamic-import-helper.js', '__vite-browser-external',
    'assets/__vite-browser-external.js', 'C:\\project\\node_modules\\vite\\dist\\client\\client.mjs'])(
    'rejects a Vite browser runtime even in a renamed output: %s', id => {
      expect(() => assertOriginalModuleBundle({ 'assets/renamed.js': { type: 'chunk', modules: { [id]: {} }, code: '' } }))
        .toThrow(/Vite browser runtime/);
    },
  );

  it('rejects leftover generated dependency code in assets outside the module graph', () => {
    expect(() => assertOriginalModuleBundle({
      'assets/renamed.js': { type: 'asset', source: declaration },
    })).toThrow(/Vite browser runtime/);
  });

  it('builds lazy modules and CSS with only the owned loader', async () => {
    const result = await loadingFixture(true);
    const chunks = result.output.filter(item => item.type === 'chunk');
    const modules = chunks.flatMap(item => Object.keys(item.modules));
    expect(modules.some(id => id.replace(/\\/g, '/').endsWith('/src/lib/module-loader.js'))).toBe(true);
    expect(modules.some(id => id.includes('\0vite/'))).toBe(false);
    const entry = chunks.find(chunk => chunk.isEntry).code;
    expect(entry).not.toContain('__vite__mapDeps');
    expect(entry).toContain('import.meta.url');
    expect(result.output.some(item => item.fileName.endsWith('.css'))).toBe(true);
    expect(() => assertOriginalModuleBundle(Object.fromEntries(result.output.map(item => [item.fileName, item])))).not.toThrow();
  });
});
