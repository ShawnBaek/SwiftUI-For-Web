// Run the same test files against dist/src, including server-rendered fixtures.
// Node 20.6 supports async loader hooks. Newer versions prefer synchronous hooks.
import * as modules from 'node:module';
import { isMainThread } from 'node:worker_threads';

const source = new URL('../src/', import.meta.url).href;
const release = new URL('../dist/src/', import.meta.url).href;

function redirect(result) {
  if (!result.url.startsWith(source)) return result;
  return { ...result, url: release + result.url.slice(source.length) };
}

export async function resolve(specifier, context, nextResolve) {
  return redirect(await nextResolve(specifier, context));
}

if (modules.registerHooks) {
  modules.registerHooks({
    resolve(specifier, context, nextResolve) {
      return redirect(nextResolve(specifier, context));
    },
  });
} else if (isMainThread) {
  modules.register(import.meta.url);
}
