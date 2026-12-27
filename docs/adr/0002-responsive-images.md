# ADR 0002: Responsive images

- **Status:** Accepted (2026-12-27, maintainer approval)
- **Issue:** #86
- **Scope:** `Image`, a new `ImageResource`, lazy stacks in static rendering

## Context

`Image(source)` emits one `src`. The browser can't reserve space before the
file loads, every screen density gets the same file, and static pages request
every image at once.

SwiftUI has no `srcset` or lazy loading option. Its closest concepts are:

- **`Image(_: ImageResource)`** (iOS 17). An asset catalog image has a size in points and files for 1x, 2x and 3x.
- **`LazyVStack`**, which creates items "only as needed". Laziness belongs to the container, not to the image.

## Decision

### 1. `ImageResource` holds the size and the files

```js
export const hero = ImageResource({
  width: 390, height: 844,               // points: the pixel size of the 1x file
  scales: {
    1: new URL('./hero.png', import.meta.url),
    2: new URL('./hero@2x.png', import.meta.url),
    3: new URL('./hero@3x.png', import.meta.url),
  },
});

Image(hero)                                             // 390 × 844 points
Image(hero).resizable().scaledToFit().frame({ width: 300 })
```

- `width`, `height` and at least one scale are required. A missing one throws.
- `Image('photo.png')` keeps its current markup outside lazy stacks (see 3).
- All existing `Image` modifiers work unchanged.

### 2. What it emits

```html
<img width="390" height="844" src="hero.png" sizes="300px"
     srcset="hero.png 390w, hero@2x.png 780w, hero@3x.png 1170w">
```

- `width` and `height` reserve the space. An image that isn't resizable also gets `height: auto`, so a frame with only a width keeps its proportions.
- Each `w` value is `width × scale`, so the author never writes `srcset` or `sizes`.
- `sizes` is the width of a numeric `.frame({ width })`, otherwise the width in points. The second case picks the same file as asset catalog scales do.
- With a frame height too, the image's proportions decide: a filling image can be drawn wider than its frame, a fitting one narrower.
- A lazy image gets `sizes="auto, <that width>px"`, so the browser uses the real layout width. Browsers without `auto` use the width after it. A filling image gets no `auto`: Chromium then chose by the width of the box and picked a file that was too small.

### 3. Lazy loading is automatic, with no public option

- In the browser, a `LazyVStack` or `LazyHStack` already builds only the rows near the viewport, so their images need nothing more. The rows of a `State`-driven `ForEach` are all built at once, and their images stay eager.
- Static rendering builds every row. There, images in a lazy stack's rows get `loading="lazy"`, for string sources too.
- Rows whose estimated position is on the first screen (1024 × 768) stay eager, so the largest visible image isn't delayed. The estimate is the stack's `itemHeight` or `itemWidth` plus its spacing.
- Images outside lazy stacks are always eager.

## Measurements

Chromium, a 300 × 200 point image with 1x, 2x and 3x files. "Shift" means the text below the image moved when it loaded.

| Markup | Shown at | Shift | File at 1x / 2x density |
|---|---|---|---|
| `src` only (today) | natural size | yes | 1x / 1x |
| `src` only, resizable (today) | 150 | yes | 1x / 1x |
| `w`, `sizes="300px"`, size attributes | natural size | no | 1x / 2x |
| the same, resizable | 150 | no | 1x / 2x |
| `w`, `sizes="150px"`, resizable | 150 | no | 1x / 1x |
| `w`, lazy, `sizes="auto, 300px"`, resizable | 150 | no | 1x / 1x |
| `w`, **no `sizes`**, resizable | 150 | no | **3x / 3x** |

Without `sizes` the browser assumes the image is as wide as the page, so
`srcset` alone would download more than today.

A `LazyVStack` of 30 images, 1000 × 800 viewport:

| Page | Images requested at first |
|---|---|
| Drawn in the browser | 7 |
| Built with `--prerender` (today) | **30** |
| Prerendered, `loading="lazy"` on every image | 10 |

After the implementation, a prerendered page with the same 30-row list below three
other images requested 9 of the 30, with no layout shift.

## Alternatives

| Option | Why not |
|---|---|
| `Image(src, { srcset, sizes, loading })` | Web-only API, and the author has to get `sizes` right |
| `.lazy()` or `.loading('lazy')` | SwiftUI has no such modifier, and it is easy to put on the main image by mistake |
| `loading="lazy"` on every image | Delays the main image |
| `1x, 2x, 3x` descriptors | Ignores the displayed width, so an image in a small frame downloads too much |
| `AsyncImage(url:scale:)` | One file per URL, and its placeholder fills the space rather than reserving the image's own size. A separate feature |
| Builder resizes images | Needs an image library, and the project has no dependencies |

## Consequences

- **Builder:** no change. It already copies and hashes files named by a literal `new URL('./file', import.meta.url)`, also inside an object. A plain path such as `'hero.png'`, or a helper that takes the file name, isn't followed. The guide must say so.
- **Browser support for `sizes="auto"`:** Chrome 126, Firefox 150, Safari 27.
- **ARCHITECTURE § 5** records two exceptions: `ImageResource` takes its size and files directly, because the web has no asset catalog, and automatic lazy loading in static pages.
- **Not covered:** art direction (`<picture>`), AVIF/WebP fallbacks, `fetchpriority`, dark-mode variants, and reuse of prerendered lazy rows, which the browser currently builds again.

## Tests

- Emitted attributes, in the browser and in `renderToString`.
- `Image('…')` markup is unchanged outside lazy stacks.
- No layout shift while a slow image loads: natural size, resizable, and a frame with only a width.
- The file chosen at density 1 and 2.
- A prerendered lazy stack requests fewer images than it has rows, and its first row isn't lazy.
- Every scale is copied and rewritten with `--hash`, `--bundle` and `--prerender`.
