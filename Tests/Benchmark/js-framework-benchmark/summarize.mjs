#!/usr/bin/env node
// Summarize one local run of the upstream JS Framework Benchmark. This script
// deliberately fails before writing its archive when a runner result is absent
// or has an unexpected sample count.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const benchmarkRoot = resolve(
  process.env.JS_FRAMEWORK_BENCHMARK_ROOT ?? `${root}/../js-framework-benchmark`,
);
const resultsDirectory = resolve(process.argv[2] ?? `${benchmarkRoot}/webdriver-ts/results`);
const archivePath = resolve(
  process.argv[3] ?? `${root}/Tests/Benchmark/js-framework-benchmark/five-way-samples.json`,
);

const frameworks = [
  ['SwiftUI for Web', 'swiftui-for-web'],
  ['Svelte', 'svelte'],
  ['React Hooks', 'react-hooks'],
  ['Vue', 'vue'],
  ['Vanilla JS', 'vanillajs'],
];
const cpu = [
  ['01_run1k', 'Create 1,000 rows'],
  ['02_replace1k', 'Replace all 1,000 rows'],
  ['03_update10th1k_x16', 'Update every tenth row'],
  ['04_select1k', 'Select a row'],
  ['05_swap1k', 'Swap rows 2 and 999'],
  ['06_remove-one-1k', 'Remove one row'],
  ['07_create10k', 'Create 10,000 rows'],
  ['08_create1k-after1k_x2', 'Append 1,000 rows'],
  ['09_clear1k_x8', 'Clear 1,000 rows'],
];
const other = [
  ['21_ready-memory', 'Ready memory', 'MiB'],
  ['22_run-memory', 'Memory after 1,000 rows', 'MiB'],
  ['25_run-clear-memory', 'Memory after five create/clear cycles', 'MiB'],
  ['41_size-uncompressed', 'Uncompressed transfer', 'KiB'],
  ['42_size-compressed', 'Brotli transfer', 'KiB'],
  ['43_first-paint', 'First paint', 'ms'],
];
const slowdowns = new Map([
  ['03_update10th1k_x16', 4],
  ['04_select1k', 4],
  ['05_swap1k', 4],
  ['06_remove-one-1k', 2],
  ['09_clear1k_x8', 4],
]);

function fail(message) {
  throw new Error(message);
}
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
function validNumbers(values, label, count) {
  if (
    !Array.isArray(values) ||
    values.length !== count ||
    values.some((value) => !Number.isFinite(value) || value < 0)
  ) {
    fail(`${label} must contain ${count} finite non-negative samples`);
  }
  return values;
}
async function json(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}
async function version(directory) {
  const pkg = await json(join(benchmarkRoot, 'frameworks/keyed', directory, 'package.json'));
  const meta = pkg['js-framework-benchmark'] ?? {};
  if (typeof meta.frameworkVersion === 'string') return meta.frameworkVersion || 'unversioned';
  const lock = await json(join(benchmarkRoot, 'frameworks/keyed', directory, 'package-lock.json'));
  const name = meta.frameworkVersionFromPackage;
  const value = lock.packages?.[`node_modules/${name}`]?.version ?? lock.dependencies?.[name]?.version;
  if (!value) fail(`Could not find ${name} version for ${directory}`);
  return value;
}

const archive = {
  source: {
    runner: 'krausest/js-framework-benchmark',
    revision: process.env.JS_FRAMEWORK_BENCHMARK_REVISION ?? 'unspecified',
  },
  frameworks: [],
  samples: [],
};
const table = new Map();
for (const [name, directory] of frameworks) {
  const release = await version(directory);
  const framework = directory + (release === 'unversioned' ? '' : '-v' + release) + '-keyed';
  archive.frameworks.push({ name, directory, framework, version: release });
  table.set(framework, new Map());
  for (const [benchmark] of [...cpu, ...other]) {
    const result = await json(join(resultsDirectory, framework + '_' + benchmark + '.json'));
    if (result.framework !== framework || result.benchmark !== benchmark || !result.keyed) {
      fail('Unexpected result for ' + framework + ' ' + benchmark);
    }
    const count = cpu.some(([id]) => id === benchmark) ? (benchmark === '04_select1k' ? 25 : 15) : 1;
    const values = result.values;
    const sample = { framework, benchmark };
    for (const field of count > 1 ? ['total', 'script', 'paint'] : ['DEFAULT']) {
      const label = [framework, benchmark, field].join(' ');
      sample[field] = validNumbers(values?.[field]?.values, label, count);
      if (
        Math.abs(median(sample[field]) - values[field].median) > 1e-6 ||
        !Number.isFinite(values[field].median)
      ) {
        fail('Inconsistent median for ' + label);
      }
    }
    archive.samples.push(sample);
    table.get(framework).set(benchmark, sample);
  }
}

function cell(sample, benchmark) {
  return median(sample.total ?? sample.DEFAULT).toFixed(benchmark.startsWith('2') ? 2 : 1);
}
function printTable(rows, includeSlowdown) {
  console.log(
    `| ${includeSlowdown ? 'Operation (ms)' : 'Metric'} |${includeSlowdown ? ' CPU slowdown |' : ''} ${archive.frameworks.map((item) => item.name).join(' | ')} |`,
  );
  console.log(
    `|---|${includeSlowdown ? '---:|' : ''}${archive.frameworks.map(() => '---:').join('|')}|`,
  );
  for (const [id, label, unit] of rows) {
    const values = archive.frameworks.map((item) => cell(table.get(item.framework).get(id), id));
    console.log(
      `| ${label}${unit ? ' (' + unit + ')' : ''} |${includeSlowdown ? ` ${slowdowns.get(id) ?? 1}× |` : ''} ${values.join(' | ')} |`,
    );
  }
}
printTable(cpu, true);
console.log('');
printTable(other, false);

// All validation precedes this write so a stale or partial run cannot replace
// the committed evidence.
const lines = archive.samples.map((sample) => JSON.stringify(sample)).join(',\n    ');
await writeFile(
  archivePath,
  [
    '{',
    '  "source": ' + JSON.stringify(archive.source) + ',',
    '  "frameworks": ' + JSON.stringify(archive.frameworks) + ',',
    '  "samples": [',
    '    ' + lines,
    '  ]',
    '}',
    '',
  ].join('\n'),
);
console.log(`\nWrote ${archivePath}`);
