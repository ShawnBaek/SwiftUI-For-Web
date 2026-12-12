// Run from the SwiftUI-For-Web root with a fresh benchmark tools directory.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

if (!process.argv[2]) throw new Error('Pass the JS Framework Benchmark directory');
const target = join(process.argv[2], 'frameworks/keyed/swiftui-for-web');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
execFileSync(process.execPath, [
  'scripts/build.js', '--entry', 'Tests/Benchmark/js-framework-benchmark/index.html',
  '--out-dir', 'dist/jfb', '--bundle',
], { stdio: 'inherit' });

// Create a new fixture only. Never replace an existing upstream implementation.
mkdirSync(target);
const html = readFileSync('dist/jfb/index.html', 'utf8');
writeFileSync(join(target, 'index.html'), html.replace('</head>',
  '  <link rel="stylesheet" href="/css/currentStyle.css">\n</head>'));
copyFileSync('dist/jfb/bundle.js', join(target, 'bundle.js'));
writeFileSync(join(target, 'package.json'), JSON.stringify({
  name: 'js-framework-benchmark-swiftui-for-web',
  private: true,
  'js-framework-benchmark': {
    frameworkVersion: version + '-local',
    frameworkHomeURL: 'https://github.com/ShawnBaek/SwiftUI-For-Web',
    repoURL: 'https://github.com/ShawnBaek/SwiftUI-For-Web',
    language: 'JavaScript',
  },
}, null, 2));
// The upstream server discovers fixtures only when both package files exist.
execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts', '--offline'], { cwd: target });
