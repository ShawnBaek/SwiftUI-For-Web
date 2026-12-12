// Optional external reference only. Use the compiler and bundler from an
// existing Svelte project, without loading its config or writing into it.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function compileSvelte(directory) {
  const require = createRequire(path.resolve(directory, 'package.json'));
  const { compile, VERSION } = require('svelte/compiler');
  const { build } = await import(pathToFileURL(require.resolve('vite')));
  const source = await readFile(new URL('./SvelteRows.svelte', import.meta.url), 'utf8');
  const component = compile(source, { generate: 'client', dev: false, filename: 'SvelteRows.svelte' });
  const entry = `
    import { mount, unmount, flushSync } from 'svelte';
    import Rows from 'virtual:rows';
    export function mountRows(target) {
      const app = mount(Rows, { target });
      return { makeLabel: app.makeLabel, setRows: app.setRows, select: app.select,
        flushSync, unmount: () => unmount(app) };
    }
  `;
  const result = await build({
    root: path.resolve(directory), configFile: false, envFile: false, publicDir: false, logLevel: 'error',
    resolve: { dedupe: ['svelte'] },
    plugins: [{
      name: 'reference-rows',
      resolveId(id) {
        if (id.endsWith('/reference-entry.js')) return '\0virtual:entry';
        if (id === 'virtual:rows') return '\0virtual:rows';
      },
      load(id) {
        if (id === '\0virtual:entry') return entry;
        if (id === '\0virtual:rows') return component.js.code;
      },
    }],
    build: { write: false, lib: { entry: 'reference-entry.js', formats: ['es'], fileName: 'rows' } },
  });
  const [chunk] = (Array.isArray(result) ? result[0] : result).output;
  return { code: chunk.code, version: VERSION };
}
