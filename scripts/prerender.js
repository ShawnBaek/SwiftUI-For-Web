/**
 * Build-time prerendering (#85), used by `build.js --prerender`.
 *
 * The page's module scripts run once in a child process, against the same DOM
 * shim as renderToString. `App(view).mount('#id')` is intercepted: instead of
 * mounting, it renders the view to HTML for the element with that id. The app
 * needs no special export, and a static page needs no server.
 *
 * The child keeps the app's globals, timers and open handles away from the
 * builder, and is stopped once every script has been evaluated.
 */
import { fork } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const self = fileURLToPath(import.meta.url);
const TIMEOUT_MS = 30_000;
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// Comments and raw-text elements are skipped whole, so markup inside them
// is not mistaken for tags.
const TOKENS = /<!--[\s\S]*?-->|<(script|style|textarea|title|template|noscript)\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/\1\s*>|<(\/?)([a-z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;

/** Every element with an id: Map(id -> { tag, openEnd, contentStart, contentEnd }). */
export function elementsWithID(html) {
  const found = new Map();
  const open = [];
  for (const match of html.matchAll(TOKENS)) {
    if (!match[3]) continue;
    const tag = match[3].toLowerCase();
    if (match[2]) {
      // Close the nearest open element with this tag, and what it holds.
      const index = open.findLastIndex((element) => element.tag === tag);
      if (index === -1) continue;
      open[index].contentEnd = match.index;
      open.length = index;
      continue;
    }
    if (VOID.has(tag)) continue;
    const contentStart = match.index + match[0].length;
    const element = { tag, openEnd: contentStart - 1, contentStart, contentEnd: null };
    open.push(element);
    const id = /(?:^|\s)id\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(match[4]);
    const name = id && (id[1] ?? id[2] ?? id[3]);
    if (name && !found.has(name)) found.set(name, element);
  }
  return found;
}

/**
 * Run `scripts` (file URLs) and return what they mount:
 * [{ id, mode, html }], in mount order.
 */
export function renderMounts({ root, scripts, html }) {
  const ids = [...elementsWithID(html)].map(([id, { tag }]) => ({ id, tag }));
  return new Promise((resolve, reject) => {
    const child = fork(self, [], { cwd: root, execArgv: [] });
    let reply = null;
    const timer = setTimeout(() => {
      reply = { error: `the page's scripts did not finish loading in ${TIMEOUT_MS / 1000} s` };
      child.kill('SIGKILL');
    }, TIMEOUT_MS);
    child.on('message', (message) => {
      reply = message;
      child.kill();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      if (reply?.mounts) resolve(reply.mounts);
      else reject(new Error(`--prerender failed: ${reply?.error ?? `the page's scripts ended the process (exit code ${code})`}`));
    });
    child.send({ app: pathToFileURL(path.join(root, 'src/App/App.js')).href,
      shim: pathToFileURL(path.join(root, 'src/Server/DOMShim.js')).href,
      server: pathToFileURL(path.join(root, 'src/server.js')).href, scripts, ids });
  });
}

/**
 * Put each mount's markup into its host element. The attribute tells
 * App.mount() to adopt the markup instead of replacing it.
 */
export function insertMounts(html, mounts) {
  const elements = elementsWithID(html);
  const edits = [];
  const seen = new Set();
  for (const mount of mounts) {
    const element = elements.get(mount.id);
    if (!element || element.contentEnd === null) {
      throw new Error(`--prerender failed: the page has no closed element with id="${mount.id}" to mount in`);
    }
    // The first mount adopts the markup; a later one replaces it as usual.
    if (seen.has(mount.id)) continue;
    seen.add(mount.id);
    // An explicit fallback for mode 'replace' is the author's own markup.
    if (mount.mode === 'replace' && html.slice(element.contentStart, element.contentEnd).trim()) continue;
    edits.push({ ...element, html: mount.html });
  }
  for (const edit of edits.sort((a, b) => b.contentStart - a.contentStart)) {
    html = `${html.slice(0, edit.openEnd)} data-swiftui-prerendered>${edit.html}${html.slice(edit.contentEnd)}`;
  }
  return html;
}

// ---------------------------------------------------------------------------
// Child process
// ---------------------------------------------------------------------------

function memoryStorage() {
  const items = new Map();
  return {
    get length() { return items.size; },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(String(key)) ?? null,
    setItem: (key, value) => { items.set(String(key), String(value)); },
    removeItem: (key) => { items.delete(String(key)); },
    clear: () => items.clear(),
  };
}

async function evaluatePage({ app, shim, server, scripts, ids }) {
  const { installDOMShim } = await import(shim);
  const { AppInstance } = await import(app);
  const { renderToString } = await import(server);

  const { document, window } = installDOMShim();
  // A first visit: empty storage. Scripts also read these without `window.`.
  window.localStorage = memoryStorage();
  window.sessionStorage = memoryStorage();
  for (const name of Object.keys(window)) {
    if (name in globalThis && !name.endsWith('Storage')) continue;
    Object.defineProperty(globalThis, name, { value: window[name], writable: true, configurable: true });
  }
  for (const { id, tag } of ids) {
    const element = document.createElement(tag);
    element.id = id;
    document.body.appendChild(element);
  }

  const mounts = [];
  AppInstance.prototype.mount = function mount(host, options = {}) {
    const id = typeof host === 'string' ? /^#([\w-]+)$/.exec(host)?.[1] : host?.id;
    if (!id) throw new Error(`mount(${typeof host === 'string' ? `'${host}'` : 'host'}) can't be prerendered: the host needs an id, as in mount('#root')`);
    mounts.push({ id, mode: options.mode ?? null, html: renderToString(this._content) });
    return this;
  };

  // One module graph, so the scripts run in page order with no file access
  // between them, and content loaded later by import() is never included.
  const source = scripts.map((script) => `import ${JSON.stringify(script)};`).join('\n');
  await import(`data:text/javascript,${encodeURIComponent(source)}`);
  return [...mounts];
}

if (process.send && process.argv[1] === self) {
  process.once('message', async (message) => {
    let reply;
    try {
      reply = { mounts: await evaluatePage(message) };
    } catch (error) {
      reply = { error: error?.stack || String(error) };
    }
    process.send(reply);
  });
}
