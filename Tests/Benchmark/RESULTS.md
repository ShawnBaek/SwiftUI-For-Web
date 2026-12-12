# Benchmark Results

## JS Framework Benchmark

We ran the [upstream driver at `c821254`](https://github.com/krausest/js-framework-benchmark/tree/c821254606a2450de0d90f5c95042ab4ab862e0b)
locally on December 12, 2026. Both implementations passed the upstream
`isKeyed` checks for table structure and row identity. The project has not
submitted this adapter for the [public results](https://krausest.github.io/js-framework-benchmark/).

[SwiftUI-For-Web](js-framework-benchmark/main.js) uses `State`, `ForEach` and the
same keyed renderer as the library. Custom renderers supply the required
`tbody`, `tr` and cells. The comparator is the upstream
[keyed Svelte app](https://github.com/krausest/js-framework-benchmark/tree/c821254606a2450de0d90f5c95042ab4ab862e0b/frameworks/keyed/svelte)
built with its lockfile.

The driver measures time from the click event through rendering in Chrome.
It logged some delays over 5 ms between mouse down and click. Those delays
precede the timing window. This metric does not measure field INP.
The [three-cell list test](#keyed-list-updates-2026-12-12) uses different markup,
a different Svelte version and a shorter timing window.

### Keyed table timings

Median total duration in milliseconds. Lower is faster. Each operation has
15 samples per framework, except selection with 25. CPU slowdown follows the
[driver configuration](https://github.com/krausest/js-framework-benchmark/blob/c821254606a2450de0d90f5c95042ab4ab862e0b/webdriver-ts/src/benchmarksCommon.ts).
Compare the two times within each row. The results retain all samples, even a
104.8 ms SwiftUI-For-Web sample for creating 1,000 rows.

| Operation | CPU slowdown | SwiftUI-For-Web | Svelte 5.42.1 |
|---|---:|---:|---:|
| 01 · Create 1,000 rows | 1× | 42.9 | 38.3 |
| 02 · Replace 1,000 rows | 1× | 50.0 | 43.9 |
| 03 · Update every tenth row of 1,000 | 4× | 35.7 | 33.2 |
| 04 · Select a row | 4× | 14.9 | 16.1 |
| 05 · Swap rows 2 and 999 | 4× | 39.5 | 38.9 |
| 06 · Remove one row | 2× | 24.8 | 23.2 |
| 07 · Create 10,000 rows | 1× | 429.6 | 431.2 |
| 08 · Append 1,000 to 1,000 rows | 1× | 47.2 | 41.0 |
| 09 · Clear 1,000 rows | 4× | 31.0 | 21.3 |

Clearing the table showed the largest relative gap. SwiftUI-For-Web took
46% longer, with median script time of 26.6 ms versus 16.5 ms. Creating
10,000 rows took nearly the same total time, despite longer script time
(83.2 vs 46.1 ms) and shorter paint time (333.6 vs 369.8 ms). Each metric
has its own median. Small differences such as the 1.6 ms gap on 10,000 rows
fall within the observed variation.

### Memory, transfer size and first paint

The default run collects one sample per metric. Memory uses
`measureUserAgentSpecificMemory()`. Transfer sizes exclude shared CSS and
HTTP headers. First paint is for the initial page with an empty table.

| Metric | SwiftUI-For-Web | Svelte 5.42.1 |
|---|---:|---:|
| 21 · Page ready (MiB) | 0.96 | 0.67 |
| 22 · After creating 1,000 rows (MiB) | 3.50 | 2.87 |
| 25 · After five create/clear cycles (MiB) | 1.66 | 0.86 |
| 41 · Uncompressed (KiB) | 133.2 | 26.6 |
| 42 · Brotli (KiB) | 29.8 | 9.7 |
| 43 · First paint (ms) | 187.2 | 80.1 |

### Reproduce the upstream run

We used an Apple M1 Pro, macOS 27.2.1, Node.js 26.0.0 and headless Chrome
159.0.8154.58 at 1280 × 800. The default Puppeteer driver ran Svelte first
for each operation. See the [recorded samples](js-framework-benchmark/samples.json).

From the repository root, use a fresh directory under `test-results/` for the
optional tools. The [setup script](js-framework-benchmark/prepare.js) builds
into `dist/jfb` and installs the fixture in the extracted benchmark directory.
It refuses to overwrite an existing implementation. To repeat the measurements
with the same build, restart the server and run the two checks below.

```sh
rev=c821254606a2450de0d90f5c95042ab4ab862e0b
tools=test-results/jfb-c821254
mkdir -p "$tools"
curl -fL "https://codeload.github.com/krausest/js-framework-benchmark/tar.gz/$rev" -o "$tools/bench.tar.gz"
tar -xzf "$tools/bench.tar.gz" -C "$tools" --strip-components 1 \
  "js-framework-benchmark-$rev/css" "js-framework-benchmark-$rev/server" \
  "js-framework-benchmark-$rev/webdriver-ts" "js-framework-benchmark-$rev/frameworks/keyed/svelte"
for dir in server webdriver-ts frameworks/keyed/svelte; do
  (cd "$tools/$dir" && npm ci --ignore-scripts --no-audit --no-fund) || exit 1
done
(cd "$tools/frameworks/keyed/svelte" && npm run build-prod)
(cd "$tools/webdriver-ts" && npm run compile)
node Tests/Benchmark/js-framework-benchmark/prepare.js "$tools"
(cd "$tools/server" && npm start)
```

Leave the server running on localhost port 8080. In another terminal from the
repository root, run both checks and confirm both names appear in the output.

```sh
cd test-results/jfb-c821254/webdriver-ts
npm run isKeyed -- --headless true keyed/swiftui-for-web keyed/svelte
npm run bench -- --headless true --framework keyed/swiftui-for-web keyed/svelte
```

The driver writes JSON under `results/` and Chrome traces under `traces/`.
Stop the server with Ctrl+C when finished.

## Keyed list updates (2026-12-12)

This local test uses operations inspired by [JS Framework Benchmark](https://github.com/krausest/js-framework-benchmark).
It uses its own DOM and timing harness. The numbers cannot be ranked against the
public results. The two adapters render the same three text cells per keyed row
on one mounted app. [updates.js](updates.js) times the state writes, synchronous
flush and forced layout. It verifies the rendered cells outside the timer.
Page load and paint are excluded.

| Operation (ms) | SwiftUI-For-Web before | SwiftUI-For-Web after | Svelte 5 |
|---|---:|---:|---:|
| Create 1,000 rows | 19.8 | 15.5 | 13.7 |
| Replace all 1,000 rows | 20.7 | 16.0 | 13.5 |
| Update every tenth row | 1.3 | 1.4 | 1.3 |
| Select one row | 0.9 | 0.8 | 0.7 |
| Swap two rows | 0.7 | 0.7 | 0.7 |
| Remove one row | 0.7 | 0.9 | 0.9 |
| Append 1,000 to 1,000 rows | 18.5 | 13.2 | 13.8 |
| Clear 1,000 rows | 3.5 | 1.9 | 1.1 |

The baseline is [`ce38bfb`](https://github.com/ShawnBaek/SwiftUI-For-Web/commit/ce38bfb3d6a251dae4573ec0baf0afe4ed0103a3).
Creating, replacing and appending rows took 22%, 23% and 29% less time,
respectively. Clearing the list took 46% less time but still cost 0.8 ms more
than Svelte. Single-row removal rose by 0.2 ms and partial updates by 0.1 ms.
Small differences should be read in light of run-to-run variation.

Plain text stacks can now clone a blank DOM structure and bind each cell
independently. Modified text, headings, hydration and custom text renderers
use the general path. A keyed list batches new rows at the end and removes
disjoint rows together when they have no exit transitions. These results
apply to the text-heavy workload tested here.

### Method

We ran five pairs of release builds and Svelte 5.56.6 on the same Mac with
Chrome 159.0.8154.58, before and after the changes. Each pair ran SwiftUI-For-Web
first, then Svelte, with fresh headless browser profiles and no mobile emulation.
The table shows the median of the five per-run medians, in milliseconds.
Each run uses the upper middle of ten samples, or the middle of five for append.
The Svelte column is from the five pairs run with the new build. One run of the
new build took 67.3 ms to create rows. All runs are included.

<details>
<summary>Per-run medians in milliseconds</summary>

| Build | Run | Create | Replace | Update | Select | Swap | Remove | Append | Clear |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Before | 1 | 19.0 | 20.7 | 1.6 | 0.9 | 0.7 | 0.7 | 19.2 | 3.5 |
| Before | 2 | 19.8 | 20.4 | 1.4 | 0.9 | 0.8 | 0.7 | 26.6 | 3.6 |
| Before | 3 | 20.0 | 21.5 | 1.2 | 0.7 | 0.6 | 0.8 | 18.5 | 3.7 |
| Before | 4 | 20.7 | 20.7 | 1.3 | 0.9 | 0.6 | 0.8 | 16.8 | 3.5 |
| Before | 5 | 19.7 | 20.5 | 1.3 | 0.8 | 0.7 | 0.7 | 17.4 | 3.4 |
| Svelte (before) | 1 | 13.1 | 12.7 | 1.1 | 0.6 | 0.7 | 0.8 | 12.4 | 1.1 |
| Svelte (before) | 2 | 13.3 | 13.8 | 1.4 | 0.6 | 0.6 | 0.9 | 14.2 | 1.1 |
| Svelte (before) | 3 | 13.4 | 12.5 | 1.1 | 0.5 | 0.6 | 0.7 | 14.0 | 1.1 |
| Svelte (before) | 4 | 13.5 | 12.5 | 1.2 | 0.5 | 0.7 | 0.8 | 12.1 | 1.1 |
| Svelte (before) | 5 | 13.8 | 12.9 | 1.3 | 0.7 | 0.7 | 0.8 | 13.7 | 1.2 |
| After | 1 | 14.8 | 16.0 | 1.4 | 1.0 | 0.7 | 0.9 | 14.8 | 2.1 |
| After | 2 | 67.3 | 18.5 | 1.3 | 0.8 | 0.7 | 0.8 | 13.1 | 2.0 |
| After | 3 | 14.5 | 14.2 | 1.3 | 0.8 | 0.7 | 0.9 | 13.2 | 1.8 |
| After | 4 | 15.5 | 14.7 | 1.5 | 0.8 | 0.8 | 1.0 | 13.0 | 1.8 |
| After | 5 | 17.0 | 20.5 | 1.7 | 0.7 | 0.8 | 1.2 | 16.6 | 1.9 |
| Svelte (after) | 1 | 14.0 | 13.5 | 1.3 | 0.7 | 0.7 | 1.0 | 13.8 | 1.2 |
| Svelte (after) | 2 | 13.2 | 12.8 | 1.3 | 0.7 | 0.8 | 0.9 | 14.0 | 1.1 |
| Svelte (after) | 3 | 13.7 | 16.0 | 1.6 | 0.6 | 0.7 | 0.9 | 12.2 | 1.3 |
| Svelte (after) | 4 | 13.3 | 12.8 | 1.2 | 0.6 | 0.7 | 0.9 | 13.3 | 1.1 |
| Svelte (after) | 5 | 15.4 | 15.9 | 1.4 | 0.7 | 0.8 | 1.1 | 15.7 | 1.1 |

</details>

To reproduce, use a project with Svelte 5 and Vite 8.1.5 already installed.
[compile-svelte.js](compile-svelte.js) compiles the [Svelte fixture](SvelteRows.svelte)
in memory without loading the project's configuration or writing to it.

```sh
npm run build
for i in 1 2 3 4 5; do
  npm run bench -- --release
  npm run bench -- --svelte /absolute/path/to/svelte-project
done
```

## Mobile cold loads (2026-12-12)

Five fresh Chrome profiles per example and build, comparing `ce38bfb` with
the new SwiftUI-For-Web release build. Both used the Swift server and
`--bundle`. Chrome emulated a 390 × 844 CSS pixel viewport at DPR 2,
4× CPU slowdown, 100 ms latency and unlimited throughput. Values are medians.

| Workload | LCP before → after | Click before → after | CLS before → after | Gzip before → after |
|---|---:|---:|---:|---:|
| 1,000 rows, swap positions 2 and 999 | 408 → 380 ms | 16 → 24 ms | 0 → 0 | 35.2 → 36.2 KB |
| TodoApp, toggle first item | 324 → 328 ms | <16 → <16 ms | 0 → 0 | 39.3 → 40.4 KB |

The list click increased by one Event Timing bucket. The five samples were
24, 16, 16, 16, 16 ms before and 24, 16, 24, 16, 24 ms after. The two sets
overlap. A single click per visit cannot establish field INP or isolate the
cause of a timing change. Use [Core Web Vitals](https://web.dev/articles/vitals)
at the 75th percentile of real visits to evaluate user experience.

The harness samples LCP before input, clicks once, verifies a visible text
change and takes the longest Event Timing duration for that interaction.
Chrome omits events shorter than 16 ms. CLS uses the largest session window
without recent input through 800 ms after the click.

```sh
node scripts/build.js --entry Tests/Benchmark/interaction.html --bundle --out-dir dist/rows
node scripts/build.js --entry Examples/TodoApp/index.html --bundle --out-dir dist/todo
node scripts/cold-load.js --runs 5 --wait 1700 --vitals button dist/rows/
node scripts/cold-load.js --runs 5 --wait 1550 --vitals '[data-view="For"] button' dist/todo/
```

## Animation checks (2026-12-12)

One headless Chromium session per build using the source examples served by
Swift. The [Playwright spec](animation-profile.spec.js) samples callback
intervals with `requestAnimationFrame` for 1.5–2.5 seconds per scenario.
A slow interval exceeds 25 ms, based on a 60 Hz target. These short samples
can flag stalls. They do not measure compositor drops or establish a trend.

| Example | FPS before → after | p95 interval before → after | Longest interval before → after | Slow intervals before → after |
|---|---:|---:|---:|---:|
| Counter, rapid increments | 49.4 → 58.7 | 16.7 → 16.8 ms | 281.5 → 49.9 ms | 1 → 1 |
| TodoApp, type and add | 58.5 → 59.7 | 16.8 → 16.8 ms | 66.6 → 33.2 ms | 1 → 1 |
| Netflix, open and close a card | 60.0 → 59.2 | 16.7 → 16.7 ms | 16.8 → 50.0 ms | 0 → 1 |

With optional Playwright and Chromium already available, run the following.

```sh
npx playwright test Tests/Benchmark/animation-profile.spec.js --workers=1 --grep 'TodoApp|Counter|Netflix — open'
```

## Earlier measurements (before `ce38bfb`)

### First optimization pass, mobile lab measurements

Five fresh Chrome 159 profiles per page and build on the same Mac. Values are
medians. The baseline used the runtime and builder at `b8c143b` with the same
workload. Both builds used `--bundle`. The local server ran with 100 ms
emulated network latency, unlimited throughput, a 390 × 844 CSS pixel viewport
at DPR 2 and 4× CPU slowdown. These are short lab visits. Assess [Core Web
Vitals](https://web.dev/articles/vitals) using real visits at the 75th
percentile, separately for mobile and desktop.

| Page and interaction | LCP before → after | Click before → after | CLS before → after |
|---|---:|---:|---:|
| 1,000 scrollable rows, swap positions 2 and 999 | 704 → 412 ms | 56 → 16 ms | 0 → 0 |
| TodoApp, toggle first item | 444 → 320 ms | 16 → 16 ms | 0 → 0 |

The harness samples LCP before the first input, then sends one trusted click
and checks that visible text changes. The click column uses the longest Event
Timing duration for that interaction. Chrome quantizes durations and omits
events under 16 ms, shown as `<16` when the median falls below the threshold.
This single click cannot establish field INP. CLS uses the largest session
window without recent input through 800 ms after the click.

The first optimized list build measured 380 ms LCP. After adding focus
preservation for moving rows, a second five-run sample measured 412 ms.
The table reports the second sample. Click latency and CLS were unchanged.
The difference between runs does not isolate the cost of focus preservation.

Run from the repository root with Node 20.6+ and Chrome. Build the examples
after any library build, which replaces `dist/`.

```sh
node scripts/build.js --entry Tests/Benchmark/interaction.html --bundle --out-dir dist/rows
node scripts/build.js --entry Examples/TodoApp/index.html --bundle --out-dir dist/todo
node scripts/cold-load.js --runs 5 --wait 1700 --vitals button dist/rows/
node scripts/cold-load.js --runs 5 --wait 1550 --vitals '[data-view="For"] button' dist/todo/
```

### First optimization pass, Svelte 5 comparison

The optional reference uses the Svelte compiler and Vite from an existing
Svelte project. It builds the local fixture in memory. No installation or
network access is required for SwiftUI-For-Web. The same seeded data,
layout, keyed identities and actions run through `updates.js`. Each adapter
uses reactive labels and its own synchronous flush. The timer includes
layout and excludes DOM correctness checks, page load and paint.

```sh
npm run build
npm run bench -- --release
npm run bench -- --svelte /absolute/path/to/svelte-project
```

Chrome 159 on the same Mac, without mobile emulation. Each value is the
median of three runs in milliseconds. Each run reports the middle sorted
sample (upper middle for ten iterations, five iterations for append).
The baseline used the release library at `b8c143b` with this harness.
The Svelte fixture was compiled with Svelte 5.56.6 and Vite 8.1.5.
Compare the scale of each operation. Differences near 0.1 ms are too small
to rank the frameworks reliably.

| Operation | SwiftUI before | SwiftUI after | Svelte |
|---|---:|---:|---:|
| Create 1,000 rows | 39.5 | 20.0 | 12.8 |
| Replace all 1,000 rows | 38.3 | 22.0 | 12.3 |
| Update every tenth row | 1.2 | 1.3 | 1.1 |
| Select one row | 0.7 | 0.9 | 0.6 |
| Swap two rows | 9.3 | 0.6 | 0.7 |
| Remove one row | 5.2 | 0.8 | 0.8 |
| Append 1,000 to 1,000 rows | 34.0 | 17.6 | 13.2 |
| Clear 1,000 rows | 4.0 | 3.6 | 1.0 |

Reordering and removal now take about the same time in both implementations.
Creation, replacement and disposal still cost more here, and the small
selection and partial update timings rose slightly. The Svelte comparison
covers these operations only. The lab page measurements above compare two
versions of SwiftUI-For-Web.

## Historical signal engine results (2026-11-22, #53)

`Tests/Benchmark/updates.html` runs the js-framework-benchmark scenarios
against one mounted app, driven by `State` writes and run to completion
(`Scheduler.flushSync()` and a forced layout read). The app stays mounted across scenarios. Run with
`npm run bench` (headless Chrome, real time; no dependencies) or open the
page in a browser.

Rows: `ForEach(rows, { id: 'id' }, row => HStack(Text(id), Text(row.label),
Text(() => selected)))`, where each row's label is a `State`.

| Scenario (1,000 rows) | Median ms | Min | Max |
|---|---:|---:|---:|
| Create 1,000 rows | 36.80 | 28.10 | 43.50 |
| Replace all 1,000 rows | 38.80 | 35.70 | 49.40 |
| Update every 10th row | 1.20 | 1.10 | 1.50 |
| Select a row | 0.70 | 0.60 | 1.10 |
| Swap two rows | 10.40 | 8.60 | 13.70 |
| Remove one row | 5.00 | 4.70 | 6.70 |
| Append 1,000 rows to 1,000 | 34.20 | 30.60 | 38.10 |
| Clear 1,000 rows | 4.00 | 3.40 | 4.90 |

Measured on an Apple Silicon Mac, Chrome headless, one run of `npm run
bench`. React/Solid columns are not repeated here: the comparison harness
below needs Playwright and CDN scripts, and its update rows predate the
signal engine.

---

## Historical: reconciler-era comparison


> **Note (post signal-engine cutover, 2026-05-04).** The framework's VDOM
> reconciler has been replaced with a fine-grained signal engine. The
> harness in `benchmark.js` was built for the reconciler model — it
> bypasses the State setter (`data._value = …`) and triggers updates via
> `app.refresh()`. On the signal engine `app.refresh()` is a no-op, so
> seven of the twelve scenarios now measure "nothing happening" and report
> sub-millisecond times that are NOT comparable to the React/Solid columns.
>
> The five **complex view tree** scenarios at the bottom are still valid —
> they don't depend on `app.refresh()` semantics. Until the harness is
> rewritten to use signal-driven mutations (`Text(() => …)` + setter
> writes), only those rows below should be cited as honest comparisons.
>
> The historical "after C.3" numbers (kept as the second-to-last column)
> were the last apples-to-apples baseline before the cutover.

3-way micro-benchmark comparing rendering, re-rendering, and DOM throughput.
Methodology: median of N iterations (5–15 per scenario), headless Chromium,
identical DOM target structures, no React.memo on non-leaf nodes, Solid uses
a single-signal `createEffect` model (matches "framework re-runs body" semantics).

How to reproduce:
```
npx playwright test Tests/Benchmark/capture.spec.js   # 3-way; needs Playwright installed separately (it is not a dependency)
```
Open `Tests/Benchmark/index.html` in a browser to run interactively and export JSON.

## Headline numbers (medians, ms — lower is better)

| Benchmark | Baseline | After C.1 | After C.3 | Net Δ | vs React | vs Solid |
|---|---:|---:|---:|---:|---:|---:|
| Create 1,000 rows | 39.50 | 37.20 | 38.60 | **−2.3%** | 1.41× | 14.85× |
| Update every 10th row | 30.65 | 20.05 | 20.60 | **−32.8%** | 1.58× | 7.92× |
| Replace all 1,000 rows | 31.20 | 29.60 | 32.40 | +3.8% | 1.57× | 12.46× |
| Append 1,000 rows to 1,000 | 55.60 | 56.80 | 58.80 | +5.8% | 1.81× | 9.64× |
| Remove one row from 1,000 | 29.45 | 29.30 | 30.15 | +2.4% | 2.43× | 9.42× |
| Swap two rows in 1,000 | 29.75 | 19.15 | 20.60 | **−30.8%** | 1.26× | 7.36× |
| Clear 1,000 rows | 1.50 | 1.45 | 1.55 | +3.3% | 0.67× *(faster than React)* | 6.20× |
| Deep tree mount (500+ nodes) | 7.00 | 6.70 | 7.20 | +2.9% | 1.26× | 8.00× |
| Leaf update (1 node in 500) | 6.40 | 6.60 | 7.00 | +9.4% | 1.40× | 7.78× |
| Update 1 of 4 subtrees | 6.50 | 6.75 | 6.80 | +4.6% | 1.42× | 7.56× |
| Scattered updates (4 leaves) | 6.75 | 6.90 | 6.80 | +0.7% | 1.51× | 7.56× |
| Rapid-fire 100 re-renders | 760.30 | 775.90 | 807.80 | +6.2% | 1.26× | 8.71× |

Wins are bolded. Small regressions (1–10%) are within noise (single-machine
runs vary 5–10% scenario-to-scenario).

## What changed

### C.1 — Split `_selfHash` from subtree `_hash` (file: `src/Core/ViewDescriptor.js`, `src/Core/Reconciler.js`)

**Problem.** The descriptor hash recursively mixed in child hashes, so any
deep leaf change flagged every ancestor as `selfChanged`. The diff produced
one root-level UPDATE patch which collapsed back to a full re-render —
defeating partial reconciliation.

**Fix.** Two separate hashes per descriptor:
- `_selfHash`: type + key + props + modifiers. Excludes children.
- `_hash`: full subtree (selfHash mixed with child hashes). Used for the
  whole-subtree skip optimization.

`_viewChanged` now compares `selfHash`. If it matches, the diff recurses
into children to find the actual change instead of UPDATE-ing the whole
subtree.

**Also added.** Referential short-circuit in `_diff`:
`oldNode.view === newNode.view` skips the entire subtree without computing
any patches. Helps explicitly memoized branches and any closure that
returns a stable descriptor reference.

**Result.** −32.8% on "Update every 10th row" (now 1.58× behind React,
was 2.39×); −30.8% on "Swap two rows" (now 1.26× behind React, was 1.91×).

### C.3 — Controlled-view fallback (file: `src/Core/Reconciler.js`)

**Problem.** Pixel-perfect TodoApp baseline (Phase A) caught a regression
introduced by C.1: TextField holds a `Binding` whose `.value` mutates
without changing the Binding reference. With self-hash diffing, leaf
TextField nodes were no longer marked changed, so the DOM input stayed
out of sync with state when other parts of the tree updated.

**Fix.** A `CONTROLLED_LEGACY_VIEWS` set forces UPDATE for views that hold
mutable bindings: TextFieldView, SecureFieldView, ToggleView, SliderView,
StepperView, PickerView, DatePickerView, ColorPickerView. Other legacy
views (Text, VStack, HStack, etc.) keep their existing skip-on-property-
match optimization.

### Adaptive patch threshold (file: `src/Core/Reconciler.js`)

The hardcoded `patches.length > 30` full-rerender fallback is now
`max(50, oldTreeSize * 0.3)`. VNode tracks `subtreeSize` so the limit
scales with tree size. Effect on benchmarks is small (the C.1 self-hash
fix already removed most reasons we'd hit the threshold), but it
prevents pathological cases on large trees.

## What we learned about the gap

After C.1+C.3:
- Versus React 19: SwiftUI-For-Web is 1.26×–2.43× behind on most scenarios
  (closer than baseline), beats it on "Clear 1,000 rows".
- Versus Solid.js: still 6×–15× behind. Solid's strawman in this bench is
  imperative DOM rebuild on every signal change, but its measured cost is
  dominated by Chromium's DOM API itself rather than reconciliation.

**The remaining gap to React** is concentrated in scenarios that produce
many keyed children diffs (Append, Remove). Likely targets for future
work: VNode allocation (we build a fresh tree every render — pooling
would help), and modifier-application cost (each modifier currently does
its own DOM property write; batching all modifier writes per element into
one `cssText` assignment would reduce reflow).

**The remaining gap to Solid** is fundamental. Solid's signal-graph maps
state cells directly to DOM nodes; it does not run a virtual-DOM diff at
all. To meaningfully close this gap we'd need to add fine-grained
dependency tracking on top of the current descriptor model (a planned
C.5 follow-up — only worth doing if a real workload demands it).

## Verification

| Check | Result |
|---|---|
| Pixel-perfect screenshot baselines (7 examples) | ✅ 7/7 pass, 0-pixel diff |
| E2E suite (Playwright) | ✅ 91/91 pass |
| Unit tests | (browser-based; load `Tests/TestRunner.html`) |

Phase A's pixel-perfect baselines caught the TodoApp regression
introduced by C.1 immediately, before any other testing. That single
catch justified the harness and informed C.3.

## Files changed

- `src/Core/ViewDescriptor.js` — split self vs subtree hash, added `_selfHash` field.
- `src/Core/Reconciler.js` — VNode `selfHash` + `subtreeSize`, `CONTROLLED_LEGACY_VIEWS` set, referential short-circuit, adaptive patch threshold, self-hash diff path.
- `Tests/Benchmark/benchmark.js` — exported helpers, added Solid path, 3-way report.
- `Tests/Benchmark/solidBenchmarks.js` *(new)* — Solid scenarios mirroring SwiftUI/React.
- `Tests/Benchmark/capture.spec.js` *(new)* — Playwright @capture script that writes `results-*.json`.
- `Tests/visual/*.spec.js` *(new, 7 specs)* — pixel-perfect screenshot baselines.
- `Tests/visual/fixtures/deterministic.js` *(new)* — seeded RNG, frozen Date, font/scrollbar normalization, external image blocking.
- `Tests/visual/__screenshots__/*` *(new, 11 PNGs)* — committed baselines.
- `playwright.config.js` — `testDir: './Tests'` casing fix + `testMatch` for e2e/visual/Benchmark dirs.
- `package.json` — `test:visual`, `test:visual:update`, `bench:capture` scripts.
