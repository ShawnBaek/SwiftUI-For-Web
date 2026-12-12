/**
 * In-place update benchmark (#53).
 *
 * Measures what the signal engine actually does on a state change: the
 * js-framework-benchmark scenarios, each driven by State writes and run to
 * completion (Scheduler.flushSync, then a forced layout read), on one
 * mounted app. Nothing remounts. Everything is synchronous, so the results
 * are in the page before its load event (the headless runner reads them
 * with --dump-dom).
 *
 *   node scripts/run-browser-tests.js --bench
 */
import { mountRows } from './swiftRows.js';

const ADJECTIVES = ['pretty', 'large', 'big', 'small', 'tall', 'short', 'long', 'handsome', 'plain', 'quaint'];
const NOUNS = ['table', 'chair', 'house', 'bbq', 'desk', 'car', 'pony', 'cookie', 'sandwich', 'burger'];
let nextId = 1;
let seed = 1;
const random = (max) => {
  seed = (seed * 16807) % 2147483647;
  return seed % max;
};
const buildRows = (makeLabel, count) => Array.from({ length: count }, () => ({
  id: nextId++,
  label: makeLabel(`${ADJECTIVES[random(ADJECTIVES.length)]} ${NOUNS[random(NOUNS.length)]}`),
}));

function runScenario(flushSync, name, iterations, setup, run, check) {
  const times = [];
  for (let i = 0; i < iterations; i++) {
    setup();
    flushSync();
    void document.body.offsetHeight;
    const start = performance.now();
    run();
    flushSync();
    void document.body.offsetHeight;
    times.push(performance.now() - start);
    if (i === 0) check(name);
  }
  check(name);
  times.sort((a, b) => a - b);
  return { name, median: times[Math.floor(times.length / 2)], min: times[0], max: times[times.length - 1], iterations };
}

export function runUpdateBenchmarks(host) {
  seed = nextId = 1;
  const app = mountRows(host);
  let rows = [];
  let selected = 0;
  const build = (count) => buildRows(app.makeLabel, count);
  const replace = (next) => { rows = next; app.setRows(next); };
  const ensureRows = () => { if (rows.length !== 1000) replace(build(1000)); };
  const reset = () => replace(build(1000));

  // Check the actual DOM outside the timer so failed updates cannot win.
  function check(name) {
    const nodes = host.querySelectorAll('[data-view="HStack"]');
    if (nodes.length !== rows.length) throw new Error(name + ': wrong row count');
    rows.forEach(({ id, label }, i) => {
      const cells = nodes[i].children;
      if (cells[0].textContent !== String(id) || cells[1].textContent !== label.value
          || cells[2].textContent !== (selected === id ? 'selected' : '')) {
        throw new Error(name + ': wrong cells in row ' + i);
      }
    });
  }

  const measure = (name, setup, run, count = 10) => runScenario(app.flushSync, name, count, setup, run, check);
  try {
    return [
      measure('Create 1,000 rows', () => replace([]), reset),
      measure('Replace all 1,000 rows', reset, reset),
      measure('Update every 10th row', ensureRows, () => {
        for (let i = 0; i < rows.length; i += 10) rows[i].label.value += ' !!!';
      }),
      measure('Select a row', ensureRows, () => {
        selected = rows[random(1000)].id;
        app.select(selected);
      }),
      measure('Swap two rows', ensureRows, () => {
        const next = rows.slice();
        [next[1], next[998]] = [next[998], next[1]];
        replace(next);
      }),
      measure('Remove one row', reset, () => replace(rows.filter((_, i) => i !== 500))),
      measure('Append 1,000 rows to 1,000', reset, () => replace([...rows, ...build(1000)]), 5),
      measure('Clear 1,000 rows', reset, () => replace([])),
    ];
  } finally {
    app.unmount();
  }
}
