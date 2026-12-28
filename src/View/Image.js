/**
 * Image - SwiftUI-style image component
 *
 * Displays images with support for various resize modes and styling.
 *
 * @example
 * Image('photo.jpg')
 *   .resizable()
 *   .aspectRatio('fill')
 *   .frame({ width: 200, height: 150 })
 *   .cornerRadius(8)
 *
 * // System symbol (SF Symbols style)
 * Image.systemName('star.fill')
 *   .foregroundColor(Color.yellow)
 */

import { createDescriptor } from '../Core/ViewDescriptor.js';
import { chainable } from '../Core/Chainable.js';
import { registerRenderer } from '../Core/Renderer.js';
import { imageSizes, lazyImages } from '../Core/ImageLoading.js';

/**
 * ContentMode enum - matches SwiftUI's ContentMode
 */
export const ContentMode = {
  fit: 'fit',     // Scales to fit within bounds, maintains aspect ratio
  fill: 'fill'    // Scales to fill bounds, maintains aspect ratio (may clip)
};

// Image's own modifiers. Shader effects, clipShape and the rest come from
// the shared table (Chainable.js).
const imageMethods = ({ withProps }) => ({
  resizable: () => withProps({ resizable: true }),
  aspectRatio: (contentMode = ContentMode.fit) => withProps({ contentMode }),
  scaledToFit: () => withProps({ contentMode: ContentMode.fit }),
  scaledToFill: () => withProps({ contentMode: ContentMode.fill }),
  // 'original' or 'template'
  renderingMode: (mode) => withProps({ renderingMode: mode }),
  // 'none', 'low', 'medium' or 'high'
  interpolation: (quality) => withProps({ interpolation: quality }),
  // An image's label is its alt text (the symbol's aria-label).
  accessibilityLabel: (text) => withProps({ alt: text }),
  onLoad: (handler) => withProps({ onLoad: handler }),
  onError: (handler) => withProps({ onError: handler }),
});

function makeImage(source, isSystemName) {
  return chainable(createDescriptor('Image', {
    source,
    isSystemName,
    resizable: false,
    contentMode: ContentMode.fit,
    alt: '',
    renderingMode: 'original',
    interpolation: 'high',
    onLoad: null,
    onError: null,
  }), imageMethods);
}

class ImageResourceValue {
  constructor(width, height, files) {
    this.width = width;
    this.height = height;
    this.files = files;
    Object.freeze(this);
  }
}

/**
 * ImageResource({ width, height, scales }): an image's size in points and its
 * files by scale, as an asset catalog holds them (#86). The browser reserves
 * the size before a file loads, and downloads the file that fits the screen
 * and the displayed width.
 *
 * @example
 * const hero = ImageResource({
 *   width: 390, height: 844,
 *   scales: {
 *     1: new URL('./hero.png', import.meta.url),
 *     2: new URL('./hero@2x.png', import.meta.url),
 *   },
 * });
 * Image(hero).resizable().frame({ width: 300 })
 *
 * @param {Object} options
 * @param {number} options.width - Width in points: the 1x file's pixel width
 * @param {number} options.height - Height in points
 * @param {Object<number, string|URL>} options.scales - Files by scale
 */
export function ImageResource({ width, height, scales } = {}) {
  if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) {
    throw new TypeError('ImageResource needs a width and a height in points');
  }
  // Whitespace would end the URL in srcset.
  const files = Object.entries(scales ?? {})
    .map(([scale, url]) => ({ scale: Number(scale), url: String(url ?? '').trim().replace(/\s/g, encodeURIComponent) }))
    .sort((a, b) => a.scale - b.scale);
  if (files.length === 0 || files.some(({ scale, url }) => !(scale > 0 && Number.isFinite(scale)) || !url)) {
    throw new TypeError("ImageResource needs its files by scale, as in scales: { 1: 'photo.png', 2: 'photo@2x.png' }");
  }
  return new ImageResourceValue(width, height, files);
}

/**
 * Image(source): an image from a URL, a path or an ImageResource.
 *
 * @param {string|ImageResourceValue} source - URL, path or resource
 * @returns {Object} Chainable view descriptor
 */
export function Image(source) {
  return makeImage(source, false);
}

/**
 * Image.systemName(name): a system symbol (SF Symbols style), drawn with a
 * Unicode character.
 */
Image.systemName = (systemName) => makeImage(systemName, true);

// Common SF Symbol names and their Unicode/emoji stand-ins.
const SYMBOLS = {
  'chevron.left': '‹',
  'chevron.right': '›',
  'chevron.up': '‹',
  'chevron.down': '›',
  'arrow.left': '←',
  'arrow.right': '→',
  'arrow.up': '↑',
  'arrow.down': '↓',
  'plus': '+',
  'minus': '−',
  'xmark': '✕',
  'checkmark': '✓',
  'star': '☆',
  'star.fill': '★',
  'heart': '♡',
  'heart.fill': '♥',
  'play': '▶',
  'play.fill': '▶',
  'pause': '⏸',
  'stop': '⏹',
  'forward': '⏩',
  'backward': '⏪',
  'envelope': '✉',
  'phone': '📞',
  'message': '💬',
  'gear': '⚙',
  'magnifyingglass': '🔍',
  'house': '🏠',
  'house.fill': '🏠',
  'person': '👤',
  'person.fill': '👤',
  'bell': '🔔',
  'bell.fill': '🔔',
  'info.circle': 'ℹ',
  'info.circle.fill': 'ℹ',
  'questionmark.circle': '?',
  'exclamationmark.triangle': '⚠',
  'square': '□',
  'circle': '○',
  'circle.fill': '●'
};

registerRenderer('Image', (props) => {
  if (props.isSystemName) {
    const span = document.createElement('span');
    span.textContent = SYMBOLS[props.source] || '□';
    span.style.display = 'inline-flex';
    span.style.alignItems = 'center';
    span.style.justifyContent = 'center';
    span.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    // Template mode tints with the current color.
    if (props.renderingMode === 'template') span.style.color = 'currentColor';
    span.setAttribute('role', 'img');
    span.setAttribute('aria-label', props.alt || props.source);
    return span;
  }

  const img = document.createElement('img');
  const resource = props.source instanceof ImageResourceValue ? props.source : null;
  // Before src and srcset, so the browser knows it when it sees the files.
  if (lazyImages()) img.setAttribute('loading', 'lazy');
  if (resource) {
    const { width, height, files } = resource;
    img.setAttribute('width', String(width));
    img.setAttribute('height', String(height));
    if (files.length > 1) {
      // Until a frame gives another width (applyFrameSizes).
      img.setAttribute('sizes', imageSizes(width, lazyImages(), props.contentMode === ContentMode.fill));
      img.setAttribute('srcset', files.map(({ scale, url }) => `${url} ${Math.round(width * scale)}w`).join(', '));
    }
  }
  img.src = resource ? resource.files[0].url : props.source;
  img.alt = props.alt;
  img.style.display = 'block';
  // The height attribute alone would fix the height in a frame that only has
  // a width.
  if (resource && !props.resizable) img.style.height = 'auto';
  if (props.resizable) {
    img.style.width = '100%';
    img.style.height = '100%';
  }
  img.style.objectFit = props.contentMode === ContentMode.fill ? 'cover' : 'contain';
  img.style.imageRendering = props.interpolation === 'none' ? 'pixelated' : 'auto';
  if (props.onLoad) img.addEventListener('load', props.onLoad);
  if (props.onError) img.addEventListener('error', props.onError);
  return img;
});

export default Image;
