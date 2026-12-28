# Architecture

This document describes how SwiftUI-For-Web works today, the invariants the
code must uphold, and where the current implementation still falls short of
them. [ROADMAP.md](ROADMAP.md) tracks the work that closes each gap.

## 1. Product principles

1. **Zero setup while developing.** An app is plain HTML, CSS, and native ES
   modules served by any static server. Nobody needs `npm install`, a bundler,
   a transpiler, or a compile step to write, run, or debug an app.
2. **Optional, optimized deployment.** `node scripts/build.js` produces a
   smaller release build that is tree-shaken and minified. Over time it will
   also bundle and content-hash the output. It uses only Node built-ins. The
   unbuilt source must always remain a valid, deployable app.
3. **SwiftUI is the reference design.** Public names, parameter labels,
   ownership, and update timing follow Apple's SwiftUI. Where JavaScript or the
   web platform forces a difference, it is recorded as a documented exception
   (section 5), never silently.
4. **Correctness before features.** A new API is added only on a core whose
   ownership, cleanup, and error handling are tested.

## 2. Layers

```text
App code         VStack(…).padding(), State, Binding, ObservableObject
   │  factory functions return frozen view descriptors
Descriptors      { type, props, children, modifiers, key }   src/Core/ViewDescriptor.js
   │  render(descriptor) → registerRenderer(type, fn)
Renderer         per-type DOM builders + applyModifiers       src/Core/Renderer.js
   │  effects created under the current owner
Reactive core    signals, owners, effects, scheduler          src/Data/Signal.js, src/Core/Scheduler.js
   │
Platform         EventDelegate, ElementPool, LifecycleObserver, Environment
Features         Animation, Gesture, Shader, Charts (separate entry: ./charts)
Build (opt.)     scripts/build.js: reachable graph, minify, report
```

**Update model.** A view body runs once, at mount. Reading a signal inside a
thunk (`Text(() => …)`) or a reactive modifier creates an effect. A state write
re-runs only the effects that read it. There is no virtual DOM and no diffing.
`For` keeps keyed rows, and `Show` swaps branches. Each row or branch has its
own owner.

**Modifier allocation.** Unmodified `Text`, `HStack`, `VStack` and `ZStack`
descriptors share a frozen prototype. The first modifier access binds the
methods to that descriptor through the usual `chainable` table. Keep the view
itself when chaining. Spreading it or enumerating its own keys copies the
descriptor data and omits the inherited methods.

**Keyed lists.** The `For` renderer records each retained row's previous
position. In-order edits only insert new nodes and remove departing ones.
On a reorder, a longest increasing subsequence identifies rows that can
remain attached. When `moveBefore` is unavailable, the subsequence must include
the retained row containing focus so moving siblings preserves the selection.
A different object with the same key still replaces its row
so reactive closures capture the new item.

## 3. Invariants

Each invariant applies to all code. Where the current code doesn't yet uphold
one, the gap is linked to the issue that fixes it.

| # | Invariant | Status |
|---|---|---|
| I1 | Views are immutable descriptors. Modifiers return new descriptors, and there is one view model with one shared modifier table. | Holds for built-in views. `src/Core/Chainable.js` is the one modifier table; each descriptor view adds only its own methods through `extras`. Every built-in view (controls, containers, navigation, shapes, `Image`, `List`, `Menu`, scenes, gradients, `Chart` and the chart marks) is a native descriptor with its own renderer, and the `*View` classes are gone (#48). `src/Core/View.js` remains only as a deprecated adapter for user-defined class views; its modifiers are the same descriptor modifiers, applied by the same renderer code. |
| I2 | Reactive bindings are created when their element is rendered, under the current owner. Nothing is bound later by walking the DOM. | Holds. `Renderer.render` binds Text thunks and reactive modifiers as each element is built (#44). Containers that re-render later outside an owner (TabView, GeometryReader, NavigationStack, ViewThatFits, NavigationSplitView) render through `createOwnedSlot` (`src/Core/OwnedSlot.js`). ViewThatFits and NavigationSplitView do too (#48). Anything else rendered without an owner stays static and logs a one-time warning instead of leaking effects. Tests: "Reactive bindings inside Show and For" in `run-tests.js`. |
| I3 | Every effect, listener, lifecycle callback, and pooled element belongs to an owner and is released when that owner is disposed. | Partial. Only elements created by `acquireElement` are pooled; elements that legacy `View` subclasses and the form-control renderers (Toggle, Slider, Stepper, TextField, SecureField, Picker, DatePicker, ColorPicker; they work detached and need focus, change and keydown listeners) create with `document.createElement` may carry listeners added with `addEventListener`, so they are released but never reused. Releasing an element (`releaseElement`) clears its delegated handlers, lifecycle callbacks and release hooks (`onRelease`; gesture modifiers register their direct listeners there and with the current owner, so either removes them): a pending `onAppear` is dropped, and a registered `onDisappear` runs once on the next flush. An `onAppear` whose owner is disposed before the element appears is dropped too (#46). A `.task` is cancelled when its owner is disposed or its element leaves the document (#37). TabView, GeometryReader, and NavigationStack dispose the old content's effects through their slot and then release its elements (`releaseChildren`); NavigationStack's animation cleanup does nothing once the stack is disposed. ViewThatFits and NavigationSplitView do the same, and Menu and NavigationSplitView remove their document and window listeners with their owner (#48). Tests: "Element pool release cleanup" in `run-tests.js`. |
| I4 | The scheduler isolates each effect. An error is reported with context, and other work still runs. | Holds. Every scheduled callback (all lanes, post-flush callbacks, DOM writes) runs in isolation: an error is logged with `console.error`, naming the lane or queue it came from, and the rest of the queue still runs. Transition and Idle work that exceeds its time budget is re-queued ahead of newer work (so it cannot starve) and keeps its priority, not dropped (#45). Tests: "Scheduler error isolation and lanes" in `run-tests.js`. |
| I5 | Environment values flow down the owner tree, and there is no global mutable app state. | Mostly holds. `.environment()` and `.environmentObject()` scope a view and its descendants through owner context (`runWithContext` / `readContext` in `src/Data/Signal.js`), and the nearest value wins (#49). Roots created by `Show`, `For` and owned slots keep the creating owner as `contextParent`, used only for lookups, so scoped values reach their content. A context owner with no reactive owner above it is marked unowned, so such a render stays static and warns as before. A plain scoped value is fixed per render; a `State` value updates its readers. Reads happen at render time, so a value read in a view function body before the modifier attaches sees the outer context. Use `Environment.setObject` explicitly for an app-wide fallback. Both descriptor and legacy `.environmentObject` modifiers leave that fallback untouched. |
| I6 | Importing the library never touches `window` or `document`. Platform access is lazy. | Holds. The environment store creates its system defaults on first use and falls back to fixed defaults without a browser (#49). `scripts/check-package.js` imports every entry in plain Node with no browser globals. `./server` installs its DOM shim as globals only for the duration of a `renderToString` call and restores them afterwards (#40). |
| I7 | Modifier order has SwiftUI meaning. When order changes the result, a modifier wraps a new layer. | Mostly holds for descriptor views. Modifiers apply in declaration order; padding, background, frame, border, clip (cornerRadius, clipShape), opacity and shadow start a new wrapper layer when an earlier modifier on the element would change their meaning, and the single-element path stays otherwise (#50). Several tap handlers compose. ZStack overlays the rows of ForEach/Show wrappers. User-defined legacy View subclasses go through the same ordered layers (#48). |
| I8 | The public API is an explicit export list that matches `index.d.ts`. Internals aren't importable. | The package check verifies entry points, runtime exports and declarations. The untyped baseline is empty. Performance utilities have a separate `./performance` entry. Internal imports use the unstable `./internal/*` path (#47). |
| I9 | Controls use native elements, or the WAI-ARIA pattern with keyboard support. | Holds for the controls #51 lists. Button, Slider, select, NavigationLink (`<button>`, or `<a href>` with a URL) and the switch-style Toggle (a `<button role="switch">`) are native; both TabView styles follow the WAI-ARIA tabs pattern, the segmented Picker the radio-group pattern, a selectable List the listbox pattern, and Menu and DisclosureGroup the menu-button and disclosure patterns (#51). |
| I10 | Every invariant has a test that fails when it's broken. | Missing. See [TESTING.md](TESTING.md) (#53). |

## 4. Source map

| Area | Files | Notes |
|---|---|---|
| Descriptors | `src/Core/ViewDescriptor.js`, `src/Core/Chainable.js`, and every view module under `src/View`, `src/Layout`, `src/Shape`, `src/Charts`, `src/App/WindowGroup.js`, `src/Graphic/Gradient.js`, `src/Core/ViewBuilder.js` | The one view model. Each view module registers its own renderer. |
| Legacy adapter | `src/Core/View.js` | Deprecated base for user-defined class views (#48): mutating methods generated from the descriptor modifier table, rendered by `applyViewModifiers` in the renderer. Development builds warn once per page. |
| Rendering | `src/Core/Renderer.js`, `src/Core/SignalRenderer.js`, `src/Core/OwnedSlot.js` | `SignalRenderer.mount` is the entry point. `Renderer.render` creates reactive bindings during render. |
| Reactivity | `src/Data/Signal.js`, `State.js`, `Binding.js`, `ObservableObject.js`, `StateObject.js`, `src/Core/Scheduler.js` | `State` and `ObservableObject` still keep a legacy `subscribe` channel next to the signals. |
| Platform | `src/Core/EventDelegate.js`, `ElementPool.js`, `LifecycleObserver.js`, `src/Data/Environment.js` | Root-level event delegation; one shared MutationObserver that processes only the subtrees a mutation batch added or removed (#57). |
| Dead code | None known. | Descriptor hashing, `descriptorsEqual` and `memo` were removed from `ViewDescriptor.js`, along with `Core/LegacyControl.js`, `Core/ViewFactory.js` and `Core/index.js` (#48). |
| Entries | `src/index.js` (full), `src/core.js` (`./core`), `src/Charts/index.js` (`./charts`) | Each entry re-exports one list (`src/exports.js`, `src/core-exports.js`) and builds its default from it with `namespaceObject`; the core list is the full list without Charts, and `scripts/check-package.js` fails when they drift. `./styles/*` serves the CSS, and `./internal/*` reaches any module with no stability promise. |

## 5. Documented exceptions to SwiftUI

These differences are deliberate or unavoidable today. The reactivity model is
recorded in [ADR 0001](adr/0001-reactivity.md).

| SwiftUI | SwiftUI-For-Web | Reason |
|---|---|---|
| `@State var count = 0` | `const count = new State(0)`; `count.value`, `count.binding` | JavaScript has no property wrappers. |
| `body` re-evaluated on change | `body` runs once. Reactive reads pass a `State` or `Binding` directly (`Text(count)`, `.opacity(isVisible)`) or a thunk for derived values (`Text(() => …)`) | Fine-grained updates with no virtual DOM. A plain `Text(count.value)` doesn't update. See [ADR 0001](adr/0001-reactivity.md). |
| `if`, `switch` in a result builder | `Show(when, then, else)` | JavaScript has no result builders. |
| `ForEach(data, id:)` | `ForEach(data, { id }, content)` follows a `State`, `Binding`, or function. A plain array is a snapshot. | JavaScript arrays do not notify subscribers. |
| `Image(.hero)`, an asset catalog image | `Image(ImageResource({ width, height, scales }))` with the size in points and the files by scale | The web has no asset catalog. See [ADR 0002](adr/0002-responsive-images.md). |
| Lazy stacks create items as needed | The same in the browser. Static rendering builds every row and marks images past the first screen `loading="lazy"` | A static page can't build rows later without JavaScript. |
| Argument labels | An options object, e.g. `VStack({ spacing: 8 }, …)` | JavaScript has no argument labels. |
| `.task(priority:) { … }`, cancellation through `Task.isCancelled` | `.task(action)` and `.task({ id }, action)`; the action receives an `AbortSignal` (`signal.aborted`, `signal.throwIfAborted()`); no `priority` | JavaScript has no task-local cancellation state and no task priorities. The signal is the platform's cancellation token, and `fetch` accepts it (#37). |

Any other divergence is a bug, unless it's added here through review.

## 6. Development and release builds

| | Development | Release (optional) |
|---|---|---|
| Tooling | None. A static file server is enough. | `node scripts/build.js --entry index.html` (Node built-ins only) |
| Modules | Native ES modules straight from `src/` | Only modules the entry statically reaches; public imports rewritten to their defining modules |
| Minification | None | Per-file JS and CSS minification |
| Report | — | `build-report.json` lists retained and removed files and their sizes |
| Bundling | — | `--bundle`: one scope-hoisted module plus on-demand chunks for `import()`; `--hash`: content-hashed names and `manifest.json` (#41) |
| Published files | Served from the project as they are | `public/` next to the entry is copied to the output root, and local `og:image` / `twitter:image` files are copied; neither is minified or hashed (#84) |
| Prerendering | — | `--prerender` runs the page's module scripts once in a child process against the server DOM shim, and writes what `App(…).mount('#id')` renders into `index.html`; `mount` then adopts it (#85) |
| Rebuilds | — | `--incremental` compares final files and preserves unchanged application outputs (#41). |

The release build must never become a requirement: everything it produces must
behave exactly like the unbuilt source. Build tests (`scripts/build-tests.js`)
enforce this.
