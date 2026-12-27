/**
 * Image loading hints shared by Image, frame and the lazy stacks (#86).
 */

// True while a lazy stack renders a row that starts past the first screen
// and can't wait for the row to come near (static rendering).
let lazy = false;

/** Render `fn`'s images with loading="lazy" when `value` is true. @internal */
export function withLazyImages(value, fn) {
  const previous = lazy;
  // A row inside a lazy row is lazy too.
  lazy = previous || value;
  try {
    return fn();
  } finally {
    lazy = previous;
  }
}

/** @internal */
export function lazyImages() {
  return lazy;
}

/**
 * The `sizes` for an image drawn `width` points wide. A lazy image's file is
 * chosen after layout, so `auto` uses its real width; browsers without `auto`
 * use the width after it. `auto` is the width of the element, too small for a
 * filling image that is drawn wider than its box and cropped.
 * @internal
 */
export function imageSizes(width, isLazy, fills) {
  return `${isLazy && !fills ? 'auto, ' : ''}${Math.ceil(width)}px`;
}

/**
 * Tell an image with several files (ImageResource) the width it is drawn at
 * in a frame of `width` points. With a height too, the image's proportions
 * decide: a filling image can be drawn wider than its frame, a fitting one
 * narrower.
 * @internal
 */
export function applyFrameSizes(element, { width, height }) {
  if (!Number.isFinite(width)) return;
  const fills = element.style.objectFit === 'cover';
  let drawn = width;
  if (Number.isFinite(height)) {
    const byHeight = height * element.getAttribute('width') / element.getAttribute('height');
    drawn = fills ? Math.max(width, byHeight) : Math.min(width, byHeight);
  }
  element.setAttribute('sizes', imageSizes(drawn, element.getAttribute('loading') === 'lazy', fills));
}
