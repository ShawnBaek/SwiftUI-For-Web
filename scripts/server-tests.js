import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { startServer } from './dev-server.js';

const { child, url } = await startServer();
try {
  const fixture = await mkdtemp('server-test-');
  try {
    await writeFile(fixture + '/no head.html', '<!DOCTYPE html><body>Swift</body>');
    const page = await fetch(url + fixture + '/no%20head.html');
    assert.match(await page.text(), /^<!DOCTYPE html><script>addEventListener/);
    await symlink('../.git/config', fixture + '/index.html');
    assert.equal((await fetch(url + fixture + '/')).status, 404);
    await symlink('../..', fixture + '/parent');
    assert.equal((await fetch(url + fixture + '/parent/')).status, 404);
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
  const response = await fetch(url + 'Examples/Counter?test=1');
  assert.equal(response.url, url + 'Examples/Counter/?test=1');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<head>\s*<script>addEventListener\('error'/);
  assert.equal(Number(response.headers.get('content-length')), Buffer.byteLength(html));
  const head = await fetch(url + 'Examples/Counter/', { method: 'HEAD' });
  assert.equal(head.headers.get('content-length'), response.headers.get('content-length'));
  assert.equal(await head.text(), '');
  for (const [file, type] of [
    ['src/index.js', /javascript/], ['src/styles/index.css', /text\/css/],
    ['Examples/AppleSampleCodeProof/core-nfc.json', /application\/json/],
    ['docs/images/apple-sample-code-showcase.gif', /image\/gif/],
  ]) {
    const asset = await fetch(url + file + '?v=1');
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type'), type);
    assert.equal(asset.headers.get('access-control-allow-origin'), '*');
    assert.deepEqual(Buffer.from(await asset.arrayBuffer()), await readFile(file));
  }
  for (const file of ['.git/config', '%2egit/config', 'missing.js', '..%2Foutside', 'src/', 'src/%00.js']) {
    const result = await fetch(url + file);
    assert.ok([400, 403, 404].includes(result.status), file);
  }
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  await Promise.all(Array.from({ length: 100 }, async (_, i) => {
    const module = await fetch(url + 'src/Core/Renderer.js?v=' + i);
    assert.equal(module.status, 200);
    assert.ok((await module.text()).includes('registerRenderer'));
  }));
  console.log('Swift server checks passed, including 100 concurrent module requests');
} finally {
  child.kill();
}
