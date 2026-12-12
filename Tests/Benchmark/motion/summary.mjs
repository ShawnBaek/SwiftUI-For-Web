import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const data = JSON.parse(readFileSync(new URL('./samples.json', import.meta.url), 'utf8'));
const pct = (a, p) => a.slice().sort((x, y) => x - y)[Math.ceil(p * a.length) - 1];
const median = (a) => {
  const b = a.slice().sort((x, y) => x - y);
  return (b[Math.floor((a.length - 1) / 2)] + b[Math.floor(a.length / 2)]) / 2;
};
assert.equal(data.runs.length, 60);
console.log(
  '| Animation | Dots | Framework | Callbacks/s | p95 interval (ms) | Work (ms) | p95 work (ms) | Cleanup (ms) | Intervals >25 ms |',
);
console.log('|---|---:|---|---:|---:|---:|---:|---:|---:|');
for (const mode of ['fade', 'wave'])
  for (const n of mode === 'wave' ? [100, 1000, 2500] : [100, 1000])
    for (const lib of ['swift', 'svelte']) {
      const a = data.runs.filter((v) => v.mode === mode && v.n === n && v.lib === lib);
      assert.deepEqual(
        a.map((v) => v.round),
        [1, 2, 3, 4, 5, 6],
      );
      assert(
        a.every(
          (v) =>
            v.times.length > 0 &&
            v.times.every((t) => Number.isFinite(t) && t > 0) &&
            v.cost.every((t) => Number.isFinite(t) && t >= 0) &&
            v.cost.length === (mode === 'wave' ? v.times.length : 1),
        ),
      );
      if (mode === 'fade')
        assert(a.every((v) => v.active === n && v.midpoint > 0 && v.midpoint < 1 && v.end >= 980));
      const stat = (f, k = 2) => median(a.map(f)).toFixed(k);
      console.log(
        '| ' +
          [
            mode === 'fade' ? 'Fade out' : 'Opacity wave',
            n,
            lib === 'swift' ? 'SwiftUI for Web' : 'Svelte',
            stat((v) => (1000 * v.times.length) / v.times.reduce((x, y) => x + y), 1),
            stat((v) => pct(v.times, 0.95), 1),
            stat((v) => median(v.cost)),
            mode === 'wave' ? stat((v) => pct(v.cost, 0.95)) : '—',
            mode === 'fade' ? stat((v) => v.end, 1) : '—',
            a.reduce((s, v) => s + v.times.filter((t) => t > 25).length, 0) +
              ' / ' +
              a.reduce((s, v) => s + v.times.length, 0),
          ].join(' | ') +
          ' |',
      );
    }
