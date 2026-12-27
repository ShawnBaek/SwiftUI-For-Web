/**
 * App - The entry point for a SwiftUI-For-Web application.
 *
 * Matches SwiftUI's @main App pattern for bootstrapping the application.
 *
 * Engine: fine-grained reactive (no virtual DOM, no diffing). The view
 * factory runs once at mount inside a signal root scope; subsequent state
 * changes execute only the small effect closures bound to the affected
 * DOM nodes. There is no app.refresh() — state writes auto-propagate.
 *
 * @example
 * App(() =>
 *   VStack(
 *     Text(() => 'Count: ' + count.value)
 *       .font(Font.largeTitle)
 *   )
 * ).mount('#root')
 */

import { View } from '../Core/View.js';
import { isDescriptor } from '../Core/ViewDescriptor.js';
import { initDelegation, teardownDelegation } from '../Core/EventDelegate.js';
import { mount as signalMount } from '../Core/SignalRenderer.js';

/** Host → the AppInstance mounted in it last. */
const _owners = new WeakMap();

/**
 * App class implementation for mounting views to the DOM.
 */
class AppInstance {
  /**
   * Creates a new App instance.
   *
   * @param {Function|View} content - View factory function or View class/instance
   * @param {Object} [options] - Reserved for future use (e.g. dev-mode flags).
   */
  constructor(content, options) {
    this._content = content;
    this._options = options || {};
    this._rootElement = null;
    this._mountedView = null;
    this._debugMode = false;
    this._renderCount = 0;
    this._signalDispose = null;
  }

  /**
   * Enable debug mode (logs mount events).
   * @returns {AppInstance}
   */
  debug() {
    this._debugMode = true;
    return this;
  }

  /**
   * Mounts the app to a DOM element.
   *
   * @param {string|HTMLElement} selector - CSS selector or DOM element
   * @returns {AppInstance} Returns this for chaining
   */
  mount(selector, options = {}) {
    if (typeof selector === 'string') {
      this._rootElement = document.querySelector(selector);
    } else if (selector instanceof HTMLElement) {
      this._rootElement = selector;
    }

    if (!this._rootElement) {
      console.error(`SwiftUI-For-Web: Could not find element "${selector}"`);
      return this;
    }

    initDelegation(this._rootElement);

    // mode 'replace' (#39): the host keeps its static fallback markup until
    // the view is rendered (off-document), then the two are swapped in one
    // step. The host holds its current size until the next frame, so
    // swapping the fallback for the view causes no layout shift.
    // mode 'adopt' (#39) hydrates markup from renderDocument or
    // renderToString: the view renders onto the server's nodes (see
    // src/Core/Hydration.js), so their identity, focus and scroll offsets
    // are kept and effects and handlers bind to them. Nodes that don't
    // match are created fresh; development builds warn about the first
    // difference.
    //
    // `build.js --prerender` marks a host whose markup it rendered from this
    // app (#85), so a plain mount(host) adopts it.
    const prerendered = this._rootElement.hasAttribute?.('data-swiftui-prerendered');
    if (prerendered) this._rootElement.removeAttribute('data-swiftui-prerendered');
    const adopt = options.mode === 'adopt' || (prerendered && !options.mode);
    const replace = adopt || options.mode === 'replace';
    if (replace) this._holdSize(this._rootElement);
    else this._rootElement.textContent = '';

    // Fine-grained mount. The factory runs inside the signal root scope,
    // so any signal reads at the top-level become subscriptions and
    // re-execute the appropriate effects on write — no refresh() call.
    this._signalDispose = signalMount(
      () => (this._mountedView = this._createView()),
      this._rootElement,
      { replace, adopt },
    );

    this._renderCount++;
    if (this._debugMode) console.log(`[App] Mount #${this._renderCount}`);
    this._rootElement.dataset.swiftuiMounted = 'true';
    _owners.set(this._rootElement, this);

    return this;
  }

  /**
   * Keep `host` at its current size until the next animation frame.
   * @private
   */
  _holdSize(host) {
    const rect = host.getBoundingClientRect?.();
    if (!rect || (!rect.width && !rect.height)) return;
    const previousMinHeight = host.style.minHeight;
    host.style.minHeight = `${rect.height}px`;
    const release = () => {
      host.style.minHeight = previousMinHeight;
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(release));
    else release();
  }

  /**
   * Creates the view from the content.
   *
   * @returns {View|Object|null} The created view instance or descriptor
   * @private
   */
  _createView() {
    const content = this._content;

    if (typeof content === 'function') {
      if (content.prototype instanceof View) {
        return new content();
      }
      const result = content();
      if (result instanceof View || isDescriptor(result)) {
        return result;
      }
      return result;
    }

    if (content instanceof View || isDescriptor(content)) {
      return content;
    }

    console.error('SwiftUI-For-Web: Invalid content provided to App');
    return null;
  }

  /**
   * Unmounts the app from the DOM.
   *
   * @returns {AppInstance} Returns this for chaining
   */
  unmount() {
    if (this._rootElement) {
      // A later mount on the same host replaced this app: leave the host to it.
      const owner = _owners.get(this._rootElement) === this;
      if (owner) teardownDelegation(this._rootElement);

      if (this._signalDispose) {
        this._signalDispose();
        this._signalDispose = null;
      }

      if (owner) {
        _owners.delete(this._rootElement);
        delete this._rootElement.dataset.swiftuiMounted;
      }
      this._mountedView = null;
    }
    return this;
  }

  /**
   * No-op on the signals engine — state writes auto-propagate.
   * Kept for backwards compatibility with un-migrated callers; warns in
   * debug mode so they can be found and removed.
   *
   * @returns {AppInstance}
   */
  refresh() {
    if (this._debugMode) {
      console.warn('[App] refresh() is a no-op on the signals engine — state writes auto-propagate via tracked effects.');
    }
    return this;
  }

  /**
   * Gets the mounted view instance.
   * @returns {View|null}
   */
  get view() {
    return this._mountedView;
  }

  /**
   * Gets the root DOM element.
   * @returns {HTMLElement|null}
   */
  get element() {
    return this._rootElement;
  }

  /**
   * Gets the render count (mount count, since there are no re-renders).
   * @returns {number}
   */
  get renderCount() {
    return this._renderCount;
  }

  /**
   * Diagnostic stats (mostly empty since there's no reconciler to ask).
   * @returns {Object}
   */
  getStats() {
    return {
      renderCount: this._renderCount,
      engine: 'signals',
      debugMode: this._debugMode,
    };
  }
}

/**
 * Factory function for creating App instances.
 *
 * @param {Function|View} content - View factory function or View class/instance
 * @param {Object} [options] - Reserved for future use.
 * @returns {AppInstance} A new App instance
 */
export function App(content, options) {
  return new AppInstance(content, options);
}

export { AppInstance };

export default App;
