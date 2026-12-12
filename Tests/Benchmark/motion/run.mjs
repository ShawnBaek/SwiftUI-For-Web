import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const home = fileURLToPath(new URL('.', import.meta.url));
// Optional comparison only. Resolve the compiler and browser tools from the
// upstream benchmark installation, leaving the framework dependency-free.
const root = resolve(home, '../../..');
const tools = resolve(process.argv[2] || join(root, '../js-framework-benchmark'));
const dir = join(tools, 'frameworks/keyed/svelte');
const req = createRequire(join(dir, 'package.json'));
const { chromium } = createRequire(join(tools, 'webdriver-ts/package.json'))('playwright');
const { compile, VERSION } = req('svelte/compiler');
const { rollup } = req('rollup'),
  { nodeResolve } = req('@rollup/plugin-node-resolve');
const code = compile(readFileSync(join(home, 'Motion.svelte'), 'utf8'), {
  filename: 'Motion.svelte',
  dev: false,
  generate: 'client',
}).js.code;
const bundle = await rollup({
  input: join(dir, 'fixture.js'),
  plugins: [
    {
      name: 'in-memory',
      resolveId(id) {
        if (id === join(dir, 'fixture.js') || id === join(dir, 'component.js')) return id;
        if (id === 'component') return join(dir, 'component.js');
      },
      load(id) {
        if (id === join(dir, 'component.js')) return code;
        if (id === join(dir, 'fixture.js'))
          return `
import Component from 'component';
import {mount as render,flushSync,unmount} from 'svelte';
export function mount(target,count,mode){
 const app=render(Component,{target,props:{count,mode}});flushSync();
 return {paint(v){app.paint(v);flushSync()},clear(){app.clear();flushSync()},destroy(){unmount(app)}};
}`;
      },
    },
    nodeResolve({ browser: true, exportConditions: ['production'] }),
    req('@rollup/plugin-terser')(),
  ],
  onwarn(w) {
    if (w.code !== 'CIRCULAR_DEPENDENCY') console.warn(w.message);
  },
});
const svelte = (await bundle.generate({ format: 'es' })).output[0].code;
await bundle.close();
const server = createServer((req, res) => {
  const p = new URL(req.url, 'http://localhost').pathname;
  if (p === '/') {
    res.setHeader('Content-Type', 'text/html');
    return res.end(
      '<style>body{margin:0}main{display:grid;grid-template-columns:repeat(50,14px);grid-auto-rows:14px}span{background:#3576fc;width:11px;height:11px;display:block;border-radius:50%}</style><main></main>',
    );
  }
  res.setHeader('Content-Type', 'text/javascript');
  if (p === '/svelte.mjs') return res.end(svelte);
  if (p === '/swift.mjs') return res.end(readFileSync(join(home, 'swift.mjs')));
  if (/^\/lib\/[A-Za-z0-9/_-]+\.js$/.test(p)) {
    try {
      return res.end(readFileSync(join(root, 'dist/src', p.slice(5))));
    } catch {
      res.writeHead(404);
      return res.end();
    }
  }
  res.writeHead(404);
  res.end();
});

const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
try {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const result = {
    chrome: browser.version(),
    svelte: VERSION,
    swift: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    runs: [],
  };
  let pageError;
  const page = await browser.newPage({
    viewport: { width: 1024, height: 820 },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  page.on('pageerror', (e) => {
    pageError = e;
  });
  await page.goto('http://127.0.0.1:' + server.address().port);
  for (const [mode, n] of [
    ['fade', 100],
    ['fade', 1000],
    ['wave', 100],
    ['wave', 1000],
    ['wave', 2500],
  ]) {
    // Discard one warm-up pair per case, then alternate which implementation goes first.
    for (let j = -1; j < 6; j++)
      for (const lib of j % 2 ? ['svelte', 'swift'] : ['swift', 'svelte']) {
        const rec = await page.evaluate(
          async ({ mode, n, lib }) => {
            const { mount } = await import('/' + lib + '.mjs'),
              host = document.querySelector('main');
            const app = mount(host, n, mode);
            const raf = () => new Promise((r) => requestAnimationFrame(r));
            await raf();
            await raf();
            await raf();
            const dots = host.querySelectorAll('span');
            if (dots.length !== n || dots[n - 1].getBoundingClientRect().bottom > innerHeight)
              throw Error('dot count / viewport');
            // times measures rAF intervals. cost brackets only the action and synchronous flush.
            const times = [],
              cost = [],
              v = new Float64Array(n);
            let active = 0,
              end = 0,
              midpoint = null;
            const start = await raf();
            let last = start;
            if (mode === 'fade') {
              const t = performance.now();
              app.clear();
              cost.push(performance.now() - t);
            }
            for (;;) {
              const ts = await raf(),
                elapsed = ts - start;
              times.push(ts - last);
              last = ts;
              if (mode === 'wave') {
                for (let k = 0; k < n; k++) v[k] = 0.55 + 0.45 * Math.sin(k * 0.21 + elapsed / 155);
                const t = performance.now();
                app.paint(v);
                cost.push(performance.now() - t);
              } else {
                if (!active && elapsed >= 60) active = document.getAnimations().length;
                if (elapsed >= 500 && midpoint === null)
                  midpoint = Number(getComputedStyle(dots[n - 1]).opacity);
                if (!end && !host.querySelector('span')) end = elapsed;
              }
              if (elapsed >= (mode === 'fade' ? 1250 : 1500)) break;
            }
            if (mode === 'fade') {
              // Allow delayed cleanup without extending the callback sampling window.
              while (!end && last - start < 4000) {
                last = await raf();
                if (!host.querySelector('span')) end = last - start;
              }
            }
            if (mode === 'wave') {
              for (let k = 0; k < n; k++)
                if (!dots[k].style.opacity || Math.abs(Number(dots[k].style.opacity) - v[k]) > 0.0001)
                  throw Error('incorrect opacity');
            } else if (end < 980 || active !== n || !(midpoint > 0 && midpoint < 1)) {
              throw Error([lib, n, active, midpoint, end].join(','));
            }
            await app.destroy();
            host.replaceChildren();
            const rounded = (a) => a.map((value) => Number(value.toFixed(3)));
            return {
              mode,
              n,
              lib,
              times: rounded(times),
              cost: rounded(cost),
              active,
              end: Number(end.toFixed(3)),
              midpoint,
            };
          },
          { mode, n, lib },
        );
        if (pageError) throw pageError;
        if (j >= 0) {
          result.runs.push({ ...rec, round: j + 1 });
          console.log(mode, n, lib, j + 1, rec.times.length, rec.end);
        }
      }
  }
  const { runs, ...meta } = result;
  const records = runs.map((row) => JSON.stringify(row)).join(',\n  ');
  writeFileSync(
    join(home, 'samples.json'),
    JSON.stringify(meta).slice(0, -1) + ',\n"runs":[\n  ' + records + '\n]}\n',
  );
} finally {
  server.close();
  await browser.close();
}
