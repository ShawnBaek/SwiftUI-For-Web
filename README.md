<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/wordmark-dark.png">
    <img src="docs/images/readme/wordmark.png" width="936" alt="SwiftUI for Web">
  </picture>
</p>

<p align="center">
  <strong>Build for the web with the SwiftUI patterns you already know.</strong><br>
  Plain JavaScript. No dependencies to install. No build step.
</p>

<p align="center">
  <a href="https://github.com/ShawnBaek/SwiftUI-For-Web/releases/tag/v0.1.0"><code>v0.1.0</code></a> ·
  <a href="https://shawnbaek.github.io/SwiftUI-For-Web/docs/playground/">Playground</a> ·
  <a href="https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/">Guides</a> ·
  <a href="https://shawnbaek.github.io/SwiftUI-For-Web/docs/">Examples</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#benchmarks">Benchmarks</a>
</p>

## Built with SwiftUI for Web

| [![NativeMobile website](docs/images/readme/native.png)](https://nativemobile.org/) | [![ShadowTeep website](docs/images/readme/shadow.png)](https://shadowteep.com/) | [![Apple Sample Code website](docs/images/readme/apple.png)](https://applesamplecode.com/) |
|:---|:---|:---|
| [NativeMobile](https://nativemobile.org/)<br>Interview prep for mobile engineers | [ShadowTeep](https://shadowteep.com/)<br>English shadowing practice | [Apple Sample Code](https://applesamplecode.com/)<br>Interactive sample explorer |

## Try a counter

[Open in the playground](https://shawnbaek.github.io/SwiftUI-For-Web/docs/playground/#code=gz.H4sIAAAAAAAAEy3NwQrCMBAE0Hu-YsBDEkyL91BBb54V7zWkUDTZkm6sUPrv1sbjLLNv-jBQYsw4DYPBOTNTNLhyy97g5j9scF-Te2JBlyhAjlPfce6rjlI1-Ye0QjiKI8NRjowG0U8FUAdtxeoqpdEc_44S2Fy11bVZY1lV8hJd8sFHlgblZS5o_W5f2e_3FosWWtfhd1Ryl4hYavsFwduQ6MQAAAA) and click **Increment** to update the count.

```js
import { App, Button, State, Text, VStack } from 'swiftui-for-web';

const count = new State(0);
App(() => VStack(
  Text(count),
  Button('Increment', () => { count.value++; })
)).mount('#root');
```

### Agent-friendly by design

Give your coding agent the counter and one instruction.

> Add a Reset button below Increment. Reuse the existing count state.

The view, state, and actions live in one file. [Try the edited counter](https://shawnbaek.github.io/SwiftUI-For-Web/docs/playground/#code=gz.H4sIAAAAAAAAE3WOMQvCMBCF9_yKA4ckNC3dQwXdXFXca7hC0SQlvVih9L-bNi4Oju_xve-ut4MPBDMchkHBMRJ5p-BCLaGCK75JwS0l84AFuuAt8HHqO4p92flQTnjnmjHj3UhgfHQEDTicskDUUrPkFUJCs_96BIPNKzZcqhTzVcFPzgS06IgryJM5S6tX-4xYFBqWn8EZR_wDpz_qFWdSVnatBd8F74lL_QEj411b8wAAAA)
and click **Reset** to return to zero.
For larger edits, point the agent to the [API types](src/index.d.ts),
[examples](Examples/), and [project conventions](AGENTS.md).

## Architecture

**What has to run again when the count changes?** The counter builds its stack
and button once. The renderer installs a small function, called an *effect*,
that reads the count and writes to a single span. The next click runs that
effect again. The stack and button stay in place.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/architecture-dark.png">
  <img src="docs/images/readme/architecture.png" width="936" alt="Mount turns a view into a frozen descriptor, renders it and binds the span. A click updates State and schedules the text effect. Unmount disposes the root and releases the DOM tree.">
</picture>

### How does one click reach the DOM?

1. **Mount and subscribe.** [`mount`](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/SignalRenderer.js#L48-L100) creates a root that owns the view’s effects. The view factory returns [frozen descriptors](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/ViewDescriptor.js#L44-L72). The renderer selects a builder by view type, applies modifiers in order and [binds the text](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Renderer.js#L232-L265). Reading `count.value` inside the effect registers it as an observer.
2. **Batch writes.** The [delegated click handler](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/EventDelegate.js#L189-L217) opens a batch. A [changed value](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Data/State.js#L60-L81) signals its [observers](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Data/Signal.js#L487-L495). The scheduler queues each callback once. When the outermost batch closes, [`endBatch()`](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Scheduler.js#L147-L159) flushes the counter update.
3. **Release resources.** [`app.unmount()`](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/App/App.js#L158-L174) stops event delegation for its host and disposes the root. Cleanup [disconnects observers](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Data/Signal.js#L237-L275) and [releases elements](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/ElementPool.js#L121-L171). Only eligible elements go back into the pool.

**Try it.** Replace the button in the counter with the following line.

```js
Button('Add two', () => { count.value++; count.value++; })
```

In a Chrome check, one click took the counter from 0 to 2. The text effect
ran once after the click, the view factory ran once in total, and the original
span and button stayed mounted.

The trade-off is explicit tracking. `Text(count)` stays live. Use
`Text(() => 'Count ' + count.value)` for derived text. `Text(count.value)`
takes a snapshot. A `State` created inside the factory belongs to that instance.
The example’s module-level `count` is shared.

### What changes at 10,000 rows?

A [reactive `ForEach`](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/View/List/ForEach.js#L86-L97) tracks two kinds of
change. A row can subscribe to its own label, while the list watches the
collection for inserts, removals and moves.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/keyed-rows-dark.png">
  <img src="docs/images/readme/keyed-rows.png" width="936" alt="A B C D becomes B C D A. A moves from index 0 to 3. B, C and D shift left without moving their DOM nodes. All four nodes are reused.">
</picture>

Every row gets a new index, but only A moves. Moving A from the start to
the end shifts B, C and D one position to the left without detaching them.

Read the **original index** under each row in the new order. B, C, D and A
started at positions `[1, 2, 3, 0]`. The longest increasing subsequence,
`[1, 2, 3]`, tells the renderer it can leave B, C and D in place. In Chrome,
we verified that the renderer reused all four DOM nodes and moved only A.

| Change | Work the renderer performs |
|---|---|
| Edit a label stored in `State` | Run the label’s subscribers. The collection can stay untouched. |
| Append rows | Scan the collection, reuse existing entries and batch a new suffix into a document fragment when possible. |
| Reorder existing objects | Keep an O(n) key map. Only reorders need the [O(n log n) subsequence pass](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Renderer.js#L1372-L1393). |
| Replace an object with the same key | [Rebuild that row](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Renderer.js#L1430-L1451) so its event handlers and effects capture the new item. |
| Clear the list | Dispose each row’s effects. [Bulk removal](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Renderer.js#L1484-L1509) is possible when no rows remain and no exit transitions need the old nodes. |

The [10,000-row benchmark](#benchmarks) builds the full table. The keyed map
saves work on later edits, but the first render still allocates an owner and
DOM nodes for each row. Bulk removal also leaves per-row cleanup.

<details>
<summary>How do scheduling, focus and failures affect correctness?</summary>

- **Scheduling.** The [scheduler](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Scheduler.js#L102-L130) can raise the priority of pending work. A synchronous flush drains sync, discrete and default work. Transition work uses animation frames and idle work gets a separate queue.
- **Failure isolation.** A [throwing callback](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Scheduler.js#L188-L197) is reported while other scheduled callbacks continue. A [100-pass guard](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Scheduler.js#L239-L284) stops a runaway synchronous flush. If building a row fails, the list [disposes newly created roots](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Renderer.js#L1467-L1476) before rethrowing.
- **Keyboard focus.** The [move loop](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Renderer.js#L1525-L1550) uses `moveBefore` when available. On older browsers it keeps the focused row attached and moves its siblings around it.

</details>

<details>
<summary>How does a server-rendered page become interactive?</summary>

1. **Render in Node.** [`renderToString`](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Server/renderToString.js#L49-L65) runs the renderer against a DOM shim, serializes HTML and disposes the temporary owner.
2. **Adopt in the browser.** `mount(host, { mode: 'adopt' })` [claims matching elements](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/Hydration.js#L1-L25) while rendering. Listeners and effects bind directly to those elements. A mismatch creates fresh elements where needed. [Development builds](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/Core/SignalRenderer.js#L161-L198) report the first markup difference.
3. **Defer optional sections.** [`whenVisible`](https://github.com/ShawnBaek/SwiftUI-For-Web/blob/f40241d8b10131aefc8f4236408f4dc4f9124b9c/src/App/whenVisible.js#L16-L46) can load an interactive section near the viewport. It defaults to a 200 px margin and loads immediately if `IntersectionObserver` is unavailable.

</details>

[Architecture and invariants](docs/ARCHITECTURE.md) ·
[Reactivity design](docs/adr/0001-reactivity.md) ·
[Hydration and islands](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/islands.html)

## Run locally

With Git and Swift 6 installed, run the following commands.

```sh
git clone https://github.com/ShawnBaek/SwiftUI-For-Web
cd SwiftUI-For-Web
swift serve.swift 8000
```

Open [Counter](http://127.0.0.1:8000/Examples/Counter/). Swift serves the files
locally. The browser runs JavaScript. You can also use any static HTTP server.
Try the [Todo app](Examples/TodoApp/) for bindings and filtered lists or
[Charts](Examples/Charts/) for data visualization.

<details>
<summary>Run the playground counter in a single HTML file</summary>

The playground resolves `swiftui-for-web` for you. Locally, import the module
by path. Save this as `counter.html` in the repository root and open
[the local page](http://127.0.0.1:8000/counter.html).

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
    App(() => VStack(
      Text(count),
      Button('Increment', () => { count.value++; })
    )).mount('#root');
  </script>
</html>
```

</details>

<details>
<summary>Deploy a static site or pre-render HTML</summary>

Deploy the files directly to a static host. For a smaller release, the
[optional Node.js build](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/build.html)
bundles the modules you use and adds content hashes to asset names.

```sh
node scripts/build.js --entry Examples/Counter/index.html --out-dir dist/counter --bundle --hash
```

Serve `dist/counter/` as the site root. Check `build-report.json` for sizes.

For content that should appear before JavaScript loads, add
[`--prerender`](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/build.html#prerender)
to the build. To generate whole documents yourself, use
[`renderDocument` or `renderToString`](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/static-rendering.html)
in Node. On the client, `mount(host, { mode: 'adopt' })` reuses matching
elements. You can also [activate individual sections](https://shawnbaek.github.io/SwiftUI-For-Web/docs/guides/islands.html)
as they approach the viewport. See the [sample explorer demo](Examples/AppleSampleCodeProof/).

</details>

## Benchmarks

### JS Framework Benchmark

SwiftUI for Web is part of the [official benchmark repository](https://github.com/krausest/js-framework-benchmark/tree/master/frameworks/keyed/swiftui-for-web).
These are the maintainers’ measurements from their
[development snapshot](https://krausest.github.io/js-framework-benchmark/current.html),
read on December 27, 2026 (page updated December 14). It is a preview, and may mix browser versions
and run counts. The latest official release, Chrome 158, predates our entry.

| Maintainers’ snapshot | SwiftUI for Web | Svelte | React Hooks | Vue | Vanilla JS |
|---|---:|---:|---:|---:|---:|
| **CPU score** (weighted geometric mean) | **1.33** | 1.19 | 1.57 | 1.30 | 1.03 |
| Create 1,000 rows (ms) | 24.2 | 21.7 | 24.6 | 23.7 | 19.9 |
| Replace all 1,000 rows (ms) | 28.2 | 24.4 | 28.4 | 26.1 | 21.2 |
| Update every tenth row (ms) | 11.3 | 10.6 | 14.1 | 12.4 | 9.3 |
| Select a row (ms) | 3.9 | 4.8 | 5.5 | 3.6 | 2.6 |
| Swap two rows (ms) | 12.9 | 12.8 | 87.4 | 13.0 | 10.7 |
| Remove one row (ms) | 10.2 | 10.4 | 11.2 | 12.4 | 9.7 |
| Create 10,000 rows (ms) | 255.1 | 223.3 | 341.6 | 241.7 | 206.9 |
| Append 1,000 rows (ms) | 27.7 | 24.8 | 28.0 | 26.5 | 22.5 |
| Clear 1,000 rows (ms) | 16.8 | 10.3 | 16.4 | 12.0 | 8.2 |
| **Memory score** (geometric mean) | **2.17** | 1.51 | 2.64 | 1.96 | 1.04 |
| Brotli transfer (kB) | 30.6 | 9.7 | 51.4 | 23.3 | 2.5 |
| First paint (ms) | 64.8 | 61.8 | 228.9 | 94.8 | 58.7 |

Lower is better. A score of 1.00 would be the fastest result in every test.
The entry is listed as `v3.1.0-f40241d`, the development snapshot before `v0.1.0`.

#### Local run

We ran all 15 [upstream metrics](https://github.com/krausest/js-framework-benchmark/tree/c821254606a2450de0d90f5c95042ab4ab862e0b)
locally on an Apple M1 Pro in headless Chrome 159. All five apps passed the
keyed checks. These results are from our machine, so don’t compare them with
the table above. See the maintainers’
[full public results](https://krausest.github.io/js-framework-benchmark/) and
[our submission](https://github.com/krausest/js-framework-benchmark/pull/2187).

SwiftUI for Web updated every tenth row in 26.7 ms and selected a row in
11.8 ms. Svelte took 29.5 and 14.4 ms respectively. Creating 10,000 rows
took 443.0 ms with SwiftUI for Web and 396.7 ms with Svelte.

Times include rendering. Lower is faster. Each cell is the median of 15 runs
or 25 for selection. Compare within each row at the indicated CPU slowdown.

| Operation (ms) | CPU slowdown | SwiftUI for Web | Svelte | React Hooks | Vue | Vanilla JS |
|---|---:|---:|---:|---:|---:|---:|
| Create 1,000 rows | 1× | 39.0 | 35.4 | 41.4 | 38.5 | 31.5 |
| Replace all 1,000 rows | 1× | 45.6 | 40.2 | 48.4 | 42.0 | 35.0 |
| Update every tenth row | 4× | 26.7 | 29.5 | 32.8 | 36.9 | 21.5 |
| Select a row | 4× | 11.8 | 14.4 | 15.1 | 11.7 | 9.2 |
| Swap rows 2 and 999 | 4× | 35.5 | 35.2 | 180.5 | 38.5 | 32.4 |
| Remove one row | 2× | 23.2 | 21.8 | 26.4 | 23.5 | 20.3 |
| Create 10,000 rows | 1× | 443.0 | 396.7 | 567.3 | 438.7 | 371.2 |
| Append 1,000 rows | 1× | 44.6 | 38.7 | 46.6 | 41.6 | 36.9 |
| Clear 1,000 rows | 4× | 30.4 | 19.7 | 28.0 | 23.0 | 15.7 |

<details>
<summary>Memory, transfer size and first paint</summary>

| Metric | SwiftUI for Web | Svelte | React Hooks | Vue | Vanilla JS |
|---|---:|---:|---:|---:|---:|
| Ready memory (MiB) | 0.96 | 0.68 | 1.19 | 0.82 | 0.58 |
| Memory after 1,000 rows (MiB) | 3.51 | 2.86 | 4.39 | 3.91 | 1.87 |
| Memory after five create/clear cycles (MiB) | 1.74 | 0.85 | 1.97 | 1.20 | 0.66 |
| Uncompressed transfer (KiB) | 135.7 | 26.6 | 190.3 | 64.3 | 11.3 |
| Brotli transfer (KiB) | 30.6 | 9.7 | 51.4 | 23.3 | 2.5 |
| First paint (ms) | 83.9 | 105.0 | 410.0 | 175.4 | 99.9 |

One sample per cell. Transfer sizes exclude shared CSS and HTTP headers.
First paint measures the empty table.

</details>

Tested December 12, 2026 with SwiftUI for Web development commit
[`f40241d`](https://github.com/ShawnBaek/SwiftUI-For-Web/tree/f40241d8b10131aefc8f4236408f4dc4f9124b9c), Svelte 5.42.1,
React 19.2.0, Vue 3.5.39 and Vanilla JS.
[Method and samples](Tests/Benchmark/RESULTS.md#js-framework-benchmark) ·
[Reproduce the run](Tests/Benchmark/RESULTS.md#reproduce-the-upstream-run)

### Animation

With 1,000 dots fading out, SwiftUI for Web recorded a median of 58.8 callbacks
per second and Svelte recorded 53.6. For a continuous opacity
wave, both reached 60 callbacks per second at 1,000 dots. Svelte spent less
time writing state and flushing updates.

| Animation | Dots | SwiftUI for Web | Svelte |
|---|---:|---:|---:|
| Fade out (callbacks/s) | 100 | 60.0 | 60.0 |
| Fade out (callbacks/s) | 1,000 | 58.8 | 53.6 |
| Opacity wave (ms per update) | 100 | 0.60 | 0.25 |
| Opacity wave (ms per update) | 1,000 | 2.25 | 1.40 |
| Opacity wave (ms per update) | 2,500 | 5.35 | 3.27 |

These are separate [local animation tests](Tests/Benchmark/RESULTS.md#animation-comparison).
Each value is a median across six runs. Callback timing measures how often
the browser scheduled JavaScript. Displayed frame rates can differ.

### Mobile loading

In a [mobile lab test](Tests/Benchmark/RESULTS.md#mobile-cold-loads-2026-12-12)
on a 1,000-row page, median LCP fell from 408 to 380 ms and CLS stayed at zero.
Swap click latency rose from 16 to 24 ms. The test used five cold loads per
build and one click per visit, too few to estimate field INP.

## Contributing

Read the [project conventions](AGENTS.md), [testing guide](docs/TESTING.md),
[roadmap](docs/ROADMAP.md) and [changelog](CHANGELOG.md). To check a change
with Node.js 20.6+ and a Chromium-based browser, run

```sh
npm run validate
npm run bench -- --release
```

`validate` replaces `dist/`, tests the source and release builds, and checks the
gzip size budget. The second command runs the [three-cell list test](Tests/Benchmark/RESULTS.md#keyed-list-updates-2026-12-12).

[MIT license](LICENSE) © Shawn Baek
