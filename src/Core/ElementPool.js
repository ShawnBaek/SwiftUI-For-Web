/**
 * ElementPool - DOM element recycling for reduced GC pressure
 *
 * Creating and garbage-collecting DOM elements is one of the most expensive
 * operations in browser rendering. This pool recycles elements that are
 * removed from the DOM, cleaning and reusing them for new views.
 *
 * This gives SwiftUI-For-Web a significant advantage over React, which
 * creates new DOM nodes on every render and relies on the browser's GC.
 *
 * Strategy:
 * - Pool common element types (div, span, button, input, img)
 * - When an element is removed from DOM, reclaim it into the pool
 * - When creating a new element, check the pool first
 * - Reset all properties when recycling to avoid stale state
 * - Cap pool size to prevent memory leaks
 */

import { undelegateAll } from './EventDelegate.js';
import { releaseCallbacks } from './LifecycleObserver.js';

/** @type {Map<string, HTMLElement[]>} Tag name -> array of recycled elements */
const _pools = new Map();

/**
 * The pool of each element created by acquireElement with a pooled tag. Only
 * these are recycled: elements made elsewhere (legacy View subclasses) may
 * carry listeners added directly with addEventListener, which release cannot
 * see or remove. One lookup answers both questions, so releasing a large tree
 * never reads tagName (#89).
 * @type {WeakMap<HTMLElement, HTMLElement[]>}
 */
const _poolOf = new WeakMap();

/**
 * Functions to run when an element is released: listeners a modifier added
 * directly with addEventListener (gestures), which delegation can't own.
 * @type {WeakMap<HTMLElement, Function[]>}
 */
const _releaseHooks = new WeakMap();

/**
 * Run `dispose` when `element` is released (returned to the pool or
 * discarded with its view). Each hook runs at most once.
 *
 * @param {HTMLElement} element
 * @param {Function} dispose
 */
export function onRelease(element, dispose) {
  if (!element || typeof dispose !== 'function') return;
  const hooks = _releaseHooks.get(element);
  if (hooks) hooks.push(dispose);
  else _releaseHooks.set(element, [dispose]);
}

function runReleaseHooks(element) {
  const hooks = _releaseHooks.get(element);
  if (!hooks) return;
  _releaseHooks.delete(element);
  for (const dispose of hooks) dispose();
}

/** Maximum number of elements to keep per tag type */
const MAX_POOL_SIZE = 50;

/** Tags that benefit from pooling (high churn elements) */
const POOLABLE_TAGS = new Set([
  'div', 'span', 'button', 'input', 'img', 'a', 'label', 'hr', 'p'
]);

/** @type {number} Number of elements served from pool */
let _hits = 0;

/** @type {number} Number of elements created fresh */
let _misses = 0;

/**
 * Acquire a DOM element, preferring a recycled one from the pool.
 *
 * @param {string} tagName - HTML tag name (e.g., 'div', 'span')
 * @returns {HTMLElement} A clean DOM element
 */
// Static rendering (#40) renders into a different document; elements from
// the live document must not cross into it, or the reverse.
let _suspended = 0;

/**
 * Run `fn` with pooling off: elements are created fresh and not recycled.
 * @internal
 */
export function withoutPooling(fn) {
  _suspended++;
  try {
    return fn();
  } finally {
    _suspended--;
  }
}

export function acquireElement(tagName) {
  if (_suspended) return document.createElement(tagName);
  const tag = tagName.toLowerCase();
  let pool = _pools.get(tag);

  if (pool && pool.length > 0) {
    _hits++;
    return pool.pop();
  }

  _misses++;
  const element = document.createElement(tagName);
  if (POOLABLE_TAGS.has(tag)) {
    if (!pool) _pools.set(tag, pool = []);
    _poolOf.set(element, pool);
  }
  return element;
}

/**
 * Release a DOM element back to the pool for recycling.
 * The element is cleaned of all attributes, styles, event listeners, and children.
 *
 * @param {HTMLElement} element - Element to recycle
 */
export function releaseElement(element) {
  if (!element || element.nodeType !== 1) return;
  release(element);
}

function release(element) {
  // Whatever is keyed on this element belongs to the view being released,
  // pooled or not: delegated handlers and lifecycle callbacks (I3, #46).
  undelegateAll(element);
  releaseCallbacks(element);
  runReleaseHooks(element);
  // While pooling is suspended (static rendering), nothing is recycled.
  if (_suspended) return;

  const pool = _poolOf.get(element);
  if (!pool || pool.length >= MAX_POOL_SIZE) return; // Not recycled, or full

  // Clean the element for reuse
  cleanElement(element);
  pool.push(element);
}

/**
 * Recursively release an element and all its descendants.
 *
 * @param {HTMLElement} root - Root element to release
 */
export function releaseTree(root) {
  if (!root || root.nodeType !== 1) return;
  releaseSubtree(root);
}

function releaseSubtree(root) {
  // Release children first (bottom-up)
  if ('lastElementChild' in root) {
    // Avoid materializing a live HTMLCollection for every leaf.
    for (let child = root.lastElementChild; child;) {
      const previous = child.previousElementSibling;
      releaseSubtree(child);
      child = previous;
    }
  } else {
    const children = root.children;
    for (let i = children.length - 1; i >= 0; i--) releaseSubtree(children[i]);
  }

  release(root);
}

/**
 * Remove and release every child of a container. Call this only after the
 * effects that write into those children have been disposed; otherwise a
 * reused element could still receive their updates.
 *
 * @param {HTMLElement} container
 */
export function releaseChildren(container) {
  if (!container) return;
  const children = Array.from(container.children);
  container.textContent = '';
  for (const child of children) {
    releaseTree(child);
  }
}

/**
 * Reset an element to a clean state for reuse.
 * This is faster than creating a new element in most browsers.
 *
 * @param {HTMLElement} element
 */
function cleanElement(element) {
  // Remove all children
  element.textContent = '';

  // Remove all attributes except tagName-intrinsic ones
  const attrs = element.attributes;
  for (let i = attrs.length - 1; i >= 0; i--) {
    element.removeAttribute(attrs[i].name);
  }

  // Reset inline styles - cssText assignment is fastest
  element.style.cssText = '';

  // Clear custom properties
  element._descriptor = undefined;
  element._swiftuiTransition = undefined;
  element._matchedGeometry = undefined;
  element._lazyObserver = undefined;
  element._delegatedEvents = undefined;

  // Clone node to detach all event listeners
  // This is the most reliable way to remove ALL listeners
  // (only needed if we're not using event delegation)
  // Note: we don't do this because event delegation handles cleanup
}

/**
 * Get pool statistics.
 * @returns {Object}
 */
export function getPoolStats() {
  const poolSizes = {};
  for (const [tag, pool] of _pools) {
    poolSizes[tag] = pool.length;
  }
  return {
    hits: _hits,
    misses: _misses,
    hitRate: _hits + _misses > 0 ? (_hits / (_hits + _misses) * 100).toFixed(1) + '%' : '0%',
    poolSizes,
    totalPooled: Array.from(_pools.values()).reduce((sum, p) => sum + p.length, 0),
  };
}

/**
 * Clear all pools.
 */
export function clearPools() {
  // Elements in use keep a reference to their pool, so empty it in place.
  for (const pool of _pools.values()) pool.length = 0;
  _hits = 0;
  _misses = 0;
}

export default {
  acquireElement,
  releaseElement,
  releaseTree,
  releaseChildren,
  getPoolStats,
  clearPools,
};
