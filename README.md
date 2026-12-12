# SwiftUI-For-Web

Build browser interfaces in JavaScript with SwiftUI-style views, modifiers,
and state. The framework runs as native ES modules with no runtime dependencies.
You can develop without installing packages or running a build.

[Playground](https://shawnbaek.github.io/SwiftUI-For-Web/docs/playground/) ·
[Examples](https://shawnbaek.github.io/SwiftUI-For-Web/docs/) ·
[Guides](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/) ·
[Changelog](CHANGELOG.md)

## Run an example

Run these commands with Git and Swift 6 installed.

```sh
git clone https://github.com/ShawnBaek/SwiftUI-For-Web
cd SwiftUI-For-Web
swift serve.swift 8000
```

Open [Counter](http://127.0.0.1:8000/Examples/Counter/). Swift runs the local
server only. `npm run serve` starts the same server. You can deploy the
files to any static host.

The [Todo app](Examples/TodoApp/) shows two-way bindings and filtered lists.
See [Charts](Examples/Charts/) for data visualization and
[AppleSampleCodeProof](Examples/AppleSampleCodeProof/) for static rendering
and hydration.

## Write a counter

Save this as `counter.html` in the repository root and open
[127.0.0.1:8000/counter.html](http://127.0.0.1:8000/counter.html) with the
server running.

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Counter</title>
  <link rel="stylesheet" href="./src/styles/index.css">
  <div id="root"></div>
  <script type="module">
    import { App, Button, State, Text, VStack } from './src/index.js';

    const count = new State(0);

    App(() => VStack({ spacing: 12 },
      Text(() => `Count: ${count.value}`),
      Button('Increment', () => { count.value++; })
    ).padding(24)).mount('#root');
  </script>
</html>
```

The view body runs once at mount. Clicking **Increment** updates the text
through the function that reads `count.value`. The rest of the view stays in place.

| Use | Result |
|---|---|
| `Text(count)` | Follows the current value of a `State` or `Binding`. |
| `Text(count.value)` | Captures the value when the view is created. |
| `TextField('Name', name.binding)` | Reads and writes a string state. |
| `ForEach(items, { id: 'id' }, row => Text(row.title))` | Updates a keyed list when `items` is a `State` or `Binding`. |

Create `State` inside a view factory for each instance, or at module scope
to share it. Use `Show` for conditional content and `ForEach` for lists.
See the [reactivity design](docs/adr/0001-reactivity.md).

For a reactive list, keep the same item objects when reordering. Replacing
an object with a new one under the same key recreates that row. See the
[reactivity guide](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/reactivity-layout.html).

## Build for production

The optional Node.js build starts from an HTML page with an external module
script. Use named imports to let the builder omit unused framework modules.

```sh
node scripts/build.js --entry Examples/Counter/index.html --out-dir dist/counter --bundle --hash
```

Serve `dist/counter/` as the site root. The builder combines static imports,
splits dynamic imports into separate files, and adds content hashes to asset
names. Add `--incremental` to preserve unchanged output files on rebuild.
See `build-report.json` for sizes and the
[build guide](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/build.html)
for options and limitations.

For pages that need HTML before JavaScript loads, use
[`renderDocument` or `renderToString`](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/static-rendering.html)
in Node. On the client, `mount(host, { mode: 'adopt' })` reuses matching
server-rendered elements. You can also [activate individual sections](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/islands.html)
as they approach the viewport.

## Performance and tests

We ran the [JS Framework Benchmark](https://github.com/krausest/js-framework-benchmark/tree/c821254606a2450de0d90f5c95042ab4ab862e0b)
keyed table locally in Chrome 159. Both implementations passed `isKeyed`.
Times are medians in milliseconds, including rendering. These measurements
are separate from the [published results](https://krausest.github.io/js-framework-benchmark/).

| Operation (ms) | CPU slowdown | SwiftUI-For-Web | Svelte 5.42.1 |
|---|---:|---:|---:|
| Create 1,000 rows | 1× | 42.9 | 38.3 |
| Replace 1,000 rows | 1× | 50.0 | 43.9 |
| Swap rows 2 and 999 | 4× | 39.5 | 38.9 |
| Create 10,000 rows | 1× | 429.6 | 431.2 |
| Append 1,000 to 1,000 rows | 1× | 47.2 | 41.0 |
| Clear 1,000 rows | 4× | 31.0 | 21.3 |

The [full report](Tests/Benchmark/RESULTS.md#js-framework-benchmark) covers
all nine operations, memory, page size, first paint and reproduction steps.

Our separate [three-cell list test](Tests/Benchmark/RESULTS.md#keyed-list-updates-2026-12-12)
measures state changes through layout and excludes paint. The time to create
1,000 rows fell from 19.8 to 15.5 ms in that test. With mobile emulation,
median LCP fell from 408 to 380 ms, CLS stayed at zero and swap click latency
rose from 16 to 24 ms. See the [mobile measurements](Tests/Benchmark/RESULTS.md#mobile-cold-loads-2026-12-12)
and [animation checks](Tests/Benchmark/RESULTS.md#animation-checks-2026-12-12).

Run the checks with Node.js 20.6+ and a Chromium-based browser.

```sh
npm run validate
npm run bench -- --release
```

`validate` tests the source and the library built in `dist/`, then checks
the gzip size budget. It replaces any existing `dist/` contents.
`npm run bench -- --release` runs the three-cell test against that build.
The [upstream runner](Tests/Benchmark/RESULTS.md#reproduce-the-upstream-run) has separate setup steps.

## Contributing

Read the [contribution guidelines](AGENTS.md), [architecture](docs/ARCHITECTURE.md),
and [testing guide](docs/TESTING.md). See the [roadmap](docs/ROADMAP.md)
for planned work.

[MIT license](LICENSE) © Shawn Baek
