# Roadmap

This page records the current state, the goals, and the
planned order of work. The live checklist is the tracking issue
[#43](https://github.com/ShawnBaek/SwiftUI-For-Web/issues/43). Update this file
whenever a phase completes or a goal changes.

## Goals

1. **Write websites in plain HTML, CSS, and JavaScript, with no setup.** No
   install, build, or compile step while developing, using SwiftUI's
   vocabulary.
2. **Ship small, fast production sites when you choose to.** The optional,
   dependency-free release build minifies and tree-shakes, with optional
   bundling and content hashing.
3. **Be trustworthy enough for production.** Correct reactivity and cleanup,
   tests that run in CI, and accurate types and docs.
4. **Keep SwiftUI fidelity high**, with every unavoidable difference
   documented ([ARCHITECTURE.md § 5](ARCHITECTURE.md#5-documented-exceptions-to-swiftui)).

### Non-goals

- Runtime dependencies, or requiring a bundler, transpiler, or test framework
  for development.
- Inventing components SwiftUI doesn't have.
- Matching React or Solid APIs.

## Current state

### Strengths

- **No setup.** Native ES modules, no runtime or dev dependencies, and
  tests that run without installing packages.
- **Familiar authoring.** SwiftUI-style modifier chains, and a Swift Charts
  API that reads almost like the original.
- **Fine-grained reactive core.** Owners and effects in the style of Solid
  (`Signal.js`), frozen descriptors, keyed `For` rows, and root-level event
  delegation with a synchronous batched flush.
- **Native semantics where they exist.** `<button>`, `<input type=range>`,
  `<select>`, `<h1>`–`<h6>` through `accessibilityHeading`, and
  `<dialog>`-based `.sheet` with focus management.
- **A working optional release build** (`scripts/build.js`), with its own
  build tests for reachability and tree shaking.
- **Proven in production** on AppleSampleCode.com (mobile Lighthouse 100,
  LCP 1.20 s, CLS 0).

### Progress since the October 2026 review

- Owner-scoped updates, scheduler isolation and pooled-element cleanup are
  covered by regression tests (#44–46, #57).
- Package checks enforce the public declarations (#47). Built-in views share
  the descriptor renderer and ordered modifiers (#48, #50).
- [ADR 0001](adr/0001-reactivity.md) explains state ownership and reactivity.
  Scoped environment objects and keyboard behavior have regression tests
  (#49, #51, #52).
- CI checks the release size. [Benchmarks](../Tests/Benchmark/RESULTS.md)
  measure in-place updates and cold loads. Pages publishes the site, examples,
  documentation and source modules (#53).

## Plan

Work happens in phases. A phase can start once the issues it depends on are
merged.

### Phase 0: Core correctness

Small, high-leverage fixes, each with a failing test written first.

- [x] #44 Bind reactive thunks and modifiers during render, under the current owner.
- [x] #45 Isolate effects in the scheduler.
- [x] #46 Release delegated handlers and lifecycle callbacks when pooled elements are reused.
- [x] #47 Verify package entry points and declarations.
- [x] #53 Run headless browser and Node tests, enforce a size budget and limit Pages output.

**Exit criteria:** every test runs in CI, there are no known correctness bugs
in the reactive core, and every package entry loads.

### Phase 1: Architecture

- #52 Document the accepted reactivity model and migration path.
- [x] #48 Move to one view model (descriptors) and delete the dead modules.
- #49 Scope the environment to the owner tree, and keep imports free of browser access.
- [x] #50 Make modifier order follow SwiftUI semantics.
- #51 Make the controls accessible.
- [x] #57 Scan only the changed subtrees for lifecycle callbacks.

**Exit criteria:** invariants I1–I9 in
[ARCHITECTURE.md](ARCHITECTURE.md#3-invariants) hold, and each has a test.

### Phase 2: Features (from AppleSampleCode.com)

- [x] #37 `.task` and `.task(id:)`. The AppleSampleCode explorer has not been moved to it yet.
- #38 `.fullScreenCover`, `.alert`, `.confirmationDialog`, and remaining `.sheet` behavior
- #39 Progressive activation of server-rendered hosts
- #41 The builder bundles, hashes, emits a manifest and supports incremental output. Bundling prunes unused pure exports and optionally shortens literal constant names. AppleSampleCode still needs to adopt the manifest.
- #42 Diagnostics: component context in errors, and HTML snapshots
- [x] #40 Static rendering and document metadata.
- [x] #86 `ImageResource`: reserved space, a file for each screen, and lazy images in static pages.
- [x] #85 The builder prerenders the page into `index.html`.
- [x] #84 The builder copies `public/` and local share images.

## Validation

Run `npm run validate` for source and release tests, declaration checks and the
120 KB gzip budget. Run `npm run test:serve` for the Swift server. See
[Testing](TESTING.md) for optional browser checks.

## Updating this roadmap

- When an issue closes, update its row in "Current state" and the phase list.
- New work must name the invariant or goal it serves. Work that serves neither
  needs a discussion before it starts.
