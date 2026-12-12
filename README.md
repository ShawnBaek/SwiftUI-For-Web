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

In five cold loads of the 1,000-row example under mobile emulation, median
LCP fell from 704 to 412 ms. Median click latency for swapping two rows fell
from 56 to 16 ms. CLS stayed at zero. These are local measurements of one
workload. The [benchmark report](Tests/Benchmark/RESULTS.md) covers the test
conditions, the Todo app, and a separate comparison with Svelte 5.

Run the checks with Node.js 20.6+ and a Chromium-based browser.

```sh
npm run validate
npm run bench -- --release
```

`validate` tests the source and the library built in `dist/`, then checks
the gzip size budget. It replaces any existing `dist/` contents. The benchmark
uses that library build.

## Contributing

Read the [contribution guidelines](AGENTS.md), [architecture](docs/ARCHITECTURE.md),
and [testing guide](docs/TESTING.md). See the [roadmap](docs/ROADMAP.md)
for planned work.

[MIT license](LICENSE) © Shawn Baek
