# Testing

## Principles

1. **Zero dependencies.** Every test runs either by opening an HTML page in a
   browser or with plain `node`. No `npm install`, jsdom, or test framework.
   Playwright specs in `Tests/e2e` are optional extra validation and must never
   be required for development, release builds, or CI.
2. **Test behavior on the live path.** Mount views the way an app does
   (`App(…).mount`, or `render` of a descriptor), change state, and assert the
   DOM, ARIA, or events a user would observe. Don't assert private fields.
3. **One invariant, at least one test.** Each invariant in
   [ARCHITECTURE.md § 3](ARCHITECTURE.md#3-invariants) needs a test that fails
   when it's broken.
4. **For a bug, write the failing test first.** Commit the test that
   reproduces it, then the fix.
5. **No tautologies.** A test must be able to fail when the feature is broken.
   "Returns `this` for chaining" or "constant equals itself" doesn't count.
6. **Isolated and deterministic.** Clean up in `finally`, flush the scheduler
   explicitly (`flushSync`), and don't depend on test order or real time.
7. **Assert what the browser normalizes, not literal strings.** Browsers
   rewrite some values. For example, Chrome reads `url(#id)` back as
   `url("#id")`, and `border: none` back as `borderStyle: none`.

## How to run

| Suite | Command | Needs |
|---|---|---|
| Local server | `swift serve.swift 8000` or `npm run serve` serves the examples. Run `npm run test:serve` for HTTP and concurrency checks. | Swift 6, Node for checks |
| Import order | `node scripts/check-import-order.js` (part of `npm test`). Imports every module under `src/` first, in a fresh module map, then every entry, so a circular import that reads a binding too early fails. | Node |
| Cold first load, optional and slow | `node scripts/cold-load.js [--runs 20] [page …]` (also `npm run test:cold-load`). Serves the repo with `serve.swift` and loads example pages in headless Chrome with a fresh profile each time, counting loads that render nothing. | Swift 6, Node ≥ 20 and an installed Chrome, Chromium or Edge |
| Browser unit tests, headless | `node scripts/run-browser-tests.js` (also `npm run test:browser`). It serves the repo and the dynamic hydration fixtures required by `Tests/TestRunner.html`. `--if-available` skips when no browser is installed; `BROWSER_BIN` selects one. | Node ≥ 20 and an installed Chrome, Chromium, Edge, or Brave |
| Node unit tests | `node run-tests.js` | Node ≥ 20 |
| DOM-free `Tests/**` suites | `node scripts/run-node-suites.js` | Node ≥ 20 |
| Package checks | `node scripts/check-package.js`: every `exports` entry loads, `./core` matches `.`, and `index.d.ts` matches the runtime | Node ≥ 20.6 |
| Release-build tests | `node scripts/build-tests.js` | Node ≥ 20 |
| All Node checks | `npm test` | Node ≥ 20.6 |
| Release tests | `npm run build && npm run test:release` runs the Node and browser suites against `dist/src/`. | Node ≥ 20.6 and a Chromium-family browser |
| Source and release suites, build, size budget | `npm run validate` | Node ≥ 20.6 and a Chromium-family browser |
| Optional e2e/visual | `Tests/e2e`, `Tests/visual` with Playwright | Optional only |

CI runs `npm run validate` and `npm run test:serve`. Cold loads and Playwright are optional.

**Async tests.** In `Tests/**`, a test may return a promise:
`it('…', async () => { … })`. The harness runs tests one at a time, a rejected
promise fails the test, and `afterEach` runs whether the test passes or fails.
The runner waits with `whenSettled()` before it reports. In `run-tests.js`,
use `await itAsync(…)` directly inside `runTests`.

## Current assessment

The browser runner uses a real document, including keyboard and modal tests in
`Tests/App/InteractionTests.js`. Node runs the mock DOM tests, DOM-free suites,
SSR snapshots, import-order checks, package checks and build tests.

The quality assessment below is from the October 2026 review of the 490 tests
that existed then, and still applies to them.

| Category | Share | Meaning |
|---|---|---|
| A. Behavior on the live path | 37.6% (184) | Keep. Most render a single descriptor into a detached element. |
| B. Behavior only through legacy `_render()` | 18.8% (92) | For Toggle and TextField this is the live path for now. Keep the strong ones (two-way binding, disabled, initial values). |
| C. Asserts internals (`.type`, frozen, private fields) | 25.3% (124) | Collapse into one immutability test per view family. |
| D. Trivial or tautological (`returns this`, constants) | 16.3% (80) | Delete. |
| E. Stale, or passes for the wrong reason | 2.0% (10) | Rewrite. |

About **43% (≈210)** are meaningful. None of the tests that run mount an app,
write state, and check the DOM. The suite would catch **none** of the 8 known
core bugs (#44–#51).

### The 7 failures of October 2026 (fixed)

All seven were stale tests and are rewritten as the table says. The product
bug the table mentions, a reapplied shader effect being duplicated, is fixed
too (test: "does not repeat a shader that is applied twice" in
`Tests/Graphic/ShaderTests.js`).

| Test | Cause | Fix |
|---|---|---|
| ViewTests `onTapGesture` click; ButtonTests "call action when clicked" | `delegateEvent` only attaches a root listener when one is passed, and the tests never call `initDelegation`. | Mount into a root that has delegation. |
| ShaderTests `style.filter` url, chained effects | Chrome serializes `url(#id)` as `url("#id")`. It also exposes a real de-duplication bug: `Renderer.js:461-463` never matches, so reapplying an effect duplicates it. | Assert `filter.includes(id)`. File the de-duplication bug. |
| AppTests `refresh()` | `refresh()` is intentionally a no-op on the signals engine. | Replace with a reactive test: `Text(() => s.value)`, write, `flushSync`. |
| AppTests `.element` | Knock-on from the failing test above: cleanup runs inline and is skipped. `afterEach` doesn't run when a test fails (`TestUtils.js:92-100`). | Run hooks in `finally`. |
| TextFieldTests plain style | Chrome reads `border: none` back as `border: ''`. | Assert `borderStyle`. |

## Required tests (by invariant)

Write these first, as browser-runner tests. Each one should fail on today's
code where a bug is noted.

1. **Counter:** mount, click `+` through delegation, `flushSync`, and the text reads "1".
2. ~~**I2 / #44:** `Show(cond, Text(() => s.value), …)`. Toggling and updating `s` updates the visible branch, and the hidden branch stops writing.~~ Done in `run-tests.js` ("Reactive bindings inside Show and For"), including `For` rows and reactive modifiers.
3. **Keyed `For`:** insert, reorder, and remove keep each row's DOM node, and row thunks still update.
4. ~~**I4 / #45:** an effect that throws doesn't block other effects in the same or later flushes.~~ Done in `run-tests.js` ("Scheduler error isolation and lanes"), covering every lane (Sync inside and outside `batch`, Discrete via the microtask flush, Default, Transition, Idle), post-flush callbacks, DOM writes, re-queue order, and priority. `run-tests.js` now has `itAsync` for tests that must await a microtask or timer.
5. ~~**I3 / #46:** after unmounting, a reused pooled element doesn't fire the old action or `onAppear`. After unmounting, a state write doesn't touch detached nodes.~~ Done in `run-tests.js` ("Element pool release cleanup"), including `onDisappear` on release, `onAppear` of content disposed before it appeared, lifecycle maps back at baseline after 1,000 rows, replaced TabView, NavigationStack, and GeometryReader content, legacy elements with their own listeners, and NavigationStack's animation timer after unmount. The detached-node write is covered by the #44 tests.
6. **I7 / #50:** `Button(a).onTapGesture(f)` fires both handlers. `frame({ maxWidth: 'infinity' })` produces valid CSS. See the modifier-order tests in `run-tests.js`.
7. **I9 / #51:** Toggle has `role="switch"`, and `aria-checked` follows both clicks and external state writes.
8. ~~**I8 / #47:** every package entry loads, and the `.d.ts` exports match the runtime exports.~~ Done in `scripts/check-package.js`, with an empty untyped baseline.
9. **I5 / I6 / #49:** sibling subtrees with different `.environment` values each read their own. Importing the library in plain `node` doesn't throw.

## Cleanup plan

- ~~**Harness:** import `SignalTests.js` in the runner, run `afterEach` in `finally`, and add async support to `it`. Add a `node` entry for DOM-free suites (Signal, Scheduler, Color, Binding).~~ Done (#53).
- **Keep:**
  - SignalTests
  - Text and Stack `render()` tests
  - Color conversions and Font `css()` output
  - Binding transforms
  - Toggle/TextField two-way binding
  - ObservableObject snapshot/restore
- **Rewrite:**
  - ~~the 7 failures, as described above~~ (done)
  - State/ObservableObject tests that use the legacy `subscribe()`: assert through effect tracking instead
  - the "View class" App test: it has no assertion and hides a real bug
  - "applies modifiers in order": it checks unrelated properties, so it can't fail
- **Delete or collapse:**
  - the ~80 trivial tests
  - most of the ~124 internal-structure tests, replaced by one immutability test per view family and one table-driven modifier test
