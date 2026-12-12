/**
 * Node.js Test Runner
 * Runs browser-based tests using jsdom
 */

// Simple jsdom-like implementation for testing
class MockDocument {
  constructor() {
    this.body = this.createElement('body');
    this.head = this.createElement('head');
    this.elements = new Map();
    this._eventListeners = {};
  }

  // Document-level listeners (DragGesture tracks mouse moves on the document).
  addEventListener(event, handler) {
    (this._eventListeners[event] ||= []).push(handler);
  }

  removeEventListener(event, handler) {
    const listeners = this._eventListeners[event];
    if (listeners) this._eventListeners[event] = listeners.filter((candidate) => candidate !== handler);
  }

  dispatchEvent(event) {
    if (!event.target) event.target = this;
    (this._eventListeners[event.type] || []).slice().forEach((handler) => handler(event));
    return !event.defaultPrevented;
  }

  createElement(tag) {
    const element = new MockElement(tag);
    element.ownerDocument = this;
    return element;
  }

  // Used by the Shader renderer to mount SVG <filter> definitions.
  // Tag the element with its namespace so tests can introspect.
  createElementNS(ns, tag) {
    const element = new MockElement(tag);
    element.ownerDocument = this;
    element.namespaceURI = ns;
    return element;
  }

  createDocumentFragment() {
    return new MockDocumentFragment();
  }

  querySelector(selector) {
    return this.elements.get(selector) || null;
  }

  contains(element) {
    const visit = (node) => node === element || node.children?.some(visit);
    return visit(this.body) || visit(this.head);
  }
}

class MockDocumentFragment {
  constructor() {
    this.children = [];
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }
}

class MockEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.target = options.target || null;
    this.defaultPrevented = false;
    this.cancelBubble = false;
    this.preventDefault = () => { this.defaultPrevented = true; };
    this.stopPropagation = () => { this.cancelBubble = true; };
  }
}

class MockElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.nodeType = 1;
    this.children = [];
    this.parentNode = null;
    this.style = {};
    this.dataset = {};
    this._textContent = '';
    this.innerHTML = '';
    this.disabled = false;
    // Input-specific properties
    this.type = 'text';
    this.placeholder = '';
    this.value = '';
    this.checked = false;
    this.autocapitalize = '';
    this.autocomplete = '';
    this._attributes = {};
    this.classList = {
      _classes: new Set(),
      add(c) { this._classes.add(c); },
      remove(c) { this._classes.delete(c); },
      contains(c) { return this._classes.has(c); }
    };
    this._eventListeners = {};
  }

  setAttribute(name, value) {
    this._attributes[name] = String(value);
    if (name === 'open') this.open = true;
  }

  removeAttribute(name) {
    delete this._attributes[name];
    if (name.startsWith('data-')) {
      const key = name
        .slice(5)
        .replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      delete this.dataset[key];
    }
    if (name === 'open') this.open = false;
  }

  get attributes() {
    const entries = { ...this._attributes };
    for (const [key, value] of Object.entries(this.dataset)) {
      const name = `data-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
      entries[name] = value;
    }
    return Object.entries(entries).map(([name, value]) => ({ name, value }));
  }

  get textContent() {
    return this._textContent;
  }

  set textContent(value) {
    this._textContent = String(value);
    if (value === '') {
      for (const child of this.children) child.parentNode = null;
      this.children = [];
    }
  }

  getAttribute(name) {
    return this._attributes[name] || null;
  }

  appendChild(child) {
    // Handle DocumentFragment - append all children
    if (child instanceof MockDocumentFragment) {
      for (const fragmentChild of child.children) {
        fragmentChild.parentNode = this;
        this.children.push(fragmentChild);
      }
      return child;
    }
    // Like the DOM, moving a node detaches it from its current parent.
    if (child.parentNode?.children) {
      const at = child.parentNode.children.indexOf(child);
      if (at >= 0) child.parentNode.children.splice(at, 1);
    }
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  insertBefore(child, reference) {
    if (child.parentNode?.children) {
      const at = child.parentNode.children.indexOf(child);
      if (at >= 0) child.parentNode.children.splice(at, 1);
    }
    child.parentNode = this;
    const index = reference ? this.children.indexOf(reference) : -1;
    if (index < 0) this.children.push(child);
    else this.children.splice(index, 0, child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index >= 0) this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  remove() {
    this.parentNode?.removeChild(this);
  }

  get firstChild() {
    return this.children[0] || null;
  }

  get parentElement() {
    return this.parentNode instanceof MockElement ? this.parentNode : null;
  }

  get isConnected() {
    return global.document?.contains(this) || false;
  }

  // Document order, for .navigationTitle's title stack: 4 when `other`
  // follows this node (or is inside it), 2 when it precedes it.
  compareDocumentPosition(other) {
    const path = (node) => {
      const chain = [];
      for (let at = node; at; at = at.parentNode) chain.unshift(at);
      return chain;
    };
    const a = path(this);
    const b = path(other);
    if (a[0] !== b[0]) return 1; // DISCONNECTED
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (i === a.length) return 16 | 4; // other is inside this
    if (i === b.length) return 8 | 2; // other contains this
    const siblings = a[i - 1].children;
    return siblings.indexOf(b[i]) > siblings.indexOf(a[i]) ? 4 : 2;
  }

  addEventListener(event, handler) {
    this._eventListeners[event] = this._eventListeners[event] || [];
    this._eventListeners[event].push(handler);
  }

  removeEventListener(event, handler) {
    const listeners = this._eventListeners[event];
    if (!listeners) return;
    this._eventListeners[event] = listeners.filter((candidate) => candidate !== handler);
  }

  focus() {
    global.document.activeElement = this;
  }

  click() {
    this.dispatchEvent(new MockEvent('click'));
  }

  dispatchEvent(event) {
    if (!event.target) event.target = this;
    event.currentTarget = this;
    if (this._eventListeners[event.type]) {
      this._eventListeners[event.type].forEach(h => h(event));
    }
    if (!event.cancelBubble && this.parentNode?.dispatchEvent) {
      this.parentNode.dispatchEvent(event);
    }
    return !event.defaultPrevented;
  }

  querySelector(selector) {
    // Simple selector implementation
    for (const child of this.children) {
      if (selector.startsWith('[data-view="')) {
        const viewName = selector.match(/\[data-view="(.+?)"\]/)?.[1];
        if (child.dataset.view === viewName) return child;
      }
      const found = child.querySelector?.(selector);
      if (found) return found;
    }
    return null;
  }
}

// Set up global mocks
global.document = new MockDocument();
global.HTMLElement = MockElement;
global.HTMLButtonElement = MockElement;
global.HTMLDivElement = MockElement;
global.HTMLSpanElement = MockElement;
global.HTMLInputElement = MockElement;
global.Event = MockEvent;
global.console = console;

// Test tracking
let passed = 0;
let failed = 0;
let currentSuite = '';

function describe(name, fn) {
  currentSuite = name;
  console.log(`\n📦 ${name}`);
  fn();
}

function it(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failed++;
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${error.message}`);
  }
}

// Async variant for behavior that only happens after a microtask or timer.
// Call it with `await` directly inside runTests (not inside describe).
async function itAsync(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failed++;
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${error.message}`);
  }
}

function expect(actual) {
  return {
    toBe(expected) {
      if (actual !== expected) {
        throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
    },
    toEqual(expected) {
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
    },
    toBeTruthy() {
      if (!actual) throw new Error(`Expected truthy, got ${actual}`);
    },
    toBeFalsy() {
      if (actual) throw new Error(`Expected falsy, got ${actual}`);
    },
    toBeNull() {
      if (actual !== null) throw new Error(`Expected null, got ${actual}`);
    },
    toBeUndefined() {
      if (actual !== undefined) throw new Error(`Expected undefined, got ${actual}`);
    },
    toBeDefined() {
      if (actual === undefined) throw new Error(`Expected defined, got undefined`);
    },
    toBeInstanceOf(cls) {
      if (!(actual instanceof cls)) throw new Error(`Expected instance of ${cls.name}`);
    },
    toContain(item) {
      if (typeof actual === 'string') {
        if (!actual.includes(item)) throw new Error(`Expected "${actual}" to contain "${item}"`);
      } else if (Array.isArray(actual)) {
        if (!actual.includes(item)) throw new Error(`Expected array to contain ${item}`);
      }
    },
    toHaveLength(len) {
      if (actual.length !== len) throw new Error(`Expected length ${len}, got ${actual.length}`);
    },
    toBeGreaterThan(num) {
      if (actual <= num) throw new Error(`Expected ${actual} > ${num}`);
    },
    toBeLessThan(num) {
      if (actual >= num) throw new Error(`Expected ${actual} < ${num}`);
    },
    toThrow(msg) {
      try {
        actual();
        throw new Error('Expected function to throw');
      } catch (e) {
        if (msg && !e.message.includes(msg)) {
          throw new Error(`Expected error containing "${msg}", got "${e.message}"`);
        }
      }
    },
    not: {
      toBe(expected) {
        if (actual === expected) throw new Error(`Expected not ${expected}`);
      },
      toEqual(expected) {
        if (JSON.stringify(actual) === JSON.stringify(expected)) {
          throw new Error(`Expected not equal to ${JSON.stringify(expected)}`);
        }
      },
      toBeTruthy() {
        if (actual) throw new Error(`Expected not truthy`);
      },
      toContain(item) {
        if (typeof actual === 'string' && actual.includes(item)) {
          throw new Error(`Expected not to contain "${item}"`);
        }
      }
    }
  };
}

function beforeEach(fn) {
  // Store for later use - simplified implementation
  global._beforeEach = fn;
}

// Make test utilities global
global.describe = describe;
global.it = it;
global.expect = expect;
global.beforeEach = beforeEach;

// Run tests
async function runTests() {
  console.log('🧪 SwiftUI-For-Web Test Runner (Node.js)\n');
  console.log('=' .repeat(50));

  try {
    // Import and test core modules
    const { State } = await import('./src/Data/State.js');
    const { Binding } = await import('./src/Data/Binding.js');
    const Scheduler = await import('./src/Core/Scheduler.js');
    const { App } = await import('./src/App/App.js');
    const { Text: ModifierText } = await import('./src/View/Text.js');
    const { VStack } = await import('./src/Layout/Stack/VStack.js');
    const { Button } = await import('./src/View/Control/Button.js');
    const { render, taskHasID } = await import('./src/Core/Renderer.js');
    const { Font: SignalFont } = await import('./src/Graphic/Font.js');
    const { Show } = await import('./src/View/ControlFlow/Show.js');
    const { For } = await import('./src/View/ControlFlow/For.js');
    const { TabView, TabViewStyle } = await import('./src/View/Navigation/TabView.js');
    const { GeometryReader } = await import('./src/Layout/GeometryReader.js');
    const { Group } = await import('./src/View/Container/Group.js');
    const { View: LegacyView } = await import('./src/Core/View.js');
    // A user-defined class view on the deprecated View base (#48).
    class LegacyGroup extends LegacyView {
      static builtIn = true; // no deprecation warning in these tests
      constructor(...children) { super(); this._children = children; }
      _render() {
        const el = document.createElement('div');
        for (const child of this._children) el.appendChild(render(child));
        return this._applyModifiers(el);
      }
    }
    const { NavigationStack, NavigationLink } = await import('./src/View/Navigation/NavigationStack.js');
    const { Picker, PickerStyle } = await import('./src/View/Control/Picker.js');
    const { List: A11yList } = await import('./src/View/List/List.js');
    const { DisclosureGroup: A11yDisclosureGroup } = await import('./src/View/Container/DisclosureGroup.js');
    const { Menu: A11yMenu } = await import('./src/View/Control/Menu.js');
    const { Button: MenuButton } = await import('./src/View/Control/Button.js');
    const { Divider: MenuDivider } = await import('./src/Layout/Divider.js');
    const focusRingControls = {
      Slider: (await import('./src/View/Control/Slider.js')).Slider,
      DatePicker: (await import('./src/View/Control/DatePicker.js')).DatePicker,
    };
    const { Stepper } = await import('./src/View/Control/Stepper.js');

    // Test State
    describe('State', () => {
      it('should initialize with a value', () => {
        const state = new State(42);
        expect(state.value).toBe(42);
      });

      it('should update value', () => {
        const state = new State(0);
        state.value = 10;
        expect(state.value).toBe(10);
      });

      it('should notify subscribers', () => {
        const state = new State(0);
        let received = null;
        state.subscribe(v => received = v);
        state.value = 5;
        Scheduler.flushSync();
        expect(received).toBe(5);
      });

      it('should provide binding', () => {
        const state = new State(0);
        expect(state.binding).toBeInstanceOf(Binding);
      });

      it('should update via binding', () => {
        const state = new State(0);
        state.binding.value = 100;
        expect(state.value).toBe(100);
      });
    });

    // Test Binding
    describe('Binding', () => {
      it('should get/set value', () => {
        let val = 0;
        const binding = new Binding(() => val, v => val = v);
        expect(binding.value).toBe(0);
        binding.value = 5;
        expect(val).toBe(5);
      });

      it('should create constant binding', () => {
        const binding = Binding.constant(42);
        expect(binding.value).toBe(42);
        binding.value = 100;
        expect(binding.value).toBe(42);
      });

      it('should transform values', () => {
        const state = new State(5);
        const doubled = state.binding.transform(x => x * 2);
        expect(doubled.value).toBe(10);
      });
    });

    const PresentationEnvironment = await import('./src/Data/Environment.js');
    const LifecycleModule = await import('./src/Core/LifecycleObserver.js');
    const IslandsModule = await import('./src/islands.js');
    const { applyAccessibilityValue: applyAccessibilityValueForTest } = await import('./src/Core/Accessibility.js');
    describe('SwiftUI-style modifiers', () => {
      // #51 decision: value joins the name except on range roles; the hint is
      // an aria-describedby description.
      it('maps accessibility modifiers to semantic attributes', () => {
        const element = render(
          ModifierText('Status')
            .accessibilityLabel('Build status')
            .accessibilityValue('Passing')
            .accessibilityHint('Opens the build details')
            .accessibilityIdentifier('build-status')
        );
        expect(element.getAttribute('aria-label')).toBe('Build status, Passing');
        expect(element.getAttribute('aria-valuetext')).toBe(null);
        expect(element.getAttribute('aria-description')).toBe(null);
        const hintId = element.getAttribute('aria-describedby');
        const hint = element.children.find((child) => child.id === hintId);
        expect(hint.textContent).toBe('Opens the build details');
        expect(hint.hidden).toBe(true);
        expect(element.getAttribute('data-accessibility-identifier')).toBe('build-status');
        // Without a label, the value is visually hidden text in the name.
        const unlabeled = render(ModifierText('Volume').accessibilityValue('50%'));
        const valueNode = unlabeled.children.find((child) => child.dataset?.accessibilityValue === '');
        expect(valueNode.textContent).toBe(', 50%');
        expect(valueNode.className).toBe('swiftui-visually-hidden');
        // On a range role, it is aria-valuetext.
        const slider = document.createElement('div');
        slider.setAttribute('role', 'slider');
        applyAccessibilityValueForTest(slider, 'Loud');
        expect(slider.getAttribute('aria-valuetext')).toBe('Loud');
      });

      it('runs onChange for actual changes and supports initial', () => {
        const count = new State(2);
        const changes = [];
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() =>
          ModifierText('Counter').onChange(
            () => count.value,
            { initial: true },
            (oldValue, newValue) => changes.push([oldValue, newValue])
          )
        ).mount(root);

        expect(changes).toEqual([[2, 2]]);
        count.value = 3;
        Scheduler.flushSync();
        expect(changes).toEqual([[2, 2], [2, 3]]);
        count.value = 3;
        Scheduler.flushSync();
        expect(changes).toHaveLength(2);
        app.unmount();
        root.remove();
      });

      it('keeps searchable text synchronized through a Binding', () => {
        const query = new State('');
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() =>
          VStack(ModifierText('Results')).searchable(query.binding, { prompt: 'Find samples' })
        ).mount(root);
        const input = root.querySelector('[data-view="SearchFieldInput"]');

        expect(input).toBeDefined();
        expect(input.placeholder).toBe('Find samples');
        input.value = 'Shazam';
        input.dispatchEvent(new Event('input'));
        expect(query.value).toBe('Shazam');
        query.value = 'Audio';
        Scheduler.flushSync();
        expect(input.value).toBe('Audio');
        app.unmount();
        root.remove();
      });

      it('presents and dismisses sheet content from a Binding', () => {
        const isPresented = new State(false);
        let dismissCount = 0;
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() =>
          Button('Details', () => { isPresented.value = true; })
            .sheet(isPresented.binding, {
              onDismiss: () => { dismissCount++; },
              content: () => VStack(
                ModifierText('Sheet details'),
                Button('Dismiss', () => { isPresented.value = false; })
              )
            })
        ).mount(root);

        root.querySelector('[data-view="Button"]').click();
        expect(document.body.querySelector('[data-view="Sheet"]')).toBeDefined();
        document.body
          .querySelector('[data-view="Sheet"]')
          .querySelector('[data-view="Button"]')
          .click();
        expect(document.body.querySelector('[data-view="Sheet"]')).toBeNull();
        expect(dismissCount).toBe(1);
        app.unmount();
        root.remove();
      });

      // #39: progressive activation.
      it('mount mode replace swaps the static fallback for the view', () => {
        const host = document.createElement('div');
        const fallback = document.createElement('p');
        fallback.textContent = 'Static fallback';
        host.appendChild(fallback);
        document.body.appendChild(host);
        const app = App(() => ModifierText('Live')).mount(host, { mode: 'replace' });
        expect(host.children.length).toBe(1);
        expect(host.children[0].dataset.view).toBe('Text');
        app.unmount();
        expect(host.children.length).toBe(0);
        host.remove();
      });

      it('unmount leaves no handlers or effects behind', () => {
        const { getLifecycleStats } = LifecycleModule;
        const host = document.createElement('div');
        document.body.appendChild(host);
        let taps = 0;
        let runs = 0;
        const count = new State(0);
        const app = App(() => VStack(
          Button('Tap', () => { taps++; }),
          ModifierText(() => { runs++; return String(count.value); })
        )).mount(host);
        const button = host.querySelector('[data-view="Button"]');
        const runsAtMount = runs;
        app.unmount();
        button.click();
        count.value = 1;
        Scheduler.flushSync();
        expect(taps).toBe(0);
        expect(runs).toBe(runsAtMount);
        expect(getLifecycleStats().observerActive).toBe(false);
        host.remove();
      });

      it('whenVisible loads once when the host intersects, and can be cancelled', () => {
        const { whenVisible } = IslandsModule;
        const previous = globalThis.IntersectionObserver;
        const observers = [];
        globalThis.IntersectionObserver = class {
          constructor(callback, options) { this.callback = callback; this.options = options; this.disconnected = false; observers.push(this); }
          observe(element) { this.element = element; }
          disconnect() { this.disconnected = true; }
        };
        try {
          const host = document.createElement('div');
          const loads = [];
          whenVisible(host, (element) => loads.push(element));
          expect(observers[0].options.rootMargin).toBe('200px');
          observers[0].callback([{ isIntersecting: false }]);
          expect(loads.length).toBe(0);
          observers[0].callback([{ isIntersecting: true }]);
          observers[0].callback([{ isIntersecting: true }]);
          expect(loads.length).toBe(1);
          expect(loads[0]).toBe(host);
          expect(observers[0].disconnected).toBe(true);
          const stop = whenVisible(document.createElement('div'), () => loads.push('never'));
          stop();
          observers[1].callback([{ isIntersecting: true }]);
          expect(loads.length).toBe(1);
        } finally {
          globalThis.IntersectionObserver = previous;
        }
      });

      // #38: alert, confirmation dialog and full-screen cover share the controller.
      it('presents an alert with roles, runs the chosen action and dismisses through the binding', () => {
        const shown = new State(false);
        const calls = [];
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => ModifierText('Page').alert('Delete draft?', shown.binding, {
          message: 'This cannot be undone.',
          actions: [
            Button('Delete', { role: 'destructive' }, () => calls.push('delete')),
            { title: 'Cancel', role: 'cancel', action: () => calls.push('cancel') },
          ],
          onDismiss: () => calls.push('dismissed'),
        })).mount(root);
        shown.value = true;
        Scheduler.flushSync();
        const dialog = document.body.querySelector('[data-view="Alert"]');
        expect(dialog.getAttribute('role')).toBe('alertdialog');
        const findIn = (node, test) => test(node) ? node : (node.children || []).map((c) => findIn(c, test)).find(Boolean);
        const title = findIn(dialog, (node) => node.tagName === 'H2');
        expect(title.textContent).toBe('Delete draft?');
        expect(dialog.getAttribute('aria-labelledby')).toBe(title.id);
        expect(Boolean(dialog.getAttribute('aria-describedby'))).toBe(true);
        const buttons = findIn(dialog, (node) => node.classList?.contains?.('swiftui-alert-actions')).children;
        expect(buttons.map((button) => button.dataset.role)).toEqual(['destructive', 'cancel']);
        buttons[0].click();
        Scheduler.flushSync();
        expect(shown.value).toBe(false);
        expect(calls).toEqual(['delete', 'dismissed']);
        expect(document.body.querySelector('[data-view="Alert"]')).toBeNull();
        // Escape (the dialog's cancel event) runs the cancel action.
        shown.value = true;
        Scheduler.flushSync();
        const again = document.body.querySelector('[data-view="Alert"]');
        again.dispatchEvent(new MockEvent('cancel'));
        Scheduler.flushSync();
        expect(shown.value).toBe(false);
        expect(calls).toEqual(['delete', 'dismissed', 'cancel', 'dismissed']);
        app.unmount();
        root.remove();
      });

      it('full-screen cover gives its content dismiss, locks scroll and nests', () => {
        const { Environment, EnvironmentValues } = PresentationEnvironment;
        const previousRoot = document.documentElement;
        document.documentElement = { style: { overflow: 'auto' } };
        try {
          const cover = new State(false);
          const confirm = new State(false);
          let dismiss = null;
          const root = document.createElement('div');
          document.body.appendChild(root);
          const app = App(() => ModifierText('Page')
            .fullScreenCover(cover.binding, () => {
              dismiss = Environment.get(EnvironmentValues.dismiss);
              return ModifierText('Cover').confirmationDialog('Leave?', confirm.binding, { titleVisibility: 'hidden' });
            })).mount(root);
          cover.value = true;
          Scheduler.flushSync();
          expect(Boolean(document.body.querySelector('[data-view="FullScreenCover"]'))).toBe(true);
          expect(document.documentElement.style.overflow).toBe('hidden');
          confirm.value = true;
          Scheduler.flushSync();
          const dialog = document.body.querySelector('[data-view="ConfirmationDialog"]');
          expect(dialog.getAttribute('role')).toBe('dialog');
          expect(dialog.getAttribute('aria-label')).toBe('Leave?');
          // The default action is an OK cancel button.
          const findIn = (node, test) => test(node) ? node : (node.children || []).map((c) => findIn(c, test)).find(Boolean);
          expect(findIn(dialog, (node) => node.classList?.contains?.('swiftui-alert-actions')).children[0].textContent).toBe('OK');
          confirm.value = false;
          Scheduler.flushSync();
          expect(document.documentElement.style.overflow).toBe('hidden');
          expect(typeof dismiss).toBe('function');
          dismiss();
          Scheduler.flushSync();
          expect(cover.value).toBe(false);
          expect(document.body.querySelector('[data-view="FullScreenCover"]')).toBeNull();
          expect(document.documentElement.style.overflow).toBe('auto');
          app.unmount();
          root.remove();
        } finally {
          document.documentElement = previousRoot;
        }
      });
    });

    // Invariant I2 (#44): reactive bindings are created when their element is
    // rendered, under the current owner. Content that Show/For render after
    // mount must be as reactive as content rendered at mount.
    const { ForEach: ReactiveForEach } = await import('./src/View/List/ForEach.js');
    const { registerRenderer } = await import('./src/Core/Renderer.js');
    // False when these tests run against the optimized build (build-tests).
    const { DEV_BUILD } = await import('./src/Core/Dev.js');
    const { untrack } = await import('./src/Data/Signal.js');
    const { clearPools } = await import('./src/Core/ElementPool.js');
    const { createDescriptor } = await import('./src/Core/ViewDescriptor.js');
    const { HStack: LayerHStack } = await import('./src/Layout/Stack/HStack.js');
    const { ZStack: LayerZStack } = await import('./src/Layout/Stack/ZStack.js');
    const { Spacer: LayerSpacer } = await import('./src/Layout/Spacer.js');
    const { LazyVStack: LayerLazyVStack } = await import('./src/Layout/Stack/LazyStack.js');
    const { Button: LayerButton } = await import('./src/View/Control/Button.js');
    describe('Reactive bindings inside Show and For (#44)', () => {
      const mountInRoot = (viewFactory) => {
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(viewFactory).mount(root);
        return {
          root,
          // App root → VStack → control-flow wrapper
          wrapper: () => root.children[0].children[0],
          teardown: () => { app.unmount(); root.remove(); },
        };
      };

      // #52 signal-as-value: a State or Binding passed directly subscribes.
      it('Text(state) and Text(binding) update without a thunk', () => {
        const count = new State(1);
        const { root, teardown } = mountInRoot(() =>
          VStack(ModifierText(count), ModifierText(count.binding))
        );
        const stack = root.children[0];
        expect(stack.children[0].textContent).toBe('1');
        expect(stack.children[1].textContent).toBe('1');
        count.value = 2;
        Scheduler.flushSync();
        expect(stack.children[0].textContent).toBe('2');
        expect(stack.children[1].textContent).toBe('2');
        teardown();
      });

      it('a style modifier given a State re-applies when it changes', () => {
        const visible = new State(1);
        const label = new State('Hidden');
        const { root, teardown } = mountInRoot(() =>
          VStack(ModifierText('A').opacity(visible).accessibilityLabel(label))
        );
        const text = root.children[0].children[0];
        expect(String(text.style.opacity)).toBe('1');
        expect(text.getAttribute('aria-label')).toBe('Hidden');
        visible.value = 0.25;
        label.value = 'Shown';
        Scheduler.flushSync();
        expect(String(text.style.opacity)).toBe('0.25');
        expect(text.getAttribute('aria-label')).toBe('Shown');
        teardown();
      });

      it('a State-driven modifier clears what its previous value set', () => {
        const font = new State(SignalFont.body.italic().textCase('uppercase'));
        const padding = new State({ top: 8 });
        const color = new State('red');
        const { root, teardown } = mountInRoot(() =>
          VStack(ModifierText('A').font(font).padding(padding).foregroundColor(color).opacity(0.5))
        );
        const text = root.children[0].children[0];
        expect(text.style.fontStyle).toBe('italic');
        expect(text.style.textTransform).toBe('uppercase');
        expect(text.style.paddingTop).toBe('8px');
        expect(text.style.color).toBe('red');

        font.value = SignalFont.body;
        padding.value = { left: 4 };
        color.value = null;
        Scheduler.flushSync();
        expect(text.style.fontStyle || '').toBe('');
        expect(text.style.textTransform || '').toBe('');
        expect(text.style.paddingTop || '').toBe('');
        expect(text.style.paddingLeft).toBe('4px');
        expect(text.style.color || '').toBe('');
        // A static modifier on the same element is left alone.
        expect(String(text.style.opacity)).toBe('0.5');
        teardown();
      });

      // #50: frame(maxWidth: .infinity) fills the available space.
      it('frame(maxWidth: Infinity) fills the width instead of emitting infinitypx', () => {
        const { root, teardown } = mountInRoot(() => VStack(
          ModifierText('A').frame({ maxWidth: Infinity }),
          ModifierText('B').frame({ maxWidth: 'infinity', maxHeight: Infinity }),
          ModifierText('C').frame({ width: 80, maxWidth: Infinity, minWidth: '4rem' }),
          ModifierText('D').frame({ maxWidth: 200 })
        ));
        const [a, b, c, d] = root.children[0].children;
        // In a VStack: stretch across, grow along (#50).
        expect(a.style.alignSelf).toBe('stretch');
        expect(a.style.maxWidth).toBe('none');
        expect(b.style.alignSelf).toBe('stretch');
        expect(b.style.flexGrow).toBe('1');
        expect(b.style.maxHeight).toBe('none');
        expect(c.style.width).toBe('80px');
        expect(c.style.minWidth).toBe('4rem');
        expect(d.style.maxWidth).toBe('200px');
        for (const el of [a, b, c, d]) {
          expect(String(el.style.maxWidth).includes('infinity')).toBe(false);
          expect(el.style.boxSizing).toBe('border-box');
        }
        teardown();
      });

      // #50: fill along an HStack shares space; outside a stack, 100%.
      it('frame(maxWidth/maxHeight: Infinity) uses flex growth on the stack axis', () => {
        const { root, teardown } = mountInRoot(() => VStack(
          LayerHStack(ModifierText('row').frame({ maxWidth: Infinity, maxHeight: Infinity })),
          LayerZStack(ModifierText('free').frame({ maxWidth: Infinity, maxHeight: Infinity }))
        ));
        const [hstack, zstack] = root.children[0].children;
        const row = hstack.children[0];
        expect(row.style.flexGrow).toBe('1');
        expect(row.style.flexBasis).toBe('0');
        expect(row.style.width || '').toBe('');
        expect(row.style.alignSelf).toBe('stretch');
        const free = zstack.children[0];
        expect(free.style.width).toBe('100%');
        expect(free.style.height).toBe('100%');
        teardown();
      });

      it('frame fill inside a Button or ScrollView ignores the outer stack axis, and a State frame keeps it', () => {
        // Pooled elements keep styles in this mock DOM (its cssText doesn't clear), so start fresh.
        clearPools();
        const frameOptions = new State({ maxWidth: Infinity });
        const { root, teardown } = mountInRoot(() => VStack(
          LayerButton(() => {}, ModifierText('Go').frame({ maxWidth: Infinity })),
          LayerHStack(ModifierText('live').frame(frameOptions))
        ));
        const [button, hstack] = root.children[0].children;
        const label = button.children[0];
        expect(label.style.width).toBe('100%');
        expect(label.style.alignSelf || '').toBe('');
        const live = hstack.children[0];
        expect(live.style.flexGrow).toBe('1');
        frameOptions.value = { maxWidth: 'infinity' };
        Scheduler.flushSync();
        expect(live.style.flexGrow).toBe('1');
        expect(live.style.width || '').toBe('');
        teardown();
      });

      it('ForEach rows share the enclosing stack axis', () => {
        const { root, teardown } = mountInRoot(() => VStack(
          LayerHStack(ReactiveForEach(['a', 'b'], (item) => ModifierText(item).frame({ maxWidth: Infinity })), LayerSpacer({ minLength: 10 }))
        ));
        const hstack = root.children[0].children[0];
        const rows = hstack.children[0].children;
        expect(rows.map((row) => row.style.flexGrow)).toEqual(['1', '1']);
        expect(hstack.children[1].style.minHeight || '').toBe('');
        teardown();
      });

      it('ZStack overlays the rows of a ForEach, and frame(alignment:) places content', () => {
        const { root, teardown } = mountInRoot(() => VStack(
          LayerZStack({ alignment: 'topLeading' }, ReactiveForEach(['a', 'b'], (item) => ModifierText(item))),
          ModifierText('corner').frame({ width: 200, height: 100, alignment: 'bottomTrailing' }),
          VStack(ModifierText('x')).frame({ maxWidth: Infinity, alignment: 'leading' })
        ));
        const [zstack, corner, column] = root.children[0].children;
        const layer = zstack.children[0];
        expect(layer.style.display).toBe('grid');
        expect(layer.dataset.zstackLayer).toBe('');
        expect(layer.children.map((row) => row.style.gridArea)).toEqual(['1 / 1', '1 / 1']);
        expect(layer.style.justifyItems).toBe('start');
        expect(layer.style.alignItems).toBe('start');
        // Row direction: main axis horizontal.
        expect(corner.style.display).toBe('flex');
        expect(corner.style.justifyContent).toBe('flex-end');
        expect(corner.style.alignItems).toBe('flex-end');
        // A VStack (column): cross axis horizontal.
        expect(column.style.alignItems).toBe('flex-start');
        teardown();
      });

      it('LazyVStack builds a row when it nears the viewport and keeps it', () => {
        const previous = globalThis.IntersectionObserver;
        const observers = [];
        globalThis.IntersectionObserver = class {
          constructor(callback) { this.callback = callback; this.targets = []; observers.push(this); }
          observe(target) { this.targets.push(target); }
          unobserve(target) { this.targets = this.targets.filter((t) => t !== target); }
          disconnect() { this.targets = []; }
        };
        try {
          const built = [];
          const { root, teardown } = mountInRoot(() => VStack(LayerLazyVStack(
            ...['one', 'two', 'three'].map((item) => ModifierText(() => { built.push(item); return item; }))
          )));
          const rows = root.children[0].children[0].children;
          expect(rows.length).toBe(3);
          expect(built).toEqual([]);
          expect(rows[0].style.minHeight).toBe('44px');
          observers[0].callback([{ target: rows[1], isIntersecting: true }]);
          expect(built).toEqual(['two']);
          expect(rows[1].children.length).toBe(1);
          expect(rows[1].dataset.lazyRendered).toBe('');
          observers[0].callback([{ target: rows[1], isIntersecting: true }]);
          expect(built).toEqual(['two']);
          teardown();
        } finally {
          globalThis.IntersectionObserver = previous;
        }
      });

      it('Spacer(minLength:) applies on the stack axis only', () => {
        const { root, teardown } = mountInRoot(() => VStack(
          LayerHStack(LayerSpacer({ minLength: 20 })),
          VStack(LayerSpacer({ minLength: 30 }))
        ));
        const [hstack, vstack] = root.children[0].children;
        expect(hstack.children[0].style.minWidth).toBe('20px');
        expect(hstack.children[0].style.minHeight || '').toBe('');
        expect(vstack.children[0].style.minHeight).toBe('30px');
        expect(vstack.children[0].style.minWidth || '').toBe('');
        teardown();
      });

      it('modifiers apply in order: a modifier that depends on an earlier one gets a new layer', () => {
        const { root, teardown } = mountInRoot(() => VStack(
          ModifierText('same').padding(8).background('red').cornerRadius(4).opacity(0.5),
          ModifierText('outside').background('red').padding(8),
          ModifierText('stacked').padding(8).padding({ top: 4 }),
          ModifierText('frames').frame({ width: 100 }).frame({ width: 200 })
        ));
        const [same, outside, stacked, frames] = root.children[0].children;
        // Order can't change the result: one element.
        expect(same.tagName).toBe('SPAN');
        expect(same.style.padding).toBe('8px');
        expect(same.style.opacity).toBe('0.5');
        // Padding after a background pads outside it.
        expect(outside.dataset.modifierLayer).toBe('');
        expect(outside.style.paddingTop || outside.style.padding).toBe('8px');
        expect(outside.children[0].style.background || outside.children[0].style.backgroundColor).toBe('red');
        expect(outside.children[0].style.padding || '').toBe('');
        // Repeated padding adds up instead of overwriting.
        expect(stacked.style.paddingTop).toBe('4px');
        expect(stacked.children[0].style.padding).toBe('8px');
        // A second frame wraps the first.
        expect(frames.style.width).toBe('200px');
        expect(frames.children[0].style.width).toBe('100px');
        expect(frames.children[0].dataset.view).toBe('Text');
        teardown();
      });

      it('a layer keeps the view placed in its stack', () => {
        const { root, teardown } = mountInRoot(() => VStack(
          LayerHStack(ModifierText('grow').frame({ maxWidth: Infinity }).background('red').padding(8))
        ));
        const layer = root.children[0].children[0].children[0];
        expect(layer.style.flexGrow).toBe('1');
        expect(layer.children[0].style.flexGrow).toBe('1');
        expect(layer.children[0].style.alignSelf || '').toBe('');
        teardown();
      });

      it('Button(...).onTapGesture(f) runs both the action and f', () => {
        const calls = [];
        const { root, teardown } = mountInRoot(() => VStack(
          LayerButton('Tap', () => calls.push('action')).onTapGesture(() => calls.push('tap'))
        ));
        root.querySelector('[data-view="Button"]').click();
        expect(calls).toEqual(['action', 'tap']);
        teardown();
      });

      // #42: the creation site survives chainable() (it copies enumerable
      // properties only), so errors from built-in views say where they were created.
      it('render errors from built-in views name the creation site', () => {
        let caught = null;
        try {
          mountInRoot(() => VStack(ModifierText(() => { throw new Error('thunk exploded'); })));
        } catch (error) {
          caught = error;
        }
        expect(Boolean(caught)).toBe(true);
        expect(caught.message.includes('failed to render: thunk exploded')).toBe(true);
        if (DEV_BUILD) {
          expect(caught.message.includes('created at')).toBe(true);
          expect(caught.message.includes('run-tests.js')).toBe(true);
        }
      });

      // #42: render and modifier errors name the view and where it was created.
      it('render and modifier errors name the view, the modifier and the creation site', () => {
        registerRenderer('BoomView', () => { throw new Error('renderer exploded'); });
        let caught = null;
        try {
          mountInRoot(() => VStack(createDescriptor('BoomView', {})));
        } catch (error) {
          caught = error;
        }
        expect(Boolean(caught)).toBe(true);
        expect(caught.message.includes('BoomView failed to render: renderer exploded')).toBe(true);
        if (DEV_BUILD) {
          expect(caught.message.includes('created at')).toBe(true);
          expect(caught.message.includes('run-tests.js')).toBe(true);
        }
        expect(caught.cause.message).toBe('renderer exploded');
        let modifierError = null;
        try {
          mountInRoot(() => VStack(ModifierText('x').padding(4).modifier(() => { throw new Error('bad modifier'); })));
        } catch (error) {
          modifierError = error;
        }
        expect(modifierError.message.includes('Text.custom() failed to render: bad modifier')).toBe(true);
      });

      // #52: in development, an untracked State read while building a view warns.
      it('warns once per call site when State.value is read untracked while building a view', () => {
        if (!DEV_BUILD) return; // compiled out of the optimized build
        const warnings = [];
        const originalWarn = console.warn;
        console.warn = (message) => warnings.push(String(message));
        try {
          const count = new State(1);
          const build = () => VStack(ModifierText(count.value));
          for (let i = 0; i < 2; i++) mountInRoot(build).teardown();
          const tracked = mountInRoot(() => VStack(ModifierText(() => String(count.value)), ModifierText(count)));
          tracked.teardown();
          // Reads outside view building (an event handler, a test) stay quiet.
          void count.value;
          const relevant = warnings.filter((message) => message.includes('a State value was read while building a view'));
          expect(relevant.length).toBe(1);
          expect(relevant[0].includes('run-tests.js')).toBe(true);
        } finally {
          console.warn = originalWarn;
        }
      });

      // #52: ForEach is reactive and keyed when its data is a State or function.
      it('ForEach over a State or a function updates in place and keeps keyed rows', () => {
        const todos = new State([{ id: 1, title: 'One' }, { id: 2, title: 'Two' }]);
        const { root, teardown } = mountInRoot(() => VStack(
          ReactiveForEach(todos, { id: 'id' }, (todo) => ModifierText(todo.title)),
          ReactiveForEach(() => todos.value.filter((todo) => todo.id !== 1), (todo) => ModifierText(todo.title))
        ));
        const lists = () => root.children[0].children;
        const texts = () => lists().map((list) => list.children.map((row) => row.textContent));
        expect(texts()).toEqual([['One', 'Two'], ['Two']]);
        const firstTwo = lists()[0].children[1];
        todos.value = [...todos.value, { id: 3, title: 'Three' }];
        Scheduler.flushSync();
        expect(texts()).toEqual([['One', 'Two', 'Three'], ['Two', 'Three']]);
        // The keyed row for id 2 kept its element.
        expect(lists()[0].children[1]).toBe(firstTwo);
        todos.value = todos.value.filter((todo) => todo.id !== 2);
        Scheduler.flushSync();
        expect(texts()).toEqual([['One', 'Three'], ['Three']]);
        teardown();
      });

      it('a reactive ForEach inside a List keeps updating, and reactive ForEach chains', () => {
        const items = new State([{ id: 'a' }, { id: 'b' }]);
        const { root, teardown } = mountInRoot(() => VStack(
          A11yList(ReactiveForEach(items, { id: 'id' }, (item) => ModifierText(item.id)).id('rows'))
        ));
        const text = () => {
          const parts = [];
          const walk = (node) => { if (node._textContent) parts.push(node._textContent); (node.children || []).forEach(walk); };
          walk(root.children[0]);
          return parts.join('');
        };
        expect(text()).toBe('ab');
        items.value = [...items.value, { id: 'c' }];
        Scheduler.flushSync();
        expect(text()).toBe('abc');
        teardown();
      });

      it('reactive ForEach rows in a selectable List are options that select and update', () => {
        const items = new State([{ id: 'a', name: 'A' }]);
        const picked = new State('a');
        const { root, teardown } = mountInRoot(() => VStack(
          A11yList({ selection: picked.binding }, ReactiveForEach(items, { id: 'id' }, (item) => ModifierText(item.name)))
        ));
        const list = root.children[0].children[0];
        const rows = () => {
          const found = [];
          const walk = (node) => { if (node.dataset?.listRow === 'true') found.push(node); else (node.children || []).forEach(walk); };
          walk(list);
          return found;
        };
        expect(list.getAttribute('role')).toBe('listbox');
        expect(rows().map((row) => [row.getAttribute('role'), row.getAttribute('aria-selected'), row.tabIndex])).toEqual([['option', 'true', 0]]);
        items.value = [...items.value, { id: 'b', name: 'B' }];
        Scheduler.flushSync();
        expect(rows().map((row) => [row.getAttribute('role'), row.getAttribute('aria-selected'), row.tabIndex])).toEqual([['option', 'true', 0], ['option', 'false', -1]]);
        // Keyboard: ArrowDown moves to the new row, Space selects it.
        const key = (row, name) => { const event = new MockEvent('keydown'); event.key = name; row.dispatchEvent(event); };
        key(rows()[0], 'ArrowDown');
        expect(rows().map((row) => row.tabIndex)).toEqual([-1, 0]);
        key(rows()[1], ' ');
        expect(picked.value).toBe('b');
        expect(rows().map((row) => row.getAttribute('aria-selected'))).toEqual(['false', 'true']);
        // A write made elsewhere is reflected.
        picked.value = 'a';
        Scheduler.flushSync();
        expect(rows().map((row) => row.getAttribute('aria-selected'))).toEqual(['true', 'false']);
        teardown();
      });

      it('.navigationTitle sets the document title, follows a State and restores on unmount', () => {
        const previous = document.title;
        document.title = 'Before';
        try {
          const title = new State('Inbox');
          const { teardown } = mountInRoot(() => VStack(ModifierText('x')).navigationTitle(title));
          expect(document.title).toBe('Inbox');
          title.value = 'Inbox (3)';
          Scheduler.flushSync();
          expect(document.title).toBe('Inbox (3)');
          teardown();
          expect(document.title).toBe('Before');
          // Nested titles in one owner restore the page title, not an inner one.
          const nested = mountInRoot(() => VStack(ModifierText('x').navigationTitle('B')).navigationTitle('A'));
          expect(document.title).toBe('A');
          nested.teardown();
          expect(document.title).toBe('Before');
        } finally {
          document.title = previous;
        }
      });

      it('does not warn for reads inside untrack()', () => {
        const warnings = [];
        const originalWarn = console.warn;
        console.warn = (message) => warnings.push(String(message));
        try {
          const count = new State(3);
          mountInRoot(() => VStack(ModifierText(untrack(() => String(count.value))))).teardown();
          expect(warnings.filter((m) => m.includes('a State value was read')).length).toBe(0);
        } finally {
          console.warn = originalWarn;
        }
      });

      it('Text(state.value) stays a static snapshot', () => {
        const count = new State(1);
        const { root, teardown } = mountInRoot(() => VStack(ModifierText(count.value)));
        const text = root.children[0].children[0];
        count.value = 2;
        Scheduler.flushSync();
        expect(text.textContent).toBe('1');
        teardown();
      });

      it('binds a Text thunk in the branch Show switches to after mount', () => {
        const on = new State(false);
        const n = new State(1);
        const { wrapper, teardown } = mountInRoot(() =>
          VStack(Show(() => on.value, ModifierText(() => 'A' + n.value), ModifierText(() => 'B' + n.value)))
        );
        expect(wrapper().children[0].textContent).toBe('B1');

        on.value = true;
        Scheduler.flushSync();
        expect(wrapper().children[0].textContent).toBe('A1');

        n.value = 2;
        Scheduler.flushSync();
        expect(wrapper().children[0].textContent).toBe('A2');
        teardown();
      });

      it('stops thunk effects of the removed branch, in both directions and after unmount', () => {
        const on = new State(false);
        const n = new State(1);
        let aRuns = 0;
        let bRuns = 0;
        const { wrapper, teardown } = mountInRoot(() =>
          VStack(Show(
            () => on.value,
            ModifierText(() => { aRuns++; return 'A' + n.value; }),
            ModifierText(() => { bRuns++; return 'B' + n.value; })
          ))
        );

        // else → then: the else branch's thunk must not run again.
        on.value = true;
        Scheduler.flushSync();
        const bAfterSwitch = bRuns;
        n.value = 2;
        Scheduler.flushSync();
        expect(bRuns).toBe(bAfterSwitch);

        // then → else: the then branch's thunk must not run again.
        on.value = false;
        Scheduler.flushSync();
        expect(wrapper().children[0].textContent).toBe('B2');
        const aAfterSwitch = aRuns;
        n.value = 3;
        Scheduler.flushSync();
        expect(aRuns).toBe(aAfterSwitch);
        expect(wrapper().children[0].textContent).toBe('B3');

        // After unmount, no thunk runs at all.
        teardown();
        const totalRuns = aRuns + bRuns;
        n.value = 4;
        Scheduler.flushSync();
        expect(aRuns + bRuns).toBe(totalRuns);
      });

      it('installs reactive modifiers in a Show branch and disposes them with it', () => {
        const on = new State(false);
        const n = new State(0);
        const seen = [];
        const { teardown } = mountInRoot(() =>
          VStack(Show(() => on.value, ModifierText('watcher').onChange(() => n.value, (_, value) => seen.push(value))))
        );

        on.value = true;
        Scheduler.flushSync();
        n.value = 1;
        Scheduler.flushSync();
        expect(seen).toEqual([1]);

        on.value = false;
        Scheduler.flushSync();
        n.value = 2;
        Scheduler.flushSync();
        expect(seen).toEqual([1]);
        teardown();
      });

      it('binds Text thunks in For rows added after mount', () => {
        const items = new State([{ id: 'a' }]);
        const suffix = new State('1');
        const { wrapper, teardown } = mountInRoot(() =>
          VStack(For(() => items.value, (item) => ModifierText(() => item.id + suffix.value), (item) => item.id))
        );

        items.value = [{ id: 'a' }, { id: 'b' }];
        Scheduler.flushSync();
        suffix.value = '2';
        Scheduler.flushSync();
        const texts = wrapper().children.map((row) => row.textContent);
        expect(texts).toEqual(['a2', 'b2']);
        teardown();
      });

      // #51: tab bar follows the WAI-ARIA tabs pattern.
      it('TabView exposes tablist, tab and tabpanel roles that follow the selection', () => {
        const selection = new State(0);
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => TabView(selection, ModifierText('One'), ModifierText('Two'))).mount(root);
        const parts = root.children[0].children;
        const tabBar = parts.find((child) => child.dataset.tabviewPart === 'tabbar');
        const panel = parts.find((child) => child.dataset.tabviewPart === 'content');
        const [first, second] = tabBar.children;
        expect(tabBar.getAttribute('role')).toBe('tablist');
        expect(panel.getAttribute('role')).toBe('tabpanel');
        expect(first.getAttribute('role')).toBe('tab');
        expect(first.getAttribute('aria-selected')).toBe('true');
        expect(second.getAttribute('aria-selected')).toBe('false');
        expect(first.tabIndex).toBe(0);
        expect(second.tabIndex).toBe(-1);
        expect(first.getAttribute('aria-controls')).toBe(panel.id);
        expect(panel.getAttribute('aria-labelledby')).toBe(first.id);
        second.click();
        expect(second.getAttribute('aria-selected')).toBe('true');
        expect(first.getAttribute('aria-selected')).toBe('false');
        expect(second.tabIndex).toBe(0);
        expect(first.tabIndex).toBe(-1);
        expect(panel.getAttribute('aria-labelledby')).toBe(second.id);
        app.unmount();
        root.remove();
      });

      it('TabView keeps the first tab as the Tab stop when the selection matches no tab', () => {
        const selection = new State('missing');
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => TabView(selection, ModifierText('One'), ModifierText('Two'))).mount(root);
        const tabBar = root.children[0].children.find((child) => child.dataset.tabviewPart === 'tabbar');
        expect(tabBar.children.map((tab) => tab.tabIndex)).toEqual([0, -1]);
        expect(tabBar.children.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['false', 'false']);
        app.unmount();
        root.remove();
      });

      it('page-style TabView exposes its page dots as tabs controlling inert-when-hidden panels', () => {
        const selection = new State(1);
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => TabView(selection, ModifierText('One'), ModifierText('Two'), ModifierText('Three'))
          .tabViewStyle(TabViewStyle.page)).mount(root);
        const container = root.children[0];
        const pages = container.children[0].children;
        const indicator = container.children.find((child) => child.dataset.tabviewPart === 'pageindicator');
        const dots = indicator.children;
        expect(indicator.getAttribute('role')).toBe('tablist');
        expect(dots.map((dot) => dot.getAttribute('role'))).toEqual(['tab', 'tab', 'tab']);
        expect(dots[0].tagName).toBe('BUTTON');
        expect(dots[0].getAttribute('aria-label')).toBe('Page 1 of 3');
        expect(pages.map((page) => page.getAttribute('role'))).toEqual(['tabpanel', 'tabpanel', 'tabpanel']);
        expect(dots[1].getAttribute('aria-controls')).toBe(pages[1].id);
        expect(pages[1].getAttribute('aria-labelledby')).toBe(dots[1].id);
        expect(dots.map((dot) => dot.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
        expect(dots.map((dot) => dot.tabIndex)).toEqual([-1, 0, -1]);
        expect(pages.map((page) => Boolean(page.inert))).toEqual([true, false, true]);
        expect(pages[0].getAttribute('aria-hidden')).toBe('true');
        const key = (name) => { const event = new MockEvent('keydown'); event.key = name; indicator.dispatchEvent(event); return event; };
        expect(key('ArrowRight').defaultPrevented).toBe(true);
        expect(selection.value).toBe(2);
        expect(dots.map((dot) => dot.tabIndex)).toEqual([-1, -1, 0]);
        expect(pages.map((page) => Boolean(page.inert))).toEqual([true, true, false]);
        dots[0].click();
        expect(selection.value).toBe(0);
        expect(dots.map((dot) => dot.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
        app.unmount();
        root.remove();
      });

      it('a selectable List makes untagged rows disabled options, and a page TabView without dots has no tab roles', () => {
        const hiddenDots = TabView(new State(0), ModifierText('One'), ModifierText('Two'))
          .tabViewStyle(TabViewStyle.page, { indexDisplayMode: 'never' });
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => VStack(
          A11yList({ selection: new State('a').binding }, ModifierText('A').tag('a'), ModifierText('Header')),
          hiddenDots
        )).mount(root);
        const lists = [];
        const find = (node) => { if (node.dataset?.view === 'list') lists.push(node); (node.children || []).forEach(find); };
        find(root);
        const rows = lists[0].children;
        expect(rows.map((row) => row.getAttribute('role'))).toEqual(['option', 'option']);
        expect(rows[1].getAttribute('aria-disabled')).toBe('true');
        let pager = null;
        const findPager = (node) => { if (!pager && node.dataset?.style === 'page') pager = node; (node.children || []).forEach(findPager); };
        findPager(root);
        expect(pager.children.length).toBe(1);
        const pages = pager.children[0].children;
        expect(pages.map((page) => page.getAttribute('role'))).toEqual([null, null]);
        expect(pages.map((page) => page.getAttribute('aria-labelledby'))).toEqual([null, null]);
        expect(pages.map((page) => Boolean(page.inert))).toEqual([false, true]);
        app.unmount();
        root.remove();
      });

      it('TabView selects tabs by their .tag(_:) values', () => {
        const selection = new State('settings');
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => TabView(
          selection,
          ModifierText('Home screen').tag('home'),
          ModifierText('Settings screen').tag('settings')
        )).mount(root);
        const parts = root.children[0].children;
        const content = parts.find((child) => child.dataset.tabviewPart !== 'tabbar');
        const collect = (node, out = []) => { if (node._textContent) out.push(node._textContent); (node.children || []).forEach((c) => collect(c, out)); return out; };
        expect(collect(content).join(' ').includes('Settings screen')).toBe(true);
        const tabBar = parts.find((child) => child.dataset.tabviewPart === 'tabbar');
        tabBar.children[0].click();
        expect(selection.value).toBe('home');
        app.unmount();
        root.remove();
      });

      it('a menu Picker keeps a number tag as a number', () => {
        const count = new State(1);
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => Picker('Count', count.binding,
          ModifierText('One').tag(1),
          ModifierText('Two').tag(2))).mount(root);
        let select = null;
        const find = (node) => { if (!select && (node.tagName === 'SELECT' || node.tagName === 'select')) select = node; (node.children || []).forEach(find); };
        find(root);
        select.selectedIndex = 1;
        select.value = '2';
        select.dispatchEvent({ type: 'change', target: select });
        expect(count.value).toBe(2);
        app.unmount();
        root.remove();
      });

      it('disposes the previous tab\'s effects when TabView switches tabs and on unmount', () => {
        const selection = new State(0);
        const n = new State(0);
        const actions = [];
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => TabView(
          selection,
          VStack(ModifierText(() => 'T0:' + n.value).onChange(() => n.value, (_, value) => actions.push(value))),
          VStack(ModifierText('tab1'))
        )).mount(root);
        const tabBar = root.children[0].children.find((child) => child.dataset.tabviewPart === 'tabbar');

        for (const index of [1, 0, 1, 0]) tabBar.children[index].click();
        n.value = 1;
        Scheduler.flushSync();
        expect(actions).toEqual([1]);

        app.unmount();
        root.remove();
        n.value = 2;
        Scheduler.flushSync();
        expect(actions).toEqual([1]);
      });

      it('keeps GeometryReader content reactive and disposes it on unmount', () => {
        // Queue frames and run them after mount, like a browser does: the
        // content is then rendered outside any current owner.
        const previousRAF = globalThis.requestAnimationFrame;
        const frames = [];
        globalThis.requestAnimationFrame = (callback) => { frames.push(callback); return frames.length; };
        try {
          const n = new State(0);
          let runs = 0;
          const root = document.createElement('div');
          document.body.appendChild(root);
          const app = App(() => GeometryReader(() => ModifierText(() => { runs++; return 'g' + n.value; }))).mount(root);
          frames.splice(0).forEach((callback) => callback());
          const reader = root.children[0];

          n.value = 1;
          Scheduler.flushSync();
          expect(reader.children[0].textContent).toBe('g1');

          app.unmount();
          root.remove();
          const runsAtUnmount = runs;
          n.value = 2;
          Scheduler.flushSync();
          expect(runs).toBe(runsAtUnmount);
        } finally {
          globalThis.requestAnimationFrame = previousRAF;
        }
      });

      // #48 bridge: legacy containers render view descriptors.
      it('NavigationStack renders a descriptor root and pushed descriptor screens', () => {
        const count = new State(1);
        let stack;
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => (stack = NavigationStack(VStack(ModifierText('Home'), ModifierText(count))))).mount(root);
        // The test DOM's textContent does not include children, so collect it.
        const text = () => {
          const parts = [];
          const walk = (node) => { if (node._textContent) parts.push(node._textContent); (node.children || []).forEach(walk); };
          walk(root);
          return parts.join(' ');
        };
        expect(text().includes('Home')).toBe(true);
        expect(text().includes('1')).toBe(true);
        count.value = 2;
        Scheduler.flushSync();
        expect(text().includes('2')).toBe(true);
        stack.push(() => ModifierText('Detail'), '', false);
        expect(text().includes('Detail')).toBe(true);
        app.unmount();
        root.remove();
      });

      // #51: NavigationLink is a native, keyboard-operable element.
      it('NavigationLink renders a button, or an anchor when it has a URL, and navigates on click', () => {
        let stack;
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => (stack = NavigationStack(VStack(
          NavigationLink('Details', () => ModifierText('Detail')),
          NavigationLink('Profile', () => ModifierText('Profile screen'), { url: '/profile' })
        ), { transitionStyle: 'none' }))).mount(root);
        const links = [];
        const walk = (node) => { if (node.dataset?.view === 'NavigationLink') links.push(node); (node.children || []).forEach(walk); };
        walk(root);
        const [button, anchor] = links;
        expect(button.tagName).toBe('BUTTON');
        expect(button.getAttribute('type')).toBe('button');
        // The button keeps the old <div>'s unstyled look and flex sizing.
        expect(button.style.width || '').toBe('');
        expect(button.style.display).toBe('block');
        expect(button.style.background).toBe('none');
        expect(button.style.textAlign).toBe('inherit');
        expect(anchor.tagName).toBe('A');
        expect(anchor.getAttribute('href')).toBe('/profile');
        // A modified click on the anchor is left to the browser (new tab).
        const modified = new MockEvent('click');
        modified.metaKey = true;
        anchor.dispatchEvent(modified);
        expect(modified.defaultPrevented).toBe(false);
        expect(stack.depth).toBe(0);
        const middle = new MockEvent('click');
        middle.button = 1;
        anchor.dispatchEvent(middle);
        expect(middle.defaultPrevented).toBe(false);
        expect(stack.depth).toBe(0);
        // A plain click navigates in place instead of loading the URL.
        const plain = new MockEvent('click');
        anchor.dispatchEvent(plain);
        expect(plain.defaultPrevented).toBe(true);
        expect(stack.depth).toBe(1);
        stack.pop(false);
        button.click();
        expect(stack.depth).toBe(1);
        app.unmount();
        root.remove();
      });

      // #51: the segmented Picker is a WAI-ARIA radio group.
      it('segmented Picker is a radiogroup with aria-checked, roving tabindex and arrow keys', () => {
        const flavor = new State('vanilla');
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => Picker('Flavor', flavor.binding,
          ModifierText('Chocolate').tag('chocolate'),
          ModifierText('Vanilla').tag('vanilla'),
          ModifierText('Mint').tag('mint')).pickerStyle(PickerStyle.segmented)).mount(root);
        let group = null;
        const find = (node) => { if (!group && node.dataset?.style === 'segmented') group = node; (node.children || []).forEach(find); };
        find(root);
        const radios = group.children;
        const checked = () => radios.map((radio) => radio.getAttribute('aria-checked'));
        const tabStops = () => radios.map((radio) => radio.tabIndex);
        const key = (radio, name) => { const event = new MockEvent('keydown'); event.key = name; radio.dispatchEvent(event); return event; };
        expect(group.getAttribute('role')).toBe('radiogroup');
        expect(group.getAttribute('aria-label')).toBe('Flavor');
        expect(radios.map((radio) => radio.getAttribute('role'))).toEqual(['radio', 'radio', 'radio']);
        expect(radios[0].getAttribute('type')).toBe('button');
        expect(checked()).toEqual(['false', 'true', 'false']);
        expect(tabStops()).toEqual([-1, 0, -1]);
        expect(key(radios[1], 'ArrowRight').defaultPrevented).toBe(true);
        expect(flavor.value).toBe('mint');
        expect(checked()).toEqual(['false', 'false', 'true']);
        expect(tabStops()).toEqual([-1, -1, 0]);
        key(radios[2], 'ArrowRight');
        expect(flavor.value).toBe('chocolate');
        key(radios[0], 'ArrowLeft');
        expect(flavor.value).toBe('mint');
        key(radios[2], 'Home');
        expect(flavor.value).toBe('chocolate');
        key(radios[0], 'End');
        expect(flavor.value).toBe('mint');
        radios[1].click();
        expect(flavor.value).toBe('vanilla');
        expect(checked()).toEqual(['false', 'true', 'false']);
        // Colors come from theme tokens, not hard-coded light values.
        expect(group.style.backgroundColor.includes('var(--color-fill-tertiary')).toBe(true);
        expect(radios[1].style.backgroundColor.includes('var(--color-segmented-selected')).toBe(true);
        expect(radios[0].style.color.includes('var(--color-primary')).toBe(true);
        app.unmount();
        root.remove();
      });

      it('segmented Picker keeps one tab stop when the selection matches no segment', () => {
        const flavor = new State('none');
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => Picker(flavor.binding,
          ModifierText('A').tag('a'),
          ModifierText('B').tag('b')).pickerStyle(PickerStyle.segmented)).mount(root);
        let group = null;
        const find = (node) => { if (!group && node.dataset?.style === 'segmented') group = node; (node.children || []).forEach(find); };
        find(root);
        expect(group.children.map((radio) => radio.tabIndex)).toEqual([0, -1]);
        expect(group.children.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'false']);
        app.unmount();
        root.remove();
      });

      // #51: a selectable List is a listbox with aria-selected, arrows and Space.
      it('selectable List is a listbox: aria-selected, roving tabindex, arrow keys and Space', () => {
        const selected = new State(2);
        const items = [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }, { id: 3, name: 'Three' }];
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => A11yList(items, { selection: selected.binding }, (item) => ModifierText(item.name))).mount(root);
        let list = null;
        const find = (node) => { if (!list && node.dataset?.view === 'list') list = node; (node.children || []).forEach(find); };
        find(root);
        const rows = list.children;
        const key = (row, name) => { const event = new MockEvent('keydown'); event.key = name; row.dispatchEvent(event); return event; };
        const ariaSelected = () => rows.map((row) => row.getAttribute('aria-selected'));
        expect(list.getAttribute('role')).toBe('listbox');
        expect(rows.map((row) => row.getAttribute('role'))).toEqual(['option', 'option', 'option']);
        expect(ariaSelected()).toEqual(['false', 'true', 'false']);
        expect(rows.map((row) => row.tabIndex)).toEqual([-1, 0, -1]);
        // Arrows move focus only; Space selects the focused row.
        expect(key(rows[1], 'ArrowDown').defaultPrevented).toBe(true);
        expect(rows.map((row) => row.tabIndex)).toEqual([-1, -1, 0]);
        expect(selected.value).toBe(2);
        expect(key(rows[2], ' ').defaultPrevented).toBe(true);
        expect(selected.value).toBe(3);
        expect(ariaSelected()).toEqual(['false', 'false', 'true']);
        key(rows[2], 'Home');
        expect(rows.map((row) => row.tabIndex)).toEqual([0, -1, -1]);
        key(rows[0], 'ArrowUp');
        expect(rows.map((row) => row.tabIndex)).toEqual([0, -1, -1]);
        key(rows[0], 'End');
        expect(rows.map((row) => row.tabIndex)).toEqual([-1, -1, 0]);
        rows[0].click();
        expect(selected.value).toBe(1);
        expect(ariaSelected()).toEqual(['true', 'false', 'false']);
        app.unmount();
        root.remove();
      });

      it('List selects tagged children, toggles a Set selection and stays a list without selection', () => {
        const picked = new State(new Set(['b']));
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => VStack(
          A11yList({ selection: picked.binding }, ModifierText('A').tag('a'), ModifierText('B').tag('b')),
          A11yList(ModifierText('Plain'))
        )).mount(root);
        const lists = [];
        const find = (node) => { if (node.dataset?.view === 'list') lists.push(node); (node.children || []).forEach(find); };
        find(root);
        const [multi, plain] = lists;
        expect(multi.getAttribute('role')).toBe('listbox');
        expect(multi.getAttribute('aria-multiselectable')).toBe('true');
        expect(multi.children.map((row) => row.getAttribute('aria-selected'))).toEqual(['false', 'true']);
        multi.children[0].click();
        expect([...picked.value].sort()).toEqual(['a', 'b']);
        const event = new MockEvent('keydown'); event.key = ' ';
        multi.children[1].dispatchEvent(event);
        expect([...picked.value]).toEqual(['a']);
        expect(multi.children.map((row) => row.getAttribute('aria-selected'))).toEqual(['true', 'false']);
        // Keys typed in a control inside a row are left to that control.
        const inner = new MockEvent('keydown', { target: { tagName: 'INPUT' } }); inner.key = ' ';
        multi.children[0].dispatchEvent(inner);
        expect(inner.defaultPrevented).toBe(false);
        expect([...picked.value]).toEqual(['a']);
        expect(plain.getAttribute('role')).toBe('list');
        expect(plain.children[0].getAttribute('role')).toBe('listitem');
        expect(plain.children[0].getAttribute('aria-selected')).toBe(null);
        app.unmount();
        root.remove();
      });

      it('NavigationLink drops javascript:, data: and other unsafe URLs', () => {
        const warnings = [];
        const originalWarn = console.warn;
        console.warn = (message) => warnings.push(String(message));
        try {
          const root = document.createElement('div');
          document.body.appendChild(root);
          const app = App(() => NavigationStack(VStack(
            NavigationLink('A', () => ModifierText('a'), { url: 'javascript:alert(1)' }),
            NavigationLink('B', () => ModifierText('b'), { url: ' JaVa\tScRiPt:alert(1)' }),
            NavigationLink('C', () => ModifierText('c'), { url: 'data:text/html,<script>x</script>' }),
            NavigationLink('D', () => ModifierText('d'), { url: '/profile?id=1#top' }),
            NavigationLink('E', () => ModifierText('e'), { url: 'https://example.org/' }),
            NavigationLink('F', () => ModifierText('f'), { url: 'mailto:a@example.org' })
          ), { transitionStyle: 'none' })).mount(root);
          const links = [];
          const walk = (node) => { if (node.dataset?.view === 'NavigationLink') links.push(node); (node.children || []).forEach(walk); };
          walk(root);
          expect(links.map((link) => link.tagName)).toEqual(['BUTTON', 'BUTTON', 'BUTTON', 'A', 'A', 'A']);
          expect(links.slice(0, 3).map((link) => link.getAttribute('href'))).toEqual([null, null, null]);
          expect(links[3].getAttribute('href')).toBe('/profile?id=1#top');
          expect(warnings.filter((m) => m.includes('NavigationLink ignored')).length).toBe(3);
          app.unmount();
          root.remove();
        } finally {
          console.warn = originalWarn;
        }
      });

      it('Picker keeps Text options tagged with .tag(_:)', () => {
        const flavor = new State('vanilla');
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => Picker('Flavor', flavor.binding,
          ModifierText('Chocolate').tag('chocolate'),
          ModifierText('Vanilla').tag('vanilla'))).mount(root);
        const options = [];
        const walk = (node) => { if (node.tagName === 'OPTION' || node.tagName === 'option') options.push(node); (node.children || []).forEach(walk); };
        walk(root);
        expect(options.map((option) => option.value)).toEqual(['chocolate', 'vanilla']);
        expect(options.map((option) => option.textContent)).toEqual(['Chocolate', 'Vanilla']);
        expect(options[1].selected).toBe(true);
        app.unmount();
        root.remove();
      });

      it('owns the effects of screens NavigationStack pushes and pops', () => {
        const n = new State(0);
        const actions = [];
        const detail = () => Group(
          ModifierText(() => 'd' + n.value).onChange(() => n.value, (_, value) => actions.push(value))
        );
        let stack;
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => (stack = NavigationStack(Group(ModifierText('root'))))).mount(root);

        stack.push(detail(), '', false);
        stack.pop(false);
        stack.push(detail(), '', false);
        n.value = 1;
        Scheduler.flushSync();
        expect(actions).toEqual([1]);

        app.unmount();
        root.remove();
        n.value = 2;
        Scheduler.flushSync();
        expect(actions).toEqual([1]);
      });

      it('does not leak when a slot-based container is itself rendered outside an owner', () => {
        const n = new State(0);
        const actions = [];
        const reactive = (tag) => VStack(
          ModifierText(() => tag + n.value).onChange(() => n.value, (_, value) => actions.push(tag + value))
        );
        const previousWarn = console.warn;
        console.warn = () => {};
        try {
          // Rendered from a callback with no owner (as NavigationSplitView does
          // for its detail): content stays static, no effects are created.
          render(TabView(new State(0), reactive('B'), VStack(ModifierText('y'))));
          n.value = 1;
          Scheduler.flushSync();
          expect(actions).toEqual([]);

          // A mounted NavigationStack rendered again from outside any owner:
          // nothing keeps firing after the app unmounts.
          let stack;
          const root = document.createElement('div');
          document.body.appendChild(root);
          const app = App(() => (stack = NavigationStack(Group(reactive('C'))))).mount(root);
          render(stack);
          app.unmount();
          root.remove();
          actions.length = 0;
          n.value = 2;
          Scheduler.flushSync();
          expect(actions).toEqual([]);
        } finally {
          console.warn = previousWarn;
        }
      });

      it('leaves reactive content static, instead of leaking effects, when rendered outside an owner', () => {
        const n = new State(1);
        let runs = 0;
        const previousWarn = console.warn;
        console.warn = () => {};
        try {
          const element = render(ModifierText(() => { runs++; return 'v' + n.value; }));
          expect(element.textContent).toBe('v1');
          const runsAfterRender = runs;
          n.value = 2;
          Scheduler.flushSync();
          expect(runs).toBe(runsAfterRender);
          expect(element.textContent).toBe('v1');
        } finally {
          console.warn = previousWarn;
        }
      });
    });

    // Test Signal core (Phase 1 — internal reactive primitives)
    const Signal = await import('./src/Data/Signal.js');

    // Invariant I3 (#46): releasing an element releases everything keyed on it
    // (delegated handlers, lifecycle callbacks), so a pooled element that is
    // reused never carries the previous view's behavior.
    const ElementPool = await import('./src/Core/ElementPool.js');
    const Lifecycle = await import('./src/Core/LifecycleObserver.js');
    const Delegate = await import('./src/Core/EventDelegate.js');
    describe('Element pool release cleanup (#46)', () => {
      const withLifecycleStub = (fn) => {
        const previous = globalThis.MutationObserver;
        globalThis.MutationObserver = class { observe() {} disconnect() {} };
        try {
          fn();
        } finally {
          Lifecycle.flushLifecycleCallbacks();
          globalThis.MutationObserver = previous;
        }
      };
      const attachedRoot = () => {
        const root = document.createElement('div');
        document.body.appendChild(root);
        return root;
      };

      it('releases delegated handlers, so a reused button does not fire the previous action', () => {
        ElementPool.clearPools();
        const actions = [];
        const root = attachedRoot();
        const app = App(() => Button('Old', () => actions.push('old'))).mount(root);
        const oldButton = root.children[0];
        app.unmount();
        root.remove();

        const reused = ElementPool.acquireElement('button');
        expect(reused).toBe(oldButton);
        const other = attachedRoot();
        Delegate.initDelegation(other);
        other.appendChild(reused);
        reused.click();
        expect(actions).toEqual([]);
        Delegate.teardownDelegation(other);
        other.remove();
      });

      it('does not fire a released element\'s onAppear on the view that reuses it', () => {
        withLifecycleStub(() => {
          ElementPool.clearPools();
          let appeared = 0;
          const detached = document.createElement('div');
          const app = App(() => ModifierText('never attached').onAppear(() => { appeared++; })).mount(detached);
          const oldText = detached.children[0];
          app.unmount();

          const reused = ElementPool.acquireElement('span');
          expect(reused).toBe(oldText);
          const root = attachedRoot();
          root.appendChild(reused);
          Lifecycle.flushLifecycleCallbacks();
          expect(appeared).toBe(0);
          root.remove();
        });
      });

      it('fires onDisappear once when released, even if the element is reused at once', () => {
        withLifecycleStub(() => {
          ElementPool.clearPools();
          let disappeared = 0;
          const root = attachedRoot();
          const app = App(() => ModifierText('leaving').onDisappear(() => { disappeared++; })).mount(root);
          const oldText = root.children[0];
          Lifecycle.flushLifecycleCallbacks();
          app.unmount();
          root.remove();

          // Reused and attached before the lifecycle flush runs.
          const reused = ElementPool.acquireElement('span');
          expect(reused).toBe(oldText);
          const other = attachedRoot();
          other.appendChild(reused);
          Lifecycle.flushLifecycleCallbacks();
          expect(disappeared).toBe(1);

          other.remove();
          Lifecycle.flushLifecycleCallbacks();
          expect(disappeared).toBe(1);
        });
      });

      it('drops onAppear of content disposed before it ever appeared', () => {
        withLifecycleStub(() => {
          const baseline = Lifecycle.getLifecycleStats().pendingAppear;
          const dispose = Signal.createRoot((d) => {
            render(ModifierText('never shown').onAppear(() => {}));
            return d;
          });
          expect(Lifecycle.getLifecycleStats().pendingAppear).toBe(baseline + 1);
          dispose();
          expect(Lifecycle.getLifecycleStats().pendingAppear).toBe(baseline);
        });
      });

      it('returns lifecycle maps to baseline after mounting and unmounting 1,000 rows', () => {
        withLifecycleStub(() => {
          const before = Lifecycle.getLifecycleStats();
          const rows = Array.from({ length: 1000 }, (_, i) => ({ id: i }));
          const detached = document.createElement('div');
          const app = App(() => VStack(For(
            () => rows,
            (row) => ModifierText('row ' + row.id).onAppear(() => {}).onDisappear(() => {}),
            (row) => row.id
          ))).mount(detached);
          app.unmount();
          Lifecycle.flushLifecycleCallbacks();
          const after = Lifecycle.getLifecycleStats();
          expect(after.pendingAppear).toBe(before.pendingAppear);
          expect(after.pendingDisappear).toBe(before.pendingDisappear);
        });
      });

      it('releases replaced TabView content to the pool without its handlers', () => {
        ElementPool.clearPools();
        const actions = [];
        const root = attachedRoot();
        const app = App(() => TabView(
          new State(0),
          VStack(Button('In tab 0', () => actions.push('tab0'))),
          VStack(ModifierText('tab 1'))
        )).mount(root);
        const tabView = root.children[0];
        const content = tabView.children.find((child) => child.dataset.tabviewPart === 'content');
        const tabBar = tabView.children.find((child) => child.dataset.tabviewPart === 'tabbar');
        const oldButton = content.children[0].children[0];
        tabBar.children[1].click();

        const reused = ElementPool.acquireElement('button');
        expect(reused).toBe(oldButton);
        const other = attachedRoot();
        Delegate.initDelegation(other);
        other.appendChild(reused);
        reused.click();
        expect(actions).toEqual([]);
        Delegate.teardownDelegation(other);
        other.remove();
        app.unmount();
        root.remove();
      });

      const findTag = (element, tag) => element.tagName === tag
        ? element
        : element.children.map((child) => findTag(child, tag)).find(Boolean);

      it('does not pool legacy elements that carry their own listeners', () => {
        // Stepper is a legacy View: its buttons get listeners through
        // addEventListener, which release cannot remove. Switching tabs must
        // not hand those buttons to the next tab's Button.
        ElementPool.clearPools();
        const count = new State(0);
        const actions = [];
        const root = attachedRoot();
        const app = App(() => TabView(
          new State(0),
          Stepper('Count', count),
          VStack(Button('Tab 1 action', () => actions.push('tab1')))
        )).mount(root);
        const tabView = root.children[0];
        const content = tabView.children.find((child) => child.dataset.tabviewPart === 'content');
        const tabBar = tabView.children.find((child) => child.dataset.tabviewPart === 'tabbar');
        tabBar.children[1].click();

        findTag(content, 'BUTTON').click();
        expect(actions).toEqual(['tab1']);
        expect(count.value).toBe(0);
        app.unmount();
        root.remove();
      });

      it('releases a popped NavigationStack screen to the pool without its handlers', () => {
        ElementPool.clearPools();
        const actions = [];
        let stack;
        const root = attachedRoot();
        const app = App(() => (stack = NavigationStack(Group(ModifierText('root'))))).mount(root);
        stack.push(Group(Button('Save', () => actions.push('save'))), '', false);
        const saveButton = findTag(root, 'BUTTON');
        stack.pop(false);

        const reused = ElementPool.acquireElement('button');
        expect(reused).toBe(saveButton);
        const other = attachedRoot();
        Delegate.initDelegation(other);
        other.appendChild(reused);
        reused.click();
        expect(actions).toEqual([]);
        Delegate.teardownDelegation(other);
        other.remove();
        app.unmount();
        root.remove();
      });

      it('releases replaced GeometryReader content to the pool without its handlers', () => {
        const previousRAF = globalThis.requestAnimationFrame;
        const previousRO = globalThis.ResizeObserver;
        const frames = [];
        const resizeCallbacks = [];
        globalThis.requestAnimationFrame = (callback) => { frames.push(callback); return frames.length; };
        globalThis.ResizeObserver = class {
          constructor(callback) { resizeCallbacks.push(callback); }
          observe() {}
          disconnect() {}
        };
        try {
          ElementPool.clearPools();
          const actions = [];
          let renders = 0;
          const root = attachedRoot();
          const app = App(() => GeometryReader(() => {
            const id = ++renders;
            return Button('Render ' + id, () => actions.push(id));
          })).mount(root);
          frames.splice(0).forEach((callback) => callback());
          const firstButton = findTag(root, 'BUTTON');

          // A resize re-renders the content. The previous button is released
          // and the new content takes it back from the pool, without the old
          // handler.
          resizeCallbacks[0]();
          const secondButton = findTag(root, 'BUTTON');
          expect(secondButton === firstButton).toBe(true);
          secondButton.click();
          expect(actions).toEqual([2]);
          app.unmount();
          root.remove();
        } finally {
          globalThis.requestAnimationFrame = previousRAF;
          globalThis.ResizeObserver = previousRO;
        }
      });
    });

    // Invariant I4 (#45): the scheduler isolates each callback. An error is
    // reported, and every other queued callback still runs; no lane drops work.
    describe('Scheduler error isolation and lanes (#45)', () => {
      const withConsoleErrorSpy = (fn) => {
        const previous = console.error;
        const errors = [];
        console.error = (...args) => errors.push(args);
        try {
          fn(errors);
        } finally {
          console.error = previous;
        }
      };

      // Stub requestAnimationFrame / requestIdleCallback with manual queues.
      // `finally` always drains them so a failing test cannot leave the
      // scheduler's rAF/idle flags stuck for the tests that follow.
      const withLaneStubs = (fn) => {
        const previousRAF = globalThis.requestAnimationFrame;
        const previousIdle = globalThis.requestIdleCallback;
        const frames = [];
        const idles = [];
        const plenty = { timeRemaining: () => 50, didTimeout: false };
        globalThis.requestAnimationFrame = (callback) => { frames.push(callback); return frames.length; };
        globalThis.requestIdleCallback = (callback) => { idles.push(callback); return idles.length; };
        const previousError = console.error;
        try {
          fn({ frames, idles, plenty });
        } finally {
          console.error = () => {};
          for (let i = 0; i < 100 && (frames.length > 0 || idles.length > 0); i++) {
            try { if (frames.length > 0) frames.shift()(); } catch (_) { /* draining only */ }
            try { if (idles.length > 0) idles.shift()(plenty); } catch (_) { /* draining only */ }
          }
          console.error = previousError;
          globalThis.requestAnimationFrame = previousRAF;
          globalThis.requestIdleCallback = previousIdle;
        }
      };

      it('runs the rest of a flush when one callback throws', () => {
        withConsoleErrorSpy((errors) => {
          let ran = false;
          Scheduler.scheduleWork(() => { throw new Error('boom'); });
          Scheduler.scheduleWork(() => { ran = true; });
          Scheduler.flushSync();
          expect(ran).toBe(true);
          expect(errors).toHaveLength(1);
        });
      });

      it('is not left mid-flush after a callback throws', () => {
        withConsoleErrorSpy(() => {
          Scheduler.scheduleWork(() => { throw new Error('first'); });
          Scheduler.flushSync();
          expect(Scheduler.isFlushing()).toBe(false);
          let ran = false;
          Scheduler.scheduleWork(() => { ran = true; });
          Scheduler.flushSync();
          expect(ran).toBe(true);
        });
      });

      it('isolates errors in Sync lane work, inside and outside a batch', () => {
        withConsoleErrorSpy((errors) => {
          const ran = [];
          Scheduler.batch(() => {
            Scheduler.scheduleWork(() => { throw new Error('sync in batch'); }, Scheduler.SyncLane);
            Scheduler.scheduleWork(() => ran.push('batched'), Scheduler.SyncLane);
          });
          Scheduler.scheduleWork(() => { throw new Error('sync immediate'); }, Scheduler.SyncLane);
          Scheduler.scheduleWork(() => ran.push('immediate'), Scheduler.SyncLane);
          expect(ran).toEqual(['batched', 'immediate']);
          expect(errors).toHaveLength(2);
          expect(String(errors[0][0])).toContain('sync');
        });
      });

      it('isolates errors in Idle lane work', () => {
        withLaneStubs(({ frames, idles, plenty }) => {
          withConsoleErrorSpy((errors) => {
            const ran = [];
            Scheduler.scheduleWork(() => { throw new Error('idle failed'); }, Scheduler.IdleLane);
            Scheduler.scheduleWork(() => ran.push('after'), Scheduler.IdleLane);
            for (let i = 0; i < 5 && idles.length > 0; i++) idles.shift()(plenty);
            expect(ran).toEqual(['after']);
            expect(errors).toHaveLength(1);
          });
        });
      });

      it('isolates errors in queued DOM writes', () => {
        withLaneStubs(({ frames, idles, plenty }) => {
          withConsoleErrorSpy((errors) => {
            let ran = false;
            Scheduler.enqueueDOMWrite(() => { throw new Error('write failed'); });
            Scheduler.enqueueDOMWrite(() => { ran = true; });
            for (let i = 0; i < 5 && frames.length > 0; i++) frames.shift()();
            expect(ran).toBe(true);
            expect(errors).toHaveLength(1);
          });
        });
      });

      it('does not starve re-queued Transition work behind work rescheduled every frame', () => {
        withLaneStubs(({ frames, idles, plenty }) => {
          const ran = [];
          let slowRuns = 0;
          const slow = () => {
            const start = performance.now();
            while (performance.now() - start < 10) { /* exceed the 8 ms budget */ }
            ran.push('slow');
            if (++slowRuns < 5) Scheduler.scheduleWork(slow, Scheduler.TransitionLane);
          };
          Scheduler.scheduleWork(slow, Scheduler.TransitionLane);
          Scheduler.scheduleWork(() => ran.push('cheap'), Scheduler.TransitionLane);

          // Two frames are enough for the cheap callback when the queue is FIFO.
          for (let i = 0; i < 2 && frames.length > 0; i++) frames.shift()();
          expect(ran.includes('cheap')).toBe(true);
          while (frames.length > 0) frames.shift()();
        });
      });

      it('moves re-queued work back to its lane if it was rescheduled at lower priority', () => {
        withLaneStubs(({ frames, idles, plenty }) => {
          const ran = [];
          const later = () => ran.push('later');
          Scheduler.scheduleWork(() => {
            Scheduler.scheduleWork(later, Scheduler.IdleLane);
            const start = performance.now();
            while (performance.now() - start < 10) { /* exceed the 8 ms budget */ }
          }, Scheduler.TransitionLane);
          Scheduler.scheduleWork(later, Scheduler.TransitionLane);

          // Run animation frames only: `later` must not wait for an idle period.
          for (let i = 0; i < 3 && frames.length > 0; i++) frames.shift()();
          expect(ran).toEqual(['later']);
          while (idles.length > 0) idles.shift()(plenty);
          expect(ran).toEqual(['later']);
        });
      });

      it('updates other effects when one effect throws on a signal write', () => {
        withConsoleErrorSpy((errors) => {
          const [count, setCount] = Signal.createSignal(0);
          let seen = null;
          const disposeThrowing = Signal.createEffect(() => {
            if (count() > 0) throw new Error('effect failed');
          });
          const disposeObserver = Signal.createEffect(() => { seen = count(); });
          setCount(1);
          Scheduler.flushSync();
          expect(seen).toBe(1);
          expect(errors).toHaveLength(1);
          disposeThrowing();
          disposeObserver();
        });
      });

      it('runs post-flush callbacks after a callback throws', () => {
        withConsoleErrorSpy(() => {
          let postRan = false;
          Scheduler.scheduleWork(() => { throw new Error('boom'); });
          Scheduler.schedulePostFlush(() => { postRan = true; });
          Scheduler.flushSync();
          expect(postRan).toBe(true);
        });
      });

      it('re-queues Transition lane work that exceeds the frame budget', () => {
        withLaneStubs(({ frames, idles, plenty }) => {
          const ran = [];
          Scheduler.scheduleWork(() => {
            const start = performance.now();
            while (performance.now() - start < 12) { /* exceed the 8 ms budget */ }
            ran.push('slow');
          }, Scheduler.TransitionLane);
          Scheduler.scheduleWork(() => ran.push('next'), Scheduler.TransitionLane);

          for (let i = 0; i < 5 && frames.length > 0; i++) frames.shift()();
          expect(ran).toEqual(['slow', 'next']);
        });
      });

      it('re-queues Idle lane work that exceeds the idle deadline', () => {
        withLaneStubs(({ frames, idles, plenty }) => {
          const ran = [];
          Scheduler.scheduleWork(() => ran.push('first'), Scheduler.IdleLane);
          Scheduler.scheduleWork(() => ran.push('second'), Scheduler.IdleLane);

          const exhausted = { timeRemaining: () => 0, didTimeout: false };
          for (let i = 0; i < 5 && idles.length > 0; i++) idles.shift()(exhausted);
          expect(ran).toEqual(['first', 'second']);
        });
      });

      it('isolates errors in Transition lane work', () => {
        withLaneStubs(({ frames, idles, plenty }) => {
          withConsoleErrorSpy((errors) => {
            let ran = false;
            Scheduler.scheduleWork(() => { throw new Error('transition failed'); }, Scheduler.TransitionLane);
            Scheduler.scheduleWork(() => { ran = true; }, Scheduler.TransitionLane);
            for (let i = 0; i < 5 && frames.length > 0; i++) frames.shift()();
            expect(ran).toBe(true);
            expect(errors).toHaveLength(1);
          });
        });
      });
    });

    console.log('\n📦 Element pool release cleanup, timers (#46)');
    await itAsync('leaves a remounted view alone when NavigationStack\'s animation timer fires after unmount', async () => {
      const previousRAF = globalThis.requestAnimationFrame;
      globalThis.requestAnimationFrame = (callback) => setTimeout(callback, 0);
      try {
        ElementPool.clearPools();
        let stack;
        const first = document.createElement('div');
        document.body.appendChild(first);
        const app = App(() => (stack = NavigationStack(Group(ModifierText('root')), { transitionDuration: 10 }))).mount(first);
        stack.push(Group(ModifierText('detail')), '', true);
        app.unmount();
        first.remove();

        // The new view reuses the stack's pooled elements before the timer fires.
        const second = document.createElement('div');
        document.body.appendChild(second);
        const next = App(() => VStack(VStack(VStack(ModifierText('new'))))).mount(second);
        const depth = (element) => (element.children[0] ? 1 + depth(element.children[0]) : 0);
        const before = depth(second);
        await new Promise((resolve) => setTimeout(resolve, 40));
        expect(depth(second)).toBe(before);
        next.unmount();
        second.remove();
      } finally {
        globalThis.requestAnimationFrame = previousRAF;
      }
    });

    // #57: a mutation batch is processed by walking only the subtrees it added
    // or removed, not by checking every registered element.
    console.log('\n📦 LifecycleObserver processes only mutated subtrees (#57)');
    {
      const microtask = () => new Promise((resolve) => queueMicrotask(resolve));
      // Installs a MutationObserver that the test drives by hand, and records
      // every element passed to document.contains.
      const withObserver = async (fn) => {
        const previousObserver = globalThis.MutationObserver;
        const originalContains = document.contains;
        const observers = [];
        const checked = [];
        globalThis.MutationObserver = class {
          constructor(callback) { this.callback = callback; observers.push(this); }
          observe() {}
          disconnect() { this.disconnected = true; }
        };
        document.contains = function (element) {
          checked.push(element);
          return originalContains.call(this, element);
        };
        const registered = [];
        const context = {
          checked,
          track(element) { registered.push(element); return element; },
          async deliver(record) {
            const active = observers.filter((observer) => !observer.disconnected).pop();
            if (!active) throw new Error('No active MutationObserver');
            active.callback([{ addedNodes: [], removedNodes: [], ...record }]);
            await microtask();
          },
        };
        try {
          await fn(context);
        } finally {
          for (const element of registered) Lifecycle.removeCallbacks(element);
          Lifecycle.flushLifecycleCallbacks();
          document.contains = originalContains;
          globalThis.MutationObserver = previousObserver;
        }
      };
      // A long list: `count` attached rows with onDisappear, and `count`
      // detached rows still waiting for onAppear.
      const longList = async (context, count, log) => {
        const list = document.createElement('div');
        document.body.appendChild(list);
        const rows = [];
        for (let i = 0; i < count; i++) {
          const row = context.track(document.createElement('div'));
          list.appendChild(row);
          Lifecycle.onDisappear(row, () => log.push('disappear ' + i));
          rows.push(row);
          const waiting = context.track(document.createElement('div'));
          Lifecycle.onAppear(waiting, () => log.push('appear ' + i));
        }
        await microtask();
        return { list, rows };
      };

      await itAsync('an added subtree does not check registered elements outside it', async () => {
        await withObserver(async (context) => {
          const log = [];
          const { list } = await longList(context, 50, log);
          const other = document.createElement('div');
          const inner = document.createElement('div');
          const target = context.track(document.createElement('span'));
          inner.appendChild(target);
          other.appendChild(inner);
          Lifecycle.onAppear(target, () => log.push('target appeared'));
          await microtask();

          context.checked.length = 0;
          document.body.appendChild(other);
          await context.deliver({ addedNodes: [other] });
          expect(log).toEqual(['target appeared']);
          expect(context.checked.every((element) => element === other)).toBe(true);

          other.remove();
          list.remove();
        });
      });

      await itAsync('a removed subtree does not check registered elements outside it', async () => {
        await withObserver(async (context) => {
          const log = [];
          const { list, rows } = await longList(context, 50, log);

          context.checked.length = 0;
          const removed = rows[7];
          removed.remove();
          await context.deliver({ removedNodes: [removed] });
          expect(log).toEqual(['disappear 7']);
          expect(context.checked.every((element) => element === removed)).toBe(true);

          list.remove();
        });
      });

      await itAsync('fires for registered descendants of an added or removed ancestor', async () => {
        await withObserver(async (context) => {
          const log = [];
          const { list } = await longList(context, 20, log);
          const section = document.createElement('div');
          const group = document.createElement('div');
          const leaf = context.track(document.createElement('span'));
          group.appendChild(leaf);
          section.appendChild(group);
          Lifecycle.onAppear(leaf, () => log.push('leaf appeared'));
          Lifecycle.onDisappear(leaf, () => log.push('leaf disappeared'));
          await microtask();

          document.body.appendChild(section);
          await context.deliver({ addedNodes: [section] });
          expect(log).toEqual(['leaf appeared']);

          section.remove();
          await context.deliver({ removedNodes: [section] });
          expect(log).toEqual(['leaf appeared', 'leaf disappeared']);

          // Each fires once.
          await context.deliver({ addedNodes: [section], removedNodes: [section] });
          expect(log).toHaveLength(2);
          list.remove();
        });
      });

      await itAsync('does not fire onDisappear for a subtree moved within the document', async () => {
        await withObserver(async (context) => {
          const log = [];
          const { list, rows } = await longList(context, 20, log);
          const elsewhere = document.createElement('div');
          document.body.appendChild(elsewhere);

          const moved = rows[3];
          moved.remove();
          elsewhere.appendChild(moved);
          await context.deliver({ removedNodes: [moved] });
          await context.deliver({ addedNodes: [moved] });
          expect(log).toEqual([]);

          elsewhere.remove();
          await context.deliver({ removedNodes: [elsewhere] });
          expect(log).toEqual(['disappear 3']);
          list.remove();
        });
      });

      await itAsync('does not fire onAppear for a subtree added and removed in one batch', async () => {
        await withObserver(async (context) => {
          const log = [];
          const { list } = await longList(context, 20, log);
          const flash = document.createElement('div');
          const child = context.track(document.createElement('span'));
          flash.appendChild(child);
          Lifecycle.onAppear(child, () => log.push('flash appeared'));
          await microtask();

          document.body.appendChild(flash);
          flash.remove();
          await context.deliver({ addedNodes: [flash], removedNodes: [flash] });
          expect(log).toEqual([]);

          document.body.appendChild(flash);
          await context.deliver({ addedNodes: [flash] });
          expect(log).toEqual(['flash appeared']);
          flash.remove();
          list.remove();
        });
      });

      await itAsync('keeps appear and disappear working with only a few registered elements', async () => {
        await withObserver(async (context) => {
          const log = [];
          const holder = document.createElement('div');
          const element = context.track(document.createElement('span'));
          holder.appendChild(element);
          Lifecycle.onAppear(element, () => log.push('appeared'));
          Lifecycle.onDisappear(element, () => log.push('disappeared'));
          await microtask();
          expect(log).toEqual([]);

          document.body.appendChild(holder);
          await context.deliver({ addedNodes: [holder] });
          expect(log).toEqual(['appeared']);

          holder.remove();
          await context.deliver({ removedNodes: [holder] });
          expect(log).toEqual(['appeared', 'disappeared']);
        });
      });

      await itAsync('fires onAppear for an element attached right after it registers, with no mutation record', async () => {
        await withObserver(async (context) => {
          const log = [];
          const { list } = await longList(context, 20, log);
          const element = context.track(document.createElement('span'));
          Lifecycle.onAppear(element, () => log.push('appeared'));
          document.body.appendChild(element);
          await microtask();
          expect(log).toEqual(['appeared']);
          element.remove();
          list.remove();
        });
      });

      await itAsync('an explicit flushLifecycleCallbacks() still checks every registered element', async () => {
        await withObserver(async (context) => {
          const log = [];
          const { list, rows } = await longList(context, 20, log);
          const late = context.track(document.createElement('span'));
          Lifecycle.onAppear(late, () => log.push('late appeared'));
          await microtask();

          // No mutation record is delivered for either change.
          document.body.appendChild(late);
          rows[5].remove();
          Lifecycle.flushLifecycleCallbacks();
          expect(log).toEqual(['late appeared', 'disappear 5']);
          late.remove();
          list.remove();
        });
      });
    }

    // #37: .task(_:) and .task(id:_:) run asynchronous work for the view's
    // lifetime. https://developer.apple.com/documentation/swiftui/view/task(priority:_:)
    console.log('\n📦 .task and .task(id:) (#37)');
    {
      const { HStack: TaskHStack } = await import('./src/Layout/Stack/HStack.js');
      const { ZStack: TaskZStack } = await import('./src/Layout/Stack/ZStack.js');
      const { Spacer: TaskSpacer } = await import('./src/Layout/Spacer.js');
      const { Divider: TaskDivider } = await import('./src/Layout/Divider.js');
      const { ForEach: TaskForEach } = await import('./src/View/List/ForEach.js');
      const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
      // Lifecycle changes are flushed by hand, as in the #46 tests.
      const withTaskHarness = async (fn) => {
        const previousObserver = globalThis.MutationObserver;
        const previousError = console.error;
        const errors = [];
        globalThis.MutationObserver = class { observe() {} disconnect() {} };
        console.error = (...args) => errors.push(args);
        const roots = [];
        const attachedRoot = () => {
          const root = document.createElement('div');
          document.body.appendChild(root);
          roots.push(root);
          return root;
        };
        try {
          await fn({ attachedRoot, errors, appear: () => Lifecycle.flushLifecycleCallbacks() });
        } finally {
          for (const root of roots) root.remove();
          Lifecycle.flushLifecycleCallbacks();
          console.error = previousError;
          globalThis.MutationObserver = previousObserver;
        }
      };
      // An awaitable that rejects when the signal aborts, the way fetch does.
      const abortable = (signal) => {
        let resolve;
        const promise = new Promise((res, reject) => {
          resolve = res;
          signal.addEventListener('abort', () => {
            const error = new Error('The operation was aborted');
            error.name = 'AbortError';
            reject(error);
          });
        });
        return { promise, resolve };
      };

      await itAsync('starts the action when the view appears, not before', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          const signals = [];
          const detached = document.createElement('div');
          const app = App(() => ModifierText('Loading').task((signal) => { signals.push(signal); })).mount(detached);
          appear();
          expect(signals).toHaveLength(0);

          attachedRoot().appendChild(detached);
          appear();
          expect(signals).toHaveLength(1);
          expect(signals[0].aborted).toBe(false);
          appear();
          expect(signals).toHaveLength(1);
          app.unmount();
        });
      });

      await itAsync('cancels the action when the view disappears', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          const signals = [];
          const visible = new State(true);
          const app = App(() => VStack(
            Show(() => visible.value, ModifierText('Row').task((signal) => { signals.push(signal); }))
          )).mount(attachedRoot());
          appear();
          expect(signals).toHaveLength(1);

          visible.value = false;
          Scheduler.flushSync();
          expect(signals[0].aborted).toBe(true);

          // Appearing again runs a new task.
          visible.value = true;
          Scheduler.flushSync();
          appear();
          expect(signals).toHaveLength(2);
          expect(signals[1].aborted).toBe(false);

          app.unmount();
          expect(signals[1].aborted).toBe(true);
        });
      });

      await itAsync('never starts when the view is disposed before it appears', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          let started = 0;
          const detached = document.createElement('div');
          const app = App(() => ModifierText('Never shown').task(() => { started++; })).mount(detached);
          app.unmount();
          attachedRoot().appendChild(detached);
          appear();
          expect(started).toBe(0);
        });
      });

      await itAsync('.task(id:) cancels and restarts the action when the id changes', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          const query = new State('swift');
          const runs = [];
          const app = App(() => ModifierText('Results').task(
            { id: () => query.value },
            (signal) => { runs.push({ query: query.value, signal }); }
          )).mount(attachedRoot());
          appear();
          expect(runs.map((run) => run.query)).toEqual(['swift']);

          query.value = 'swiftui';
          Scheduler.flushSync();
          expect(runs.map((run) => run.query)).toEqual(['swift', 'swiftui']);
          expect(runs[0].signal.aborted).toBe(true);
          expect(runs[1].signal.aborted).toBe(false);

          // Writing an equal value does not restart it.
          query.value = 'swiftui';
          Scheduler.flushSync();
          expect(runs).toHaveLength(2);

          app.unmount();
          expect(runs[1].signal.aborted).toBe(true);
          query.value = 'after unmount';
          Scheduler.flushSync();
          expect(runs).toHaveLength(2);
        });
      });

      it('.task(id:) needs a reactive owner but .task(_:) does not', () => {
        // Rendered outside an owner, a task with an id cannot restart when the
        // id changes, so it must trigger the unowned-render warning.
        const modifierOf = (view) => view._descriptor
          ? view._descriptor.modifiers.find((m) => m.type === 'task')
          : view.modifiers?.find((m) => m.type === 'task');
        const withID = ModifierText('A').task({ id: 1 }, () => {});
        const withoutID = ModifierText('B').task(() => {});
        const describe = (view) => (typeof view.toDescriptor === 'function' ? view.toDescriptor() : view);
        expect(taskHasID(modifierOf(describe(withID)))).toBe(true);
        expect(taskHasID(modifierOf(describe(withoutID)))).toBe(false);
        expect(taskHasID(undefined)).toBe(false);
      });

      await itAsync('.task(id:) accepts a State or Binding as the id', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          const page = new State(1);
          const pages = [];
          const app = App(() => VStack(
            ModifierText('A').task({ id: page }, () => { pages.push('state ' + page.value); }),
            ModifierText('B').task({ id: page.binding }, () => { pages.push('binding ' + page.value); })
          )).mount(attachedRoot());
          appear();
          page.value = 2;
          Scheduler.flushSync();
          expect(pages).toEqual(['state 1', 'binding 1', 'state 2', 'binding 2']);
          app.unmount();
        });
      });

      await itAsync('.task(id:) does not start a task for an id change before the view appears', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          const id = new State(0);
          const seen = [];
          const detached = document.createElement('div');
          const app = App(() => ModifierText('Waiting').task({ id: () => id.value }, () => { seen.push(id.value); })).mount(detached);
          id.value = 1;
          Scheduler.flushSync();
          expect(seen).toEqual([]);
          attachedRoot().appendChild(detached);
          appear();
          expect(seen).toEqual([1]);
          app.unmount();
        });
      });

      await itAsync('writes no State after cancellation when the awaited work is aborted', async () => {
        await withTaskHarness(async ({ attachedRoot, appear, errors }) => {
          const result = new State('none');
          const requests = [];
          const app = App(() => ModifierText(() => result.value).task(async (signal) => {
            const request = abortable(signal);
            requests.push(request);
            result.value = await request.promise;
          })).mount(attachedRoot());
          appear();
          expect(requests).toHaveLength(1);

          app.unmount();
          requests[0].resolve('late response');
          await tick();
          expect(result.value).toBe('none');
          // Cancellation is not an error.
          expect(errors).toHaveLength(0);
        });
      });

      await itAsync('a superseded .task(id:) run cannot overwrite the newer result', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          const query = new State('a');
          const result = new State('');
          const requests = [];
          const app = App(() => ModifierText(() => result.value).task({ id: () => query.value }, async (signal) => {
            const request = abortable(signal);
            requests.push(request);
            const value = await request.promise;
            if (signal.aborted) return;
            result.value = value;
          })).mount(attachedRoot());
          appear();
          query.value = 'b';
          Scheduler.flushSync();
          expect(requests).toHaveLength(2);

          requests[1].resolve('result for b');
          await tick();
          requests[0].resolve('result for a');
          await tick();
          expect(result.value).toBe('result for b');
          app.unmount();
        });
      });

      await itAsync('reports an error from the action, but not one thrown after cancellation', async () => {
        await withTaskHarness(async ({ attachedRoot, appear, errors }) => {
          const app = App(() => VStack(
            ModifierText('Async').task(async () => { throw new Error('async failure'); }),
            ModifierText('Sync').task(() => { throw new Error('sync failure'); }),
            ModifierText('Cancelled').task(async (signal) => {
              await new Promise((resolve) => signal.addEventListener('abort', resolve));
              throw new Error('thrown after cancel');
            })
          )).mount(attachedRoot());
          appear();
          await tick();
          app.unmount();
          await tick();
          const messages = errors.map((args) => args[1] && args[1].message);
          expect(messages.includes('async failure')).toBe(true);
          expect(messages.includes('sync failure')).toBe(true);
          expect(messages.includes('thrown after cancel')).toBe(false);
          expect(errors.every((args) => args[0] === 'task action error:')).toBe(true);
        });
      });

      await itAsync('cancels when the element leaves the document and restarts when it returns', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          const signals = [];
          const root = attachedRoot();
          const app = App(() => ModifierText('Tab content').task((signal) => { signals.push(signal); })).mount(root);
          appear();
          const element = root.children[0];

          // A container detaches the element without disposing its owner.
          root.removeChild(element);
          appear();
          expect(signals[0].aborted).toBe(true);

          root.appendChild(element);
          appear();
          expect(signals).toHaveLength(2);
          expect(signals[1].aborted).toBe(false);
          app.unmount();
          expect(signals[1].aborted).toBe(true);
        });
      });

      await itAsync('does not run the previous view\'s task on a reused pooled element', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          ElementPool.clearPools();
          let started = 0;
          const root = attachedRoot();
          const app = App(() => ModifierText('Old').task(() => { started++; })).mount(root);
          appear();
          const oldText = root.children[0];
          app.unmount();
          expect(started).toBe(1);

          const reused = ElementPool.acquireElement('span');
          expect(reused).toBe(oldText);
          root.appendChild(reused);
          appear();
          root.removeChild(reused);
          appear();
          root.appendChild(reused);
          appear();
          expect(started).toBe(1);
        });
      });

      await itAsync('runs next to onAppear and onDisappear on the same view, and repeated onAppear all fire', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          const log = [];
          const app = App(() => ModifierText('Composed')
            .onAppear(() => log.push('appear 1'))
            .task((signal) => {
              log.push('task');
              signal.addEventListener('abort', () => log.push('task cancelled'));
            })
            .onAppear(() => log.push('appear 2'))
            .onDisappear(() => log.push('disappear 1'))
            .onDisappear(() => log.push('disappear 2'))
          ).mount(attachedRoot());
          appear();
          expect(log).toEqual(['appear 1', 'appear 2', 'task']);
          app.unmount();
          appear();
          expect(log).toEqual(['appear 1', 'appear 2', 'task', 'task cancelled', 'disappear 1', 'disappear 2']);
        });
      });

      await itAsync('is available on every descriptor view family and on legacy views', async () => {
        await withTaskHarness(async ({ attachedRoot, appear }) => {
          const started = [];
          const signals = [];
          const run = (name) => (signal) => { started.push(name); signals.push(signal); };
          const app = App(() => VStack(
            ModifierText('t').task(run('Text')),
            Button('b', () => {}).task(run('Button')),
            VStack().task(run('VStack')),
            TaskHStack().task(run('HStack')),
            TaskZStack().task(run('ZStack')),
            TaskSpacer().task(run('Spacer')),
            TaskDivider().task(run('Divider')),
            TaskForEach([1], () => ModifierText('row')).task(run('ForEach')),
            new LegacyGroup(ModifierText('legacy')).task(run('legacy View'))
          )).mount(attachedRoot());
          appear();
          await tick();
          expect([...started].sort()).toEqual(['Button', 'Divider', 'ForEach', 'HStack', 'Spacer', 'Text', 'VStack', 'ZStack', 'legacy View']);
          app.unmount();
          appear();
          expect(signals.every((signal) => signal.aborted)).toBe(true);
        });
      });
    }

    console.log('\n📦 Scheduler microtask flush (#45)');
    await itAsync('isolates errors in Discrete lane work flushed by the microtask', async () => {
      const uncaught = [];
      const onUncaught = (error) => uncaught.push(error);
      process.on('uncaughtException', onUncaught);
      const previousError = console.error;
      const errors = [];
      console.error = (...args) => errors.push(args);
      try {
        const ran = [];
        Scheduler.scheduleWork(() => { throw new Error('discrete failed'); }, Scheduler.DiscreteLane);
        Scheduler.scheduleWork(() => ran.push('after'), Scheduler.DiscreteLane);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(uncaught).toHaveLength(0);
        expect(ran).toEqual(['after']);
        expect(errors).toHaveLength(1);
      } finally {
        console.error = previousError;
        process.off('uncaughtException', onUncaught);
      }
    });

    describe('Signal', () => {
      it('createSignal returns [read, write]', () => {
        const [read, write] = Signal.createSignal(0);
        expect(typeof read).toBe('function');
        expect(typeof write).toBe('function');
        expect(read()).toBe(0);
      });

      it('write updates the value', () => {
        const [read, write] = Signal.createSignal(1);
        write(42);
        expect(read()).toBe(42);
      });

      it('write(prev => next) uses the updater form', () => {
        const [read, write] = Signal.createSignal(5);
        write(p => p + 10);
        expect(read()).toBe(15);
      });

      it('createEffect runs immediately', () => {
        let runs = 0;
        Signal.createRoot(() => { Signal.createEffect(() => { runs++; }); });
        expect(runs).toBe(1);
      });

      it('createEffect re-runs when a tracked signal changes', () => {
        const [read, write] = Signal.createSignal(0);
        let last = -1;
        Signal.createRoot(() => {
          Signal.createEffect(() => { last = read(); });
        });
        expect(last).toBe(0);
        write(7);
        Scheduler.flushSync();
        expect(last).toBe(7);
      });

      it('createEffect ignores untracked signals', () => {
        const [readA, writeA] = Signal.createSignal(0);
        const [, writeB] = Signal.createSignal(0);
        let runs = 0;
        Signal.createRoot(() => {
          Signal.createEffect(() => { readA(); runs++; });
        });
        expect(runs).toBe(1);
        writeB(99);
        Scheduler.flushSync();
        expect(runs).toBe(1);
        writeA(1);
        Scheduler.flushSync();
        expect(runs).toBe(2);
      });

      it('createEffect detaches stale sources between runs', () => {
        const [readA, writeA] = Signal.createSignal(true);
        const [readB, writeB] = Signal.createSignal('B');
        const [readC, writeC] = Signal.createSignal('C');
        let runs = 0;
        Signal.createRoot(() => {
          Signal.createEffect(() => { runs++; readA() ? readB() : readC(); });
        });
        expect(runs).toBe(1);
        writeA(false);
        Scheduler.flushSync();
        expect(runs).toBe(2);
        writeB('B-updated');     // now unsubscribed
        Scheduler.flushSync();
        expect(runs).toBe(2);
        writeC('C-updated');
        Scheduler.flushSync();
        expect(runs).toBe(3);
      });

      it('disposer stops re-runs', () => {
        const [read, write] = Signal.createSignal(0);
        let runs = 0;
        Signal.createRoot(() => {
          const dispose = Signal.createEffect(() => { read(); runs++; });
          write(1);
          Scheduler.flushSync();
          expect(runs).toBe(2);
          dispose();
          write(2);
          Scheduler.flushSync();
          expect(runs).toBe(2);
        });
      });

      it('createRoot dispose cascades to child effects', () => {
        const [read, write] = Signal.createSignal(0);
        let runs = 0;
        let dispose;
        Signal.createRoot((d) => {
          dispose = d;
          Signal.createEffect(() => { read(); runs++; });
        });
        expect(runs).toBe(1);
        dispose();
        write(1);
        Scheduler.flushSync();
        expect(runs).toBe(1);
      });

      it('createMemo caches and recomputes only on dep change', () => {
        const [read, write] = Signal.createSignal(2);
        let computeCount = 0;
        let memo;
        Signal.createRoot(() => {
          memo = Signal.createMemo(() => { computeCount++; return read() * 10; });
        });
        expect(memo()).toBe(20);
        expect(memo()).toBe(20);
        expect(computeCount).toBe(1);
        write(3);
        Scheduler.flushSync();
        expect(memo()).toBe(30);
        expect(computeCount).toBe(2);
      });

      it('createMemo only notifies downstream when result changes', () => {
        const [read, write] = Signal.createSignal(1);
        let downstreamRuns = 0;
        Signal.createRoot(() => {
          const memo = Signal.createMemo(() => read() > 5);
          Signal.createEffect(() => { memo(); downstreamRuns++; });
        });
        expect(downstreamRuns).toBe(1);
        write(2);
        Scheduler.flushSync();
        expect(downstreamRuns).toBe(1);
        write(10);
        Scheduler.flushSync();
        expect(downstreamRuns).toBe(2);
        write(20);
        Scheduler.flushSync();
        expect(downstreamRuns).toBe(2);
      });

      it('untrack reads do not subscribe', () => {
        const [read, write] = Signal.createSignal(0);
        let runs = 0;
        Signal.createRoot(() => {
          Signal.createEffect(() => { runs++; Signal.untrack(read); });
        });
        expect(runs).toBe(1);
        write(7);
        Scheduler.flushSync();
        expect(runs).toBe(1);
      });

      it('batch coalesces writes across signals', () => {
        const [readA, writeA] = Signal.createSignal(0);
        const [readB, writeB] = Signal.createSignal(0);
        let runs = 0;
        Signal.createRoot(() => {
          Signal.createEffect(() => { readA(); readB(); runs++; });
        });
        expect(runs).toBe(1);
        Signal.batch(() => { writeA(1); writeB(1); });
        Scheduler.flushSync();
        expect(runs).toBe(2);
      });

      it('onCleanup runs before re-execution and on dispose', () => {
        const [read, write] = Signal.createSignal(0);
        const log = [];
        let dispose;
        Signal.createRoot((d) => {
          dispose = d;
          Signal.createEffect(() => {
            const v = read();
            log.push('run:' + v);
            Signal.onCleanup(() => log.push('cleanup:' + v));
          });
        });
        expect(log.join(',')).toBe('run:0');
        write(1);
        Scheduler.flushSync();
        expect(log.join(',')).toBe('run:0,cleanup:0,run:1');
        dispose();
        expect(log.join(',')).toBe('run:0,cleanup:0,run:1,cleanup:1');
      });

      it('isTracking reports the active state', () => {
        expect(Signal.isTracking()).toBe(false);
        Signal.createRoot(() => {
          Signal.createEffect(() => {
            expect(Signal.isTracking()).toBe(true);
          });
        });
        expect(Signal.isTracking()).toBe(false);
      });

      it('trackObservers/notifyObserversSet bridges an external Set', () => {
        const observers = new Set();
        let runs = 0;
        Signal.createRoot(() => {
          Signal.createEffect(() => { Signal.trackObservers(observers); runs++; });
        });
        expect(runs).toBe(1);
        expect(observers.size).toBe(1);
        Signal.notifyObserversSet(observers);
        Scheduler.flushSync();
        expect(runs).toBe(2);
      });
    });

    // Phase 2 — compat shim: existing State / ObservableObject reads
    // auto-track when a signal computation is active.
    describe('Compat shim: State auto-tracks in createEffect', () => {
      it('createEffect over state.value re-runs on write — no explicit subscribe', () => {
        const state = new State(0);
        let last = -1;
        Signal.createRoot(() => {
          Signal.createEffect(() => { last = state.value; });
        });
        expect(last).toBe(0);
        state.value = 5;
        Scheduler.flushSync();
        expect(last).toBe(5);
      });

      it('binding reads also auto-track', () => {
        const state = new State(10);
        let last = -1;
        Signal.createRoot(() => {
          Signal.createEffect(() => { last = state.binding.value; });
        });
        expect(last).toBe(10);
        state.value = 20;
        Scheduler.flushSync();
        expect(last).toBe(20);
      });

      it('writes outside a tracking scope still notify legacy subscribers', () => {
        const state = new State(0);
        let received = -1;
        const dispose = state.subscribe((v) => { received = v; });
        state.value = 7;
        Scheduler.flushSync();
        expect(received).toBe(7);
        dispose();
      });

      it('untrack inside effect prevents re-runs', () => {
        const state = new State(0);
        let runs = 0;
        Signal.createRoot(() => {
          Signal.createEffect(() => { Signal.untrack(() => state.value); runs++; });
        });
        expect(runs).toBe(1);
        state.value = 1;
        Scheduler.flushSync();
        expect(runs).toBe(1);
      });
    });

    // Test ObservableObject
    const { ObservableObject, Published, createObservable } = await import('./src/Data/ObservableObject.js');
    describe('ObservableObject', () => {
      it('should create an instance', () => {
        const observable = new ObservableObject();
        expect(observable).toBeInstanceOf(ObservableObject);
      });

      it('should define published properties', () => {
        const observable = new ObservableObject();
        observable.published('count', 0);
        expect(observable.count).toBe(0);
      });

      it('should notify subscribers on change', () => {
        const observable = new ObservableObject();
        observable.published('count', 0);

        let notified = false;
        observable.subscribe(() => { notified = true; });
        observable.count = 1;
        Scheduler.flushSync();

        expect(notified).toBe(true);
      });

      it('should provide binding for property', () => {
        const observable = new ObservableObject();
        observable.published('count', 42);
        const binding = observable.binding('count');
        expect(binding.value).toBe(42);
      });

      it('should update via binding', () => {
        const observable = new ObservableObject();
        observable.published('count', 0);
        observable.binding('count').value = 100;
        expect(observable.count).toBe(100);
      });

      it('should batch updates', () => {
        const observable = new ObservableObject();
        observable.published('a', 0);
        observable.published('b', 0);

        let notifications = 0;
        observable.subscribe(() => { notifications++; });

        observable.batch(() => {
          observable.a = 1;
          observable.b = 2;
        });
        Scheduler.flushSync();

        expect(notifications).toBe(1);
      });
    });

    describe('createObservable', () => {
      it('should create observable with properties', () => {
        const observable = createObservable({ name: 'John', age: 30 });
        expect(observable.name).toBe('John');
        expect(observable.age).toBe(30);
      });
    });

    describe('Compat shim: ObservableObject auto-tracks in createEffect', () => {
      it('published-property reads register the active computation', () => {
        class VM extends ObservableObject {
          constructor() { super(); this.published('count', 0); this.published('name', 'a'); }
        }
        const vm = new VM();
        let lastCount = -1;
        let countRuns = 0;
        let nameRuns = 0;
        Signal.createRoot(() => {
          Signal.createEffect(() => { lastCount = vm.count; countRuns++; });
          Signal.createEffect(() => { vm.name; nameRuns++; });
        });
        expect(lastCount).toBe(0);
        expect(countRuns).toBe(1);
        expect(nameRuns).toBe(1);

        vm.count = 5;
        Scheduler.flushSync();
        expect(lastCount).toBe(5);
        expect(countRuns).toBe(2);
        // The 'name' effect must NOT re-run on a 'count' write.
        expect(nameRuns).toBe(1);

        vm.name = 'b';
        Scheduler.flushSync();
        expect(nameRuns).toBe(2);
        expect(countRuns).toBe(2);
      });

      it('binding(name) reads also auto-track', () => {
        class VM extends ObservableObject {
          constructor() { super(); this.published('text', ''); }
        }
        const vm = new VM();
        let last = '?';
        Signal.createRoot(() => {
          Signal.createEffect(() => { last = vm.binding('text').value; });
        });
        expect(last).toBe('');
        vm.text = 'hi';
        Scheduler.flushSync();
        expect(last).toBe('hi');
      });
    });

    // #49: the environment store creates its system defaults on first use, so
    // it imports in Node and falls back to fixed defaults without a browser.
    const { Environment: EnvStore, EnvironmentValues: EnvKeys, ColorScheme: EnvColorScheme, extendViewWithEnvironment } =
      await import('./src/Data/Environment.js');
    describe('Environment without a browser', () => {
      it('reads defaults without window, document or navigator', () => {
        expect(typeof globalThis.window).toBe('undefined');
        expect(EnvStore.get(EnvKeys.colorScheme)).toBe(EnvColorScheme.light);
        expect(typeof EnvStore.get(EnvKeys.locale)).toBe('string');
        expect(typeof EnvStore.get(EnvKeys.openURL)).toBe('function');
      });

      it('.environment scopes a value to its subtree; nested values shadow outer ones', () => {
        const root = document.createElement('div');
        document.body.appendChild(root);
        const read = () => ModifierText(() => String(EnvStore.get('theme') ?? 'global'));
        const app = App(() => VStack(
          VStack(read(), VStack(read()).environment('theme', 'inner')).environment('theme', 'outer'),
          VStack(read()).environment('theme', 'sibling'),
          read()
        )).mount(root);
        const texts = [];
        const walk = (node) => { if (node._textContent) texts.push(node._textContent); (node.children || []).forEach(walk); };
        walk(root);
        expect(texts).toEqual(['outer', 'inner', 'sibling', 'global']);
        // Outside any render, the app-wide value applies.
        expect(EnvStore.get('theme')).toBe(undefined);
        app.unmount();
        root.remove();
      });

      it('legacy View.environment scopes its subtree too', () => {
        // Install .environment on the legacy View base class.
        extendViewWithEnvironment(LegacyView);
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => VStack(
          new LegacyGroup(ModifierText(() => String(EnvStore.get('theme') ?? 'global'))).environment('theme', 'legacy'),
          ModifierText(() => String(EnvStore.get('theme') ?? 'global'))
        )).mount(root);
        const texts = [];
        const walk = (node) => { if (node._textContent) texts.push(node._textContent); (node.children || []).forEach(walk); };
        walk(root);
        expect(texts).toEqual(['legacy', 'global']);
        app.unmount();
        root.remove();
      });

      it('a legacy environmentObject leaves siblings and the application fallback alone', () => {
        extendViewWithEnvironment(LegacyView);
        class Settings { constructor(name) { this.name = name; } }
        const fallback = new Settings('app');
        const root = document.createElement('div');
        document.body.appendChild(root);
        const read = () => ModifierText(() => EnvStore.object(Settings).name);
        EnvStore.setObject(Settings, fallback);
        let app;
        try {
          app = App(() => VStack(
            new LegacyGroup(read()).environmentObject(new Settings('local')),
            read()
          )).mount(root);
          const texts = [];
          const walk = (node) => {
            if (node._textContent) texts.push(node._textContent);
            (node.children || []).forEach(walk);
          };
          walk(root);
          expect(texts).toEqual(['local', 'app']);
          app.unmount();
          app = null;
          expect(EnvStore.object(Settings)).toBe(fallback);
        } finally {
          app?.unmount();
          EnvStore.removeObject(Settings);
          root.remove();
        }
      });

      it('.environment reaches content inside Show branches and For rows', () => {
        const on = new State(true);
        const items = new State([1, 2]);
        const root = document.createElement('div');
        document.body.appendChild(root);
        const read = (tag) => ModifierText(() => `${tag}:${EnvStore.get('theme') ?? 'global'}`);
        const app = App(() => VStack(
          read('direct'),
          Show(() => on.value, read('show'), read('hidden')),
          For(() => items.value, (item) => read('row' + item), (item) => item)
        ).environment('theme', 'outer')).mount(root);
        const texts = () => {
          const out = [];
          const walk = (node) => { if (node._textContent) out.push(node._textContent); (node.children || []).forEach(walk); };
          walk(root);
          return out;
        };
        expect(texts()).toEqual(['direct:outer', 'show:outer', 'row1:outer', 'row2:outer']);
        on.value = false;
        items.value = [1, 2, 3];
        Scheduler.flushSync();
        // The test DOM's For reconciliation can leave a stale node, so check
        // the values rather than the exact list.
        const after = texts();
        expect(after.includes('hidden:outer')).toBe(true);
        expect(after.includes('row3:outer')).toBe(true);
        expect(after.every((text) => text.endsWith(':outer'))).toBe(true);
        app.unmount();
        root.remove();
      });

      it('a scoped render with no reactive owner stays unowned and static', () => {
        const count = new State(1);
        const element = render(ModifierText(count).environment('theme', 'x'));
        count.value = 2;
        Scheduler.flushSync();
        expect(element.textContent).toBe('1');
      });

      it('.environmentObject scopes an object to its subtree', () => {
        class Settings { constructor(name) { this.name = name; } }
        const root = document.createElement('div');
        document.body.appendChild(root);
        const read = () => ModifierText(() => EnvStore.object(Settings)?.name ?? 'none');
        const app = App(() => VStack(
          VStack(read()).environmentObject(new Settings('A')),
          VStack(read()).environmentObject(new Settings('B'))
        )).mount(root);
        const texts = [];
        const walk = (node) => { if (node._textContent) texts.push(node._textContent); (node.children || []).forEach(walk); };
        walk(root);
        expect(texts).toEqual(['A', 'B']);
        app.unmount();
        root.remove();
      });

      it('openURL opens with noopener and noreferrer', () => {
        const calls = [];
        const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
        globalThis.window = { open: (...args) => { calls.push(args); } };
        try {
          EnvStore.get(EnvKeys.openURL)('https://example.com');
        } finally {
          if (previous) Object.defineProperty(globalThis, 'window', previous);
          else delete globalThis.window;
        }
        expect(calls.length).toBe(1);
        expect(calls[0][1]).toBe('_blank');
        expect(calls[0][2]).toBe('noopener,noreferrer');
      });
    });
    await itAsync('subscribe() alone starts the system listeners', async () => {
      const listeners = [];
      const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
      globalThis.window = {
        innerWidth: 1024,
        innerHeight: 768,
        addEventListener() {},
        matchMedia: (query) => ({
          matches: false,
          addEventListener: (type, listener) => { listeners.push({ query, listener }); },
        }),
      };
      try {
        // A fresh module instance, so no earlier get() has initialized it.
        const fresh = await import('./src/Data/Environment.js?subscribe-only');
        const seen = [];
        fresh.Environment.subscribe(fresh.EnvironmentValues.colorScheme, (value) => { seen.push(value); });
        const dark = listeners.find((entry) => entry.query.includes('prefers-color-scheme'));
        expect(Boolean(dark)).toBe(true);
        dark.listener({ matches: true });
        expect(seen).toEqual([fresh.ColorScheme.dark]);
      } finally {
        if (previous) Object.defineProperty(globalThis, 'window', previous);
        else delete globalThis.window;
      }
    });

    // Test Color
    const { Color, ColorValue } = await import('./src/Graphic/Color.js');
    describe('Color', () => {
      it('should have system colors', () => {
        expect(Color.blue).toBeInstanceOf(ColorValue);
        expect(Color.red).toBeInstanceOf(ColorValue);
      });

      it('should output rgba string', () => {
        expect(Color.blue.rgba()).toBe('rgba(0, 122, 255, 1)');
      });

      it('should support opacity', () => {
        const transparent = Color.blue.opacity(0.5);
        expect(transparent.rgba()).toBe('rgba(0, 122, 255, 0.5)');
      });

      it('should create from hex', () => {
        const color = Color.hex('#FF0000');
        expect(color.rgba()).toBe('rgba(255, 0, 0, 1)');
      });
    });

    // Test Font
    const { Font, FontValue } = await import('./src/Graphic/Font.js');
    describe('Font', () => {
      it('should have preset fonts', () => {
        expect(Font.title._size).toBe(28);
        expect(Font.body._size).toBe(17);
        expect(Font.largeTitle._size).toBe(34);
      });

      it('should create system font', () => {
        const font = Font.system(20, Font.Weight.bold);
        expect(font._size).toBe(20);
        expect(font._weight).toBe('700');
      });

      it('should support bold modifier', () => {
        const font = Font.body.bold();
        expect(font._weight).toBe('700');
      });
    });

    // Test Shader / ShaderLibrary
    const { Shader, ShaderLibrary, ShaderKind } = await import('./src/Graphic/Shader.js');
    const RendererMod = await import('./src/Core/Renderer.js');
    const { Text: ShaderText } = await import('./src/View/Text.js');

    describe('Shader / ShaderLibrary', () => {
      it('should expose ShaderKind enum', () => {
        expect(ShaderKind.color).toBe('color');
        expect(ShaderKind.distortion).toBe('distortion');
        expect(ShaderKind.layer).toBe('layer');
      });

      it('should produce a frozen Shader from ShaderLibrary.default.colorize()', () => {
        const s = ShaderLibrary.default.colorize([1, 0, 0, 1]);
        expect(s).toBeInstanceOf(Shader);
        expect(s.kind).toBe('color');
        expect(s.name).toBe('colorize');
        expect(Object.isFrozen(s)).toBeTruthy();
      });

      it('should give the same id for the same args (filter reuse)', () => {
        const a = ShaderLibrary.default.brightness(0.5);
        const b = ShaderLibrary.default.brightness(0.5);
        expect(a.id).toBe(b.id);
      });

      it('should give different ids for different args', () => {
        const a = ShaderLibrary.default.brightness(0.5);
        const b = ShaderLibrary.default.brightness(0.7);
        expect(a.id).not.toBe(b.id);
      });

      it('should tag distortion shaders with the distortion kind', () => {
        const s = ShaderLibrary.default.ripple({ amplitude: 8 });
        expect(s.kind).toBe('distortion');
      });

      it('should tag layer shaders with the layer kind', () => {
        const s = ShaderLibrary.default.blur(4);
        expect(s.kind).toBe('layer');
      });
    });

    describe('Text · shader effect modifiers', () => {
      it('.colorEffect() should set element.style.filter to url(#shaderId)', () => {
        const shader = ShaderLibrary.default.hueRotate(90);
        const view = ShaderText('Hi').colorEffect(shader);
        const el = RendererMod.render(view);
        expect(String(el.style.filter)).toContain(`url(#${shader.id})`);
      });

      it('should compose two effects via space-separated url() refs', () => {
        const a = ShaderLibrary.default.saturation(0.5);
        const b = ShaderLibrary.default.blur(3);
        const view = ShaderText('Hi').colorEffect(a).layerEffect(b);
        const el = RendererMod.render(view);
        expect(String(el.style.filter)).toContain(`url(#${a.id})`);
        expect(String(el.style.filter)).toContain(`url(#${b.id})`);
      });

      it('.distortionEffect() should use the same filter machinery', () => {
        const shader = ShaderLibrary.default.ripple({ amplitude: 4 });
        const view = ShaderText('Hi').distortionEffect(shader);
        const el = RendererMod.render(view);
        expect(String(el.style.filter)).toContain(`url(#${shader.id})`);
      });

      it('should return a new immutable descriptor', () => {
        const base = ShaderText('Hi');
        const next = base.colorEffect(ShaderLibrary.default.grayscale(1));
        expect(next).not.toBe(base);
        expect(next.type).toBe('Text');
      });

      it('should silently skip when isEnabled:false', () => {
        const shader = ShaderLibrary.default.hueRotate(180);
        const view = ShaderText('Hi').colorEffect(shader, { isEnabled: false });
        const el = RendererMod.render(view);
        expect(String(el.style.filter || '')).not.toContain(`url(#${shader.id})`);
      });
    });

    // Test View
    const { View } = await import('./src/Core/View.js');
    describe('View', () => {
      it('should initialize with empty modifiers', () => {
        const view = new View();
        expect(view._modifiers).toEqual([]);
      });

      it('should chain modifiers', () => {
        const view = new View();
        view.modifier({ apply: () => {} });
        view.modifier({ apply: () => {} });
        expect(view._modifiers).toHaveLength(2);
      });

      it('should render to element', () => {
        const view = new View();
        const el = view._render();
        expect(el.tagName).toBe('DIV');
      });
    });

    // Test ForEach
    const { ForEach, Range } = await import('./src/View/List/ForEach.js');
    const { Text, AccessibilityHeadingLevel } = await import('./src/View/Text.js');
    const { render: renderText } = await import('./src/Core/Renderer.js');

    describe('Text · accessibilityHeading()', () => {
      it('should expose h1..h6 + unspecified on AccessibilityHeadingLevel', () => {
        expect(AccessibilityHeadingLevel.h1).toBe('h1');
        expect(AccessibilityHeadingLevel.h6).toBe('h6');
        expect(AccessibilityHeadingLevel.unspecified).toBe('unspecified');
      });

      it('should render <h1> when level is .h1', () => {
        const el = renderText(Text('Title').accessibilityHeading(AccessibilityHeadingLevel.h1));
        expect(el.tagName).toBe('H1');
        expect(el.textContent).toBe('Title');
      });

      it('should render the matching tag for h2..h6', () => {
        for (const level of ['h2', 'h3', 'h4', 'h5', 'h6']) {
          const el = renderText(Text('x').accessibilityHeading(AccessibilityHeadingLevel[level]));
          expect(el.tagName).toBe(level.toUpperCase());
        }
      });

      it('should fall back to <span> for .unspecified', () => {
        const el = renderText(Text('x').accessibilityHeading(AccessibilityHeadingLevel.unspecified));
        expect(el.tagName).toBe('SPAN');
      });

      it('should not change tag when no heading is set', () => {
        const el = renderText(Text('plain'));
        expect(el.tagName).toBe('SPAN');
      });

      it('should neutralise user-agent heading styles so visuals stay modifier-driven', () => {
        const el = renderText(Text('Hi').accessibilityHeading(AccessibilityHeadingLevel.h1));
        expect(el.style.fontSize).toBe('inherit');
        expect(el.style.fontWeight).toBe('inherit');
      });

      it('should let .bold() / .fontWeight() override the heading reset', () => {
        const el = renderText(Text('Hi').accessibilityHeading(AccessibilityHeadingLevel.h2).bold());
        expect(el.tagName).toBe('H2');
        expect(el.style.fontWeight).toBe('700');
      });

      it('should return a new immutable descriptor', () => {
        const base = Text('Hi');
        const heading = base.accessibilityHeading(AccessibilityHeadingLevel.h1);
        expect(heading).not.toBe(base);
        expect(heading.type).toBe('Text');
      });
    });

    describe('ForEach', () => {
      it('should create an immutable ForEach descriptor', () => {
        const forEach = ForEach(['a', 'b'], item => Text(item));
        expect(forEach.type).toBe('ForEach');
        expect(Object.isFrozen(forEach)).toBe(true);
      });

      it('should iterate over array', () => {
        const items = ['Apple', 'Banana', 'Cherry'];
        const forEach = ForEach(items, item => Text(item));
        expect(forEach.children).toHaveLength(3);
      });

      it('should handle empty array', () => {
        const forEach = ForEach([], item => Text(item));
        expect(forEach.children).toHaveLength(0);
      });

      it('should use id property for identity', () => {
        const items = [{ id: 'a', name: 'Apple' }, { id: 'b', name: 'Banana' }];
        const forEach = ForEach(items, { id: 'id' }, item => Text(item.name));
        const children = forEach.children;
        expect(children[0].key).toBe('a');
        expect(children[1].key).toBe('b');
      });

      it('should support Range object', () => {
        const range = new Range(0, 5);
        const forEach = ForEach(range, i => Text(String(i)));
        expect(forEach.children).toHaveLength(5);
      });

      it('should render container with data-view', () => {
        const forEach = ForEach(['a', 'b'], item => Text(item));
        const element = renderText(forEach);
        expect(element.tagName).toBe('DIV');
        expect(element.dataset.view).toBe('ForEach');
      });

      it('should render children elements', () => {
        const forEach = ForEach(['a', 'b', 'c'], item => Text(item));
        const element = renderText(forEach);
        expect(element.children.length).toBe(3);
      });
    });

    // Test TextField
    const { TextField, SecureField } = await import('./src/View/Control/TextField.js');
    describe('TextField', () => {
      it('TextField returns a descriptor with its own methods (#48)', () => {
        const field = TextField('Placeholder').textFieldStyle('plain');
        expect(field.type).toBe('TextField');
        expect(field.props.style).toBe('plain');
        expect(render(field).style.border).toBe('none');
      });

      it('does not mutate the descriptor a method is called on', () => {
        const base = TextField('Placeholder');
        base.disabled();
        expect(render(base).disabled).toBe(false);
      });

      it('should render an input element', () => {
        const field = TextField('Placeholder');
        const element = render(field);
        expect(element.tagName).toBe('INPUT');
      });

      it('should set data-view to TextField', () => {
        const field = TextField('Placeholder');
        const element = render(field);
        expect(element.dataset.view).toBe('TextField');
      });

      it('should set placeholder attribute', () => {
        const field = TextField('Enter name');
        const element = render(field);
        expect(element.placeholder).toBe('Enter name');
      });

      it('should update binding when input changes', () => {
        const state = new State('');
        const field = TextField('Placeholder', state.binding);
        const element = render(field);

        element.value = 'New Value';
        element.dispatchEvent(new Event('input'));

        expect(state.value).toBe('New Value');
      });

      it('should disable the input', () => {
        const field = TextField('Placeholder').disabled();
        const element = render(field);
        expect(element.disabled).toBe(true);
      });

      it('should apply roundedBorder style', () => {
        const field = TextField('Placeholder').textFieldStyle('roundedBorder');
        const element = render(field);
        expect(element.style.borderRadius).toBe('6px');
      });

      it('should set input type for email keyboard', () => {
        const field = TextField('Email').keyboardType('email');
        const element = render(field);
        expect(element.type).toBe('email');
      });
    });

    describe('SecureField', () => {
      it('should return a SecureField descriptor', () => {
        expect(SecureField('Password').type).toBe('SecureField');
      });

      it('keeps the commit callback from the options object', () => {
        let committed = 0;
        const element = render(SecureField({ placeholder: 'Password', onCommit: () => committed++ }));
        element.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Enter' }));
        expect(committed).toBe(1);
      });

      it('should render input with type password', () => {
        const field = SecureField('Password');
        const element = render(field);
        expect(element.type).toBe('password');
      });
    });

    // Test Toggle
    const { Toggle } = await import('./src/View/Control/Toggle.js');
    describe('Toggle', () => {
      it('should return a Toggle descriptor', () => {
        const state = new State(false);
        expect(Toggle(state.binding).type).toBe('Toggle');
      });

      it('should accept label and binding', () => {
        const state = new State(false);
        const element = render(Toggle('Enable', state.binding));
        expect(element.children[0]._textContent ?? element.children[0].textContent).toBe('Enable');
      });

      it('accepts a descriptor label view and names the switch with it', () => {
        const state = new State(false);
        const element = render(Toggle(ModifierText('Bluetooth'), state.binding));
        const [label, track] = element.children;
        expect(track.getAttribute('aria-labelledby')).toBe(label.id);
      });

      it('accepts an options object', () => {
        const state = new State(true);
        const element = render(Toggle({ label: 'Opt', isOn: state.binding }));
        expect(element.children[1].getAttribute('aria-checked')).toBe('true');
      });

      it('should render a div for switch style', () => {
        const state = new State(false);
        const toggle = Toggle(state.binding);
        const element = render(toggle);
        expect(element.tagName).toBe('DIV');
      });

      // #51: the switch is a native button with role="switch".
      // #51: no control suppresses the :focus-visible ring with inline styles.
      it('DisclosureGroup exposes aria-expanded and hides collapsed content', () => {
        const element = render(A11yDisclosureGroup('Details', Group(ModifierText('Body'))));
        const find = (node, test) => test(node) ? node : (node.children || []).map((c) => find(c, test)).find(Boolean);
        const header = find(element, (node) => node.dataset?.disclosurePart === 'header');
        const content = find(element, (node) => node.dataset?.disclosurePart === 'content');
        expect(header.getAttribute('aria-expanded')).toBe('false');
        expect(header.getAttribute('aria-controls')).toBe(content.id);
        expect(content.inert).toBe(true);
        expect(content.getAttribute('aria-hidden')).toBe('true');
        header.click();
        expect(header.getAttribute('aria-expanded')).toBe('true');
        expect(content.inert).toBe(false);
        expect(content.getAttribute('aria-hidden')).toBe(null);
      });

      it('Menu follows the menu-button pattern and hides the closed menu', () => {
        // The Node test document has no addEventListener; Menu registers
        // outside-click and Escape listeners on it.
        const hadListener = typeof document.addEventListener === 'function';
        if (!hadListener) document.addEventListener = () => {};
        let element;
        try {
          element = render(A11yMenu('Actions', Group(ModifierText('Copy'))));
        } finally {
          if (!hadListener) delete document.addEventListener;
        }
        const find = (node, test) => test(node) ? node : (node.children || []).map((c) => find(c, test)).find(Boolean);
        const trigger = find(element, (node) => node.tagName === 'BUTTON' || node.tagName === 'button');
        const menu = find(element, (node) => node.dataset?.menuPart === 'dropdown');
        expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.getAttribute('aria-controls')).toBe(menu.id);
        expect(menu.getAttribute('role')).toBe('menu');
        expect(menu.inert).toBe(true);
        trigger.click();
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(menu.inert).toBe(false);
        expect(menu.getAttribute('aria-hidden')).toBe(null);
      });

      // #48: Menu items given as descriptors (Button, Divider) render and act.
      it('Menu renders descriptor Button and Divider items and runs the action', () => {
        const hadListener = typeof document.addEventListener === 'function';
        if (!hadListener) document.addEventListener = () => {};
        const calls = [];
        let element;
        try {
          element = render(A11yMenu('Actions',
            MenuButton('Copy', () => calls.push('copy')),
            MenuDivider(),
            MenuButton('Delete', () => calls.push('delete')).disabled(),
            MenuButton(() => calls.push('share'), ModifierText('Share')).foregroundColor('red')
          ));
        } finally {
          if (!hadListener) delete document.addEventListener;
        }
        const find = (node, test) => test(node) ? node : (node.children || []).map((c) => find(c, test)).find(Boolean);
        const menu = find(element, (node) => node.dataset?.menuPart === 'dropdown');
        const roles = menu.children.map((item) => item.getAttribute('role'));
        expect(roles).toEqual(['menuitem', 'separator', 'menuitem', 'menuitem']);
        // A label view (SwiftUI's Button(action:label:)) renders, with its tint.
        expect(find(menu.children[3], (node) => node._textContent === 'Share') ? true : false).toBe(true);
        expect(menu.children[3].style.color).toBe('red');
        menu.children[3].click();
        expect(menu.children[0].textContent).toBe('Copy');
        expect(menu.children[2].getAttribute('aria-disabled')).toBe('true');
        // No nested <button> inside a menu item.
        expect(find(menu.children[0], (node) => node.tagName === 'BUTTON') || null).toBe(null);
        menu.children[0].click();
        menu.children[2].click();
        expect(calls).toEqual(['share', 'copy']);
      });

      // #48: DisclosureGroup follows outside writes to its binding.
      it('DisclosureGroup follows writes to isExpanded and renders descriptor content', () => {
        const expanded = new State(false);
        const root = document.createElement('div');
        document.body.appendChild(root);
        const previousRAF = globalThis.requestAnimationFrame;
        globalThis.requestAnimationFrame = (fn) => fn();
        try {
          const app = App(() => A11yDisclosureGroup(expanded.binding, { label: 'More' }, ModifierText('Hidden detail'))).mount(root);
          const find = (node, test) => test(node) ? node : (node.children || []).map((c) => find(c, test)).find(Boolean);
          const header = find(root, (node) => node.getAttribute?.('aria-expanded') !== null && node.getAttribute?.('aria-expanded') !== undefined);
          const detail = find(root, (node) => node._textContent === 'Hidden detail');
          expect(Boolean(detail)).toBe(true);
          expect(header.getAttribute('aria-expanded')).toBe('false');
          expanded.value = true;
          Scheduler.flushSync();
          expect(header.getAttribute('aria-expanded')).toBe('true');
          header.click();
          Scheduler.flushSync();
          expect(expanded.value).toBe(false);
          expect(header.getAttribute('aria-expanded')).toBe('false');
          app.unmount();
        } finally {
          globalThis.requestAnimationFrame = previousRAF;
          root.remove();
        }
      });

      // #48: controls are view descriptors rendered by their classes.
      it('controls are descriptors with the full modifier table and their own methods', () => {
        const on = new State(true);
        const text = new State('hi');
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => VStack(
          Toggle('Wi-Fi', on.binding).padding(4).toggleStyle('checkbox').background('red').padding(2),
          TextField('Name', text.binding).textFieldStyle('plain').accessibilityIdentifier('name-field')
        )).mount(root);
        const [toggleLayer, field] = root.children[0].children;
        // Ordered layers apply to a control like any view (#50).
        expect(toggleLayer.dataset.modifierLayer).toBe('');
        expect(toggleLayer.style.padding).toBe('2px');
        const toggle = toggleLayer.children[0];
        expect(toggle.dataset.view).toBe('Toggle');
        expect(toggle.style.padding).toBe('4px');
        // toggleStyle after padding still reached the control.
        const find = (node, test) => test(node) ? node : (node.children || []).map((c) => find(c, test)).find(Boolean);
        expect(Boolean(find(toggle, (node) => node.tagName === 'INPUT' && node.type === 'checkbox'))).toBe(true);
        expect(field.getAttribute('data-accessibility-identifier')).toBe('name-field');
        app.unmount();
        root.remove();
      });

      it('form controls leave the focus ring to :focus-visible', () => {
        const { Slider, DatePicker } = focusRingControls;
        const all = (node, out = []) => { out.push(node); (node.children || []).forEach((c) => all(c, out)); return out; };
        const rendered = [
          render(Slider(new State(0.5).binding)),
          render(DatePicker('Date', new State(new Date(0)).binding)),
          render(TextField('Name', new State('').binding).textFieldStyle('plain')),
          render(Picker('Pick', new State('a').binding, ModifierText('A').tag('a'))),
          render(Picker('Pick', new State('a').binding, ModifierText('A').tag('a')).pickerStyle(PickerStyle.segmented)),
        ];
        for (const root of rendered) {
          for (const node of all(root)) expect(node.style?.outline || '').toBe('');
        }
      });

      it('renders the switch as a labelled button with role switch and aria-checked', () => {
        const state = new State(false);
        const element = render(Toggle('Wi-Fi', state.binding));
        const find = (node, test) => test(node) ? node : (node.children || []).map((c) => find(c, test)).find(Boolean);
        const button = find(element, (node) => node.tagName === 'BUTTON' || node.tagName === 'button');
        expect(Boolean(button)).toBe(true);
        expect(button.getAttribute('role')).toBe('switch');
        expect(button.getAttribute('aria-checked')).toBe('false');
        const label = find(element, (node) => node._textContent === 'Wi-Fi');
        expect(button.getAttribute('aria-labelledby')).toBe(label.id);
        button.click();
        Scheduler.flushSync();
        expect(state.value).toBe(true);
        expect(button.getAttribute('aria-checked')).toBe('true');
      });

      it('a disabled switch is a disabled button', () => {
        const state = new State(false);
        const element = render(Toggle('Off', state.binding).disabled(true));
        const find = (node, test) => test(node) ? node : (node.children || []).map((c) => find(c, test)).find(Boolean);
        const button = find(element, (node) => node.tagName === 'BUTTON' || node.tagName === 'button');
        expect(button.disabled).toBe(true);
        expect(button.getAttribute('aria-disabled')).toBe('true');
      });

      it('should set data-view to Toggle', () => {
        const state = new State(false);
        const toggle = Toggle(state.binding);
        const element = render(toggle);
        expect(element.dataset.view).toBe('Toggle');
      });

      it('should update binding when clicked', () => {
        const state = new State(false);
        const toggle = Toggle(state.binding);
        const element = render(toggle);

        element.click();

        expect(state.value).toBe(true);
      });

      it('should not toggle when disabled', () => {
        const state = new State(false);
        const toggle = Toggle(state.binding).disabled();
        const element = render(toggle);

        element.click();

        expect(state.value).toBe(false);
      });

      it('should render checkbox style', () => {
        const state = new State(false);
        const toggle = Toggle(state.binding).toggleStyle('checkbox');
        const element = render(toggle);
        expect(element.tagName).toBe('LABEL');
      });

      it('should render button style', () => {
        const state = new State(false);
        const toggle = Toggle('Toggle', state.binding).toggleStyle('button');
        const element = render(toggle);
        expect(element.tagName).toBe('BUTTON');
      });
    });

    // Restored modifiers on descriptor views: gestures, animation, mask,
    // contentShape (#48, #50). docs/parity-audit.md lists the gaps.
    const GestureModule = await import('./src/Gesture/Gesture.js');
    const AnimationModule = await import('./src/Animation/Animation.js');
    const { Circle: ParityCircle, Rectangle: ParityRectangle, RoundedRectangle: ParityRoundedRectangle } = await import('./src/Shape/Shape.js');
    const { LinearGradient: ParityLinearGradient } = await import('./src/Graphic/Gradient.js');
    const { Toggle: ParityToggle } = await import('./src/View/Control/Toggle.js');
    const { DatePicker: ParityDatePicker } = await import('./src/View/Control/DatePicker.js');
    const { ColorPicker: ParityColorPicker } = await import('./src/View/Control/ColorPicker.js');
    const { Color: ParityColor } = await import('./src/Graphic/Color.js');
    await import('./src/runtime.js');
    const mouse = (type, x, y) => Object.assign(new MockEvent(type), { clientX: x, clientY: y });
    const touch = (type, points) => Object.assign(new MockEvent(type), {
      touches: points.map(([x, y]) => ({ clientX: x, clientY: y })),
      cancelable: true,
    });
    const findAll = (node, test, out = []) => {
      if (test(node)) out.push(node);
      (node.children || []).forEach((child) => findAll(child, test, out));
      return out;
    };

    describe('Descriptor parity: restored legacy modifiers', () => {
      const RESTORED = ['animation', 'transition', 'matchedGeometryEffect', 'gesture',
        'onLongPressGesture', 'onDrag', 'mask', 'contentShape'];

      it('every descriptor family has the restored modifiers, and they survive chaining', () => {
        const views = {
          Text: ModifierText('a'),
          VStack: VStack(ModifierText('a')),
          Button: Button('b', () => {}),
          Toggle: ParityToggle('t', new State(false).binding),
          Picker: Picker('p', new State(1).binding, ModifierText('One').tag(1)),
          Stepper: Stepper('s', new State(0).binding),
          ChainedText: ModifierText('a').padding(4).bold(),
        };
        for (const [name, view] of Object.entries(views)) {
          for (const method of RESTORED) {
            if (typeof view[method] !== 'function') throw new Error(`${name} lacks .${method}()`);
          }
        }
        expect(Object.isFrozen(ModifierText('a').gesture(GestureModule.TapGesture()))).toBe(true);
      });

      it('the legacy View class still has the same modifiers', () => {
        for (const method of RESTORED) {
          expect(typeof LegacyView.prototype[method]).toBe('function');
        }
      });

      it('.gesture(TapGesture()) fires onEnded on click; TapGesture(2) needs two clicks', () => {
        const taps = [];
        const single = render(ModifierText('tap').gesture(GestureModule.TapGesture().onEnded(() => taps.push('single'))));
        single.dispatchEvent(mouse('click', 1, 2));
        const double = render(ModifierText('tap').gesture(GestureModule.TapGesture(2).onEnded(() => taps.push('double'))));
        double.dispatchEvent(mouse('click', 0, 0));
        expect(taps).toEqual(['single']);
        double.dispatchEvent(mouse('click', 0, 0));
        expect(taps).toEqual(['single', 'double']);
      });

      it('.onDrag reports translation through onChanged and onEnded', () => {
        const changed = [];
        let ended = null;
        const element = render(VStack(ModifierText('drag')).onDrag((v) => changed.push(v.translation), (v) => { ended = v.translation; }));
        expect(element.style.cursor).toBe('grab');
        element.dispatchEvent(mouse('mousedown', 10, 10));
        document.dispatchEvent(mouse('mousemove', 13, 10)); // below minimumDistance
        expect(changed.length).toBe(0);
        document.dispatchEvent(mouse('mousemove', 40, 30));
        document.dispatchEvent(mouse('mouseup', 40, 30));
        expect(changed).toEqual([{ width: 30, height: 20 }]);
        expect(ended).toEqual({ width: 30, height: 20 });
      });

      it('one gesture attached to two elements keeps separate state per element', () => {
        const ends = [];
        const drag = GestureModule.DragGesture({ minimumDistance: 0 }).onEnded((v) => ends.push(v.startLocation.x));
        const view = ModifierText('x').gesture(drag);
        const a = render(view);
        const b = render(view);
        a.dispatchEvent(mouse('mousedown', 1, 0));
        document.dispatchEvent(mouse('mousemove', 5, 0));
        document.dispatchEvent(mouse('mouseup', 5, 0));
        expect(ends).toEqual([1]);
        b.dispatchEvent(mouse('mousedown', 7, 0));
        document.dispatchEvent(mouse('mousemove', 9, 0));
        document.dispatchEvent(mouse('mouseup', 9, 0));
        expect(ends).toEqual([1, 7]);
      });

      it('MagnificationGesture and RotationGesture follow two touches', () => {
        let scale = null;
        let angle = null;
        const pinch = render(ModifierText('p').gesture(GestureModule.MagnificationGesture().onEnded((v) => { scale = v.magnification; })));
        pinch.dispatchEvent(touch('touchstart', [[0, 0], [10, 0]]));
        pinch.dispatchEvent(touch('touchmove', [[0, 0], [20, 0]]));
        pinch.dispatchEvent(touch('touchend', []));
        expect(scale).toBe(2);
        const rotate = render(ModifierText('r').gesture(GestureModule.RotationGesture().onEnded((v) => { angle = v.rotation; })));
        rotate.dispatchEvent(touch('touchstart', [[0, 0], [10, 0]]));
        rotate.dispatchEvent(touch('touchmove', [[0, 0], [0, 10]]));
        rotate.dispatchEvent(touch('touchend', []));
        expect(Math.round(angle * 1000) / 1000).toBe(Math.round((Math.PI / 2) * 1000) / 1000);
      });

      it('gesture listeners are removed when the owner is disposed', () => {
        let taps = 0;
        let element = null;
        const dispose = Signal.createRoot((d) => {
          element = render(ModifierText('t').gesture(GestureModule.TapGesture().onEnded(() => { taps++; })));
          return d;
        });
        element.dispatchEvent(mouse('click', 0, 0));
        dispose();
        element.dispatchEvent(mouse('click', 0, 0));
        expect(taps).toBe(1);
        expect((element._eventListeners.click || []).length).toBe(0);
      });

      it('gesture listeners are removed when the element is released to the pool, including document listeners', () => {
        ElementPool.clearPools();
        const before = (document._eventListeners.mousemove || []).length;
        let taps = 0;
        const element = render(ModifierText('t').gesture(GestureModule.TapGesture().onEnded(() => { taps++; })));
        const dragged = render(ModifierText('d').onDrag(() => {}));
        expect((document._eventListeners.mousemove || []).length).toBe(before + 1);
        ElementPool.releaseElement(element);
        ElementPool.releaseElement(dragged);
        element.dispatchEvent(mouse('click', 0, 0));
        expect(taps).toBe(0);
        expect((document._eventListeners.mousemove || []).length).toBe(before);
      });

      it('.animation sets a CSS transition from the Animation; .animation(null) turns it off', () => {
        const animated = render(ModifierText('a').opacity(0.5).animation(AnimationModule.Animation.easeInOut(0.3)));
        expect(animated.style.transition).toBe(AnimationModule.Animation.easeInOut(0.3).toCSS());
        expect(render(ModifierText('a').animation(null)).style.transition).toBe('none');
        expect(render(ModifierText('a').animation()).style.transition).toBe(AnimationModule.Animation.default.toCSS());
      });

      it('.matchedGeometryEffect names the view transition from the namespace', () => {
        const ns = AnimationModule.Namespace();
        const element = render(ModifierText('hero').matchedGeometryEffect('card', ns, { isSource: false }));
        expect(element.style.viewTransitionName).toBe(ns.name('card'));
        expect(element._matchedGeometry.isSource).toBe(false);
      });

      it('.transition outside withAnimation leaves the view at its normal styles', () => {
        const element = render(ModifierText('t').transition(AnimationModule.AnyTransition.opacity));
        expect(element.style.opacity === undefined || element.style.opacity === '').toBe(true);
        expect(element._swiftuiTransition instanceof AnimationModule.AnyTransition).toBe(true);
      });

      it('.mask clips to a shape, and a gradient masks with mask-image', () => {
        expect(render(ModifierText('m').mask(ParityCircle())).style.clipPath).toBe('circle(50%)');
        expect(render(ModifierText('m').mask('capsule')).style.clipPath).toBe('inset(0 round 9999px)');
        expect(render(ModifierText('m').mask(ParityRoundedRectangle({ cornerRadius: 6 }))).style.clipPath).toBe('inset(0 round 6px)');
        // clipShape read the Shape view's cornerRadius() method as the radius.
        expect(render(ModifierText('m').clipShape(ParityRoundedRectangle({ cornerRadius: 6 }))).style.borderRadius).toBe('6px');
        const gradient = ParityLinearGradient([ParityColor.black, ParityColor.clear]);
        const masked = render(ModifierText('m').mask(gradient));
        expect(masked.style.maskImage).toBe(gradient.css());
      });

      it('.mask orders with drawing modifiers: a background after the mask is not masked', () => {
        const inside = render(ModifierText('m').background('red').mask(ParityCircle()));
        expect(inside.style.clipPath).toBe('circle(50%)');
        expect(inside.style.background || inside.style.backgroundColor).toBeTruthy();
        const outside = render(ModifierText('m').mask(ParityCircle()).background('red'));
        expect(outside.dataset.modifierLayer).toBe('');
        expect(outside.style.clipPath === undefined || outside.style.clipPath === '').toBe(true);
        expect(outside.children[0].style.clipPath).toBe('circle(50%)');
      });

      it('.contentShape makes the box hit-testable; a rectangle does not clip, a circle rounds', () => {
        const rect = render(ModifierText('c').contentShape(ParityRectangle()));
        expect(rect.style.pointerEvents).toBe('auto');
        expect(rect.style.overflow === undefined || rect.style.overflow === '').toBe(true);
        const round = render(ModifierText('c').contentShape(ParityCircle()));
        expect(round.style.borderRadius).toBe('50%');
      });
    });

    describe('Descriptor parity: controls follow binding writes made elsewhere', () => {
      const owned = (view) => {
        let element = null;
        const dispose = Signal.createRoot((d) => { element = render(view); return d; });
        return { element, dispose };
      };

      it('Picker (menu, segmented, inline) shows a selection written elsewhere', () => {
        const flavor = new State('a');
        const options = () => [ModifierText('A').tag('a'), ModifierText('B').tag('b')];
        const menu = owned(Picker('F', flavor.binding, ...options()));
        const segmented = owned(Picker('F', flavor.binding, ...options()).pickerStyle(PickerStyle.segmented));
        const inline = owned(Picker('F', flavor.binding, ...options()).pickerStyle(PickerStyle.inline));
        flavor.value = 'b';
        Scheduler.flushSync();
        const select = findAll(menu.element, (n) => n.tagName === 'SELECT')[0];
        expect(select.selectedIndex).toBe(1);
        const radios = findAll(segmented.element, (n) => n.getAttribute && n.getAttribute('role') === 'radio');
        expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true']);
        const marks = inline.element.children.map((row) => row.children[0].textContent);
        expect(marks).toEqual(['', '✓']);
        menu.dispose(); segmented.dispose(); inline.dispose();
      });

      it('Stepper dims the + button when the value reaches max from elsewhere', () => {
        const count = new State(0);
        const { element, dispose } = owned(Stepper('Count', count.binding, { in: [0, 3] }));
        const buttons = findAll(element, (n) => n.tagName === 'BUTTON');
        expect(buttons[1].style.opacity).toBe('1');
        count.value = 3;
        Scheduler.flushSync();
        expect(buttons[1].style.opacity).toBe('0.3');
        expect(buttons[0].style.opacity).toBe('1');
        dispose();
      });

      it('Stepper disables the button at a range limit, not only dims it', () => {
        const count = new State(0);
        const { element, dispose } = owned(Stepper('Count', count.binding, { in: [0, 1] }));
        const [minus, plus] = findAll(element, (n) => n.tagName === 'BUTTON');
        // `disabled` stops keyboard activation and is exposed to assistive technology.
        expect(minus.disabled).toBe(true);
        expect(plus.disabled).toBe(false);
        expect(minus.style.pointerEvents || '').toBe('');
        count.value = 1;
        Scheduler.flushSync();
        expect([minus.disabled, plus.disabled]).toEqual([false, true]);
        expect(plus.style.opacity).toBe('0.3');
        dispose();
      });

      it('DatePicker and ColorPicker show values written elsewhere', () => {
        const date = new State(new Date(2026, 0, 2));
        const color = new State(ParityColor.hex('#112233'));
        const dp = owned(ParityDatePicker('Date', date.binding));
        const cp = owned(ParityColorPicker('Color', color.binding));
        date.value = new Date(2026, 4, 6);
        color.value = ParityColor.hex('#445566');
        Scheduler.flushSync();
        const input = findAll(dp.element, (n) => n.tagName === 'INPUT')[0];
        expect(input.value).toBe('2026-05-06');
        const colorInput = findAll(cp.element, (n) => n.tagName === 'INPUT')[0];
        expect(colorInput.value.toLowerCase()).toBe('#445566');
        dp.dispose(); cp.dispose();
      });
    });

    {
      const previousRAF = globalThis.requestAnimationFrame;
      globalThis.requestAnimationFrame = (callback) => setTimeout(callback, 0);
      await itAsync('.transition inserted inside withAnimation starts at the insertion styles and animates back', async () => {
        let element = null;
        await AnimationModule.withAnimation(AnimationModule.Animation.linear(0.01), () => {
          element = render(ModifierText('t').opacity(0.8).transition(AnimationModule.AnyTransition.opacity));
          if (element.style.opacity !== '0') throw new Error(`expected insertion opacity 0, got ${element.style.opacity}`);
        });
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(element.style.opacity).toBe('0.8');
        expect(element.style.transition).toBe(AnimationModule.Animation.linear(0.01).toCSS());
      });
      globalThis.requestAnimationFrame = previousRAF;
    }

    await itAsync('.onLongPressGesture fires after minimumDuration, and a release before that cancels it', async () => {
      let presses = 0;
      const element = render(ModifierText('hold').onLongPressGesture(() => { presses++; }, { minimumDuration: 0.01 }));
      element.dispatchEvent(mouse('mousedown', 0, 0));
      element.dispatchEvent(mouse('mouseup', 0, 0));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(presses).toBe(0);
      element.dispatchEvent(mouse('mousedown', 0, 0));
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(presses).toBe(1);
    });

    // #48: containers, navigation, shapes and the other former View
    // subclasses are descriptors with their own renderers.
    {
      const { isDescriptor: isContainerDescriptor } = await import('./src/Core/ViewDescriptor.js');
      const { NavigationPath } = await import('./src/View/Navigation/NavigationPath.js');
      const { BackButton } = await import('./src/View/Navigation/NavigationStack.js');
      const { NavigationSplitView } = await import('./src/View/Navigation/NavigationSplitView.js');
      const containers = {
        ...(await import('./src/View/Container/Form.js')),
        ...(await import('./src/View/Container/ScrollView.js')),
        ...(await import('./src/Layout/Grid.js')),
        ...(await import('./src/Layout/Stack/LazyStack.js')),
        ...(await import('./src/Layout/GeometryReader.js')),
        ...(await import('./src/Layout/ViewThatFits.js')),
        ...(await import('./src/View/Label.js')),
        ...(await import('./src/View/Image.js')),
        ...(await import('./src/Shape/Shape.js')),
        ...(await import('./src/Graphic/Gradient.js')),
        ...(await import('./src/App/WindowGroup.js')),
        ...(await import('./src/Core/ViewBuilder.js')),
      };
      const textOf = (node) => (node._textContent ?? '') + (node.children || []).map(textOf).join('');
      const findNode = (node, test) => test(node) ? node : (node.children || []).map((child) => findNode(child, test)).find(Boolean);
      const mountView = (factory) => {
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(factory).mount(root);
        return { root, done: () => { app.unmount(); root.remove(); } };
      };

      describe('Containers are descriptors (#48)', () => {
        it('every former View subclass factory returns a frozen descriptor with the shared modifiers', () => {
          const c = containers;
          const views = [
            Group(ModifierText('a')), A11yList(ModifierText('a')), c.Section(ModifierText('a')), c.Form(ModifierText('a')),
            c.ScrollView(ModifierText('a')), A11yDisclosureGroup('d', ModifierText('a')), A11yMenu('m', ModifierText('a')),
            TabView(ModifierText('a')), NavigationStack(ModifierText('a')), NavigationLink('l', ModifierText('a')),
            BackButton(), NavigationSplitView({ sidebar: () => ModifierText('s'), detail: () => ModifierText('d') }),
            c.Label('l', { systemImage: 'star' }), c.Image('/a.png'), c.Image.systemName('star'), c.Rectangle(), c.Circle(),
            c.RoundedRectangle(4), c.Capsule(), c.Ellipse(), c.UnevenRoundedRectangle({}), c.Path((p) => p.move({ x: 0, y: 0 })),
            c.Grid(c.GridRow(ModifierText('a'))), c.LazyVGrid({}, ModifierText('a')), c.LazyHGrid({}, ModifierText('a')),
            c.LazyVStack(ModifierText('a')), c.LazyHStack(ModifierText('a')), c.GeometryReader(() => ModifierText('a')),
            c.ViewThatFits(ModifierText('a')), c.LinearGradient(['red', 'blue']), c.WindowGroup(ModifierText('a')),
            c.Settings(ModifierText('a')), c.DocumentGroup('doc', () => ModifierText('a')), c.EmptyView(), c.AnyView(ModifierText('a')),
          ];
          for (const view of views) {
            expect(isContainerDescriptor(view)).toBe(true);
            expect(Object.isFrozen(view)).toBe(true);
            expect(typeof view.padding).toBe('function');
            expect(typeof view.gesture).toBe('function');
          }
        });

        it('their own methods return new descriptors and keep the original unchanged', () => {
          const list = A11yList(ModifierText('a'));
          const inset = list.listStyle('inset').padding(4);
          expect(list.props.listStyle).toBe('automatic');
          expect(inset.props.listStyle).toBe('inset');
          const circle = containers.Circle();
          expect(circle.fill('red').props.fill).toBe('red');
          expect(circle.props.fill).toBe(null);
          expect(containers.LinearGradient(['red', 'blue']).css()).toBe('linear-gradient(to bottom, red, blue)');
          expect(containers.ScrollView(ModifierText('a')).pagingEnabled().props.paging).toBe(true);
        });

        it('a Section renders its header, rows and footer; a Path its commands', () => {
          const section = render(containers.Section({ header: 'Head', footer: () => ModifierText('Foot') }, ModifierText('One'), ModifierText('Two')));
          expect(section.children.map((part) => part.dataset.sectionPart)).toEqual(['header', 'content', 'footer']);
          expect(section.children[1].children.length).toBe(2);
          expect(textOf(section)).toBe('HeadOneTwoFoot');
          const path = render(containers.Path((p) => { p.move({ x: 0, y: 0 }); p.addLine({ x: 10, y: 0 }); p.closeSubpath(); }).stroke('red', 2));
          expect(path.children[0].getAttribute('d')).toBe('M 0 0 L 10 0 Z');
          expect(path.children[0].getAttribute('stroke-width')).toBe('2');
        });

        it('TabView takes a descriptor as its first tab when there is no selection', () => {
          const element = render(TabView(ModifierText('First').tabItem(() => ModifierText('1')), ModifierText('Second')));
          const tabBar = element.children.find((child) => child.dataset.tabviewPart === 'tabbar');
          expect(tabBar.children.length).toBe(2);
          expect(textOf(element.children[0])).toBe('First');
        });

        it('TabView follows writes to its selection made elsewhere, in both styles', () => {
          const selection = new State('a');
          const tabs = () => [ModifierText('Alpha').tag('a'), ModifierText('Beta').tag('b')];
          const bar = mountView(() => TabView(selection, ...tabs()));
          const pages = mountView(() => TabView(selection, ...tabs()).tabViewStyle(TabViewStyle.page));
          selection.value = 'b';
          Scheduler.flushSync();
          const content = bar.root.children[0].children[0];
          expect(textOf(content)).toBe('Beta');
          const buttons = bar.root.children[0].children[1].children;
          expect(buttons.map((button) => button.getAttribute('aria-selected'))).toEqual(['false', 'true']);
          const dots = pages.root.children[0].children[1].children;
          expect(dots.map((dot) => dot.getAttribute('aria-selected'))).toEqual(['false', 'true']);
          bar.done();
          pages.done();
          // Unmounted: a later write renders nothing.
          const before = content.children.length;
          selection.value = 'a';
          Scheduler.flushSync();
          expect(content.children.length).toBe(before);
        });

        it('NavigationStack follows a NavigationPath through its navigationDestination', () => {
          const path = new NavigationPath();
          const view = mountView(() => NavigationStack(ModifierText('Home'), { path, transitionStyle: 'none' })
            .navigationDestination('number', (value) => VStack(ModifierText(`Item ${value}`), BackButton())));
          const stack = findNode(view.root, (node) => node.dataset?.view === 'NavigationStack').children[0];
          path.append(7);
          expect(textOf(stack)).toBe('Item 7‹ Back');
          findNode(stack, (node) => node.dataset?.view === 'BackButton').click();
          expect(path.count).toBe(0);
          expect(textOf(stack)).toBe('Home');
          view.done();
          // Unmounted: the stack no longer follows the path.
          const before = stack.children.length;
          path.append(8);
          expect(stack.children.length).toBe(before);
        });

        it('Menu and NavigationSplitView remove their document and window listeners on unmount', () => {
          const listeners = new Map();
          const target = (object) => {
            const saved = [object.addEventListener, object.removeEventListener];
            object.addEventListener = (type, fn) => listeners.set(fn, type);
            object.removeEventListener = (type, fn) => listeners.delete(fn);
            return () => { [object.addEventListener, object.removeEventListener] = saved; };
          };
          const restoreDocument = target(document);
          const hadWindow = 'window' in globalThis;
          if (!hadWindow) globalThis.window = { innerWidth: 1024 };
          const restoreWindow = target(globalThis.window);
          try {
            const view = mountView(() => VStack(
              A11yMenu('Actions', MenuButton('Copy', () => {})),
              NavigationSplitView({ sidebar: () => ModifierText('Side'), detail: () => ModifierText('Detail') })
            ));
            expect(listeners.size).toBe(3);
            view.done();
            expect(listeners.size).toBe(0);
          } finally {
            restoreDocument();
            restoreWindow();
            if (!hadWindow) delete globalThis.window;
          }
        });

        it('a user-defined View subclass gets one deprecation warning in development', () => {
          if (!DEV_BUILD) return; // compiled out of the optimized build
          const warnings = [];
          const previousWarn = console.warn;
          console.warn = (message) => warnings.push(String(message));
          try {
            class Card extends LegacyView {}
            class Badge extends LegacyView {}
            new Card();
            new Card();
            new Badge();
          } finally {
            console.warn = previousWarn;
          }
          expect(warnings.length).toBe(1);
          expect(warnings[0].includes('Card extends the deprecated View class')).toBe(true);
        });

        it('a legacy View subclass renders its modifiers through the descriptor pipeline', () => {
          const tags = [];
          const legacy = new LegacyGroup(ModifierText('x')).padding(8).tag('t').onTapGesture(() => tags.push('tap'));
          const element = render(legacy);
          expect(element.style.padding).toBe('8px');
          expect(element.style.cursor).toBe('pointer');
          // .tag(_:) is a descriptor modifier, read by List, Picker and TabView.
          const list = render(A11yList({ selection: new State(null).binding }, legacy));
          expect(list.children[0]._listId).toBe('t');
        });
      });
    }

    const ChartsModule = await import('./src/Charts/index.js');
    const { value: plot } = ChartsModule;
    const { isDescriptor: isChartDescriptor } = await import('./src/Core/ViewDescriptor.js');
    describe('Charts are descriptors (#48)', () => {
      const C = ChartsModule;
      const tagsOf = (element) => findAll(element, (n) => n.namespaceURI === 'http://www.w3.org/2000/svg').map((n) => n.tagName.toLowerCase());
      const sales = [{ m: 'Jan', v: 10 }, { m: 'Feb', v: 20 }];

      it('Chart and every mark return frozen descriptors with the shared modifiers', () => {
        const x = plot('X', 1);
        const y = plot('Y', 2);
        const views = [
          C.Chart(sales, (item) => C.BarMark({ x: plot('M', item.m), y: plot('V', item.v) })),
          C.BarMark({ x, y }), C.LineMark({ x, y }), C.AreaMark({ x, y }), C.PointMark({ x, y }),
          C.RuleMark({ y }), C.RectangleMark({ x, y }), C.SectorMark({ angle: x }),
        ];
        expect(views.map((view) => view.type)).toEqual(['Chart', 'BarMark', 'LineMark', 'AreaMark', 'PointMark', 'RuleMark', 'RectangleMark', 'SectorMark']);
        for (const view of views) {
          expect(isChartDescriptor(view)).toBe(true);
          expect(Object.isFrozen(view)).toBe(true);
          expect(typeof view.padding).toBe('function');
        }
        expect(C.createChart).toBe(C.Chart);
        expect('Mark' in ChartsModule).toBe(false);
      });

      it('mark and chart methods return new descriptors and keep the original unchanged', () => {
        const bar = C.BarMark({ x: plot('M', 'a'), y: plot('V', 1) });
        const styled = bar.foregroundStyle('red').cornerRadius(4).opacity(0.5);
        expect([styled.props.foregroundStyle, styled.props.cornerRadius, styled.props.opacity]).toEqual(['red', 4, 0.5]);
        expect([bar.props.foregroundStyle, bar.props.cornerRadius, bar.props.opacity]).toEqual([null, 0, 1]);
        expect(styled.modifiers.length).toBe(0);
        expect(bar.foregroundStyle({ by: plot('S', 'a') }).props.foregroundStyleField.rawValue).toBe('a');
        expect(C.RuleMark({}).lineStyle({ dash: [5, 5] }).props.lineStyle).toEqual({ lineWidth: 1, dash: [5, 5] });
        const chart = C.Chart([bar]);
        const configured = chart.frame({ width: 500 }).chartYScale({ domain: [0, 10] }).chartXAxis('hidden').chartLegend('visible');
        expect([configured.props.width, configured.props.height]).toEqual([500, 300]);
        expect(configured.props.yDomain).toEqual([0, 10]);
        expect(configured.props.xAxis.visible).toBe(false);
        expect(configured.props.legend.visible).toBe(true);
        expect([chart.props.width, chart.props.xAxis.visible, chart.props.yDomain]).toEqual([400, true, null]);
      });

      it('draws a bar chart: grid, bars, axes, and the shared modifiers on the container', () => {
        const element = render(C.Chart(sales, (item) =>
          C.BarMark({ x: plot('M', item.m), y: plot('V', item.v) }).foregroundStyle('#f00').cornerRadius(2),
        ).frame({ width: 300, height: 200 }).padding(8));
        expect(element.dataset.view).toBe('Chart');
        expect(element.style.width).toBe('300px');
        expect(element.style.padding).toBe('8px');
        const root = element.children[0];
        expect([root.getAttribute('width'), root.getAttribute('height')]).toEqual(['300', '200']);
        const bars = findAll(root, (n) => n.tagName === 'RECT');
        expect(bars.length).toBe(2);
        expect(bars.map((bar) => [bar.getAttribute('fill'), bar.getAttribute('rx')])).toEqual([['#f00', '2'], ['#f00', '2']]);
        // The taller bar reaches the top of the plot area.
        expect(bars[1].getAttribute('y')).toBe('0');
        const labels = findAll(root, (n) => n.tagName === 'TEXT').map((n) => n.textContent);
        expect(labels.slice(0, 2)).toEqual(['Jan', 'Feb']);
        // One series: no legend.
        expect(element.children.length).toBe(1);
      });

      it('draws marks given directly, series lines, a legend and a pie', () => {
        const direct = render(C.Chart([C.BarMark({ x: plot('M', 'a'), y: plot('V', 5) }), C.RuleMark({ y: plot('T', 3) }).lineStyle({ dash: [5, 5] })]));
        expect(tagsOf(direct).filter((tag) => tag === 'rect').length).toBe(1);
        const rule = findAll(direct, (n) => n.getAttribute && n.getAttribute('stroke-dasharray'))[0];
        expect(rule.getAttribute('stroke-dasharray')).toBe('5,5');

        const temps = [['SF', 1, 5], ['SF', 2, 6], ['NY', 1, 2], ['NY', 2, 8]];
        const lines = render(C.Chart(temps, ([city, day, t]) =>
          C.LineMark({ x: plot('Day', day), y: plot('T', t) }).foregroundStyle({ by: plot('City', city) })));
        const paths = findAll(lines, (n) => n.tagName === 'PATH');
        expect(paths.map((path) => path.getAttribute('stroke'))).toEqual(['#007AFF', '#34C759']);
        const legend = lines.children[1];
        expect(legend.children.map((item) => item.children[1].textContent)).toEqual(['SF', 'NY']);

        const pie = render(C.Chart([['A', 1], ['B', 3]], ([name, share]) =>
          C.SectorMark({ angle: plot('Share', share), innerRadius: C.MarkDimension.ratio(0.5) }).foregroundStyle({ by: plot('Name', name) })));
        const sectors = findAll(pie, (n) => n.tagName === 'PATH');
        expect(sectors.map((sector) => sector.getAttribute('fill'))).toEqual(['#007AFF', '#34C759']);
        expect(sectors[0].getAttribute('d').startsWith('M ')).toBe(true);
        expect(tagsOf(pie).includes('g')).toBe(false);
      });

      it('a mark on its own renders as a one-mark chart', () => {
        const element = render(C.PointMark({ x: plot('X', 1), y: plot('Y', 1) }).symbol('square'));
        expect(element.dataset.view).toBe('PointMark');
        expect(tagsOf(element).includes('rect')).toBe(true);
      });

      it('redraws when a State its data or marks read changes, and stops when disposed', () => {
        const rows = new State([{ m: 'a', v: 1 }]);
        let element = null;
        const dispose = Signal.createRoot((d) => {
          element = render(C.Chart(rows, (item) => C.BarMark({ x: plot('M', item.m), y: plot('V', item.v) })));
          return d;
        });
        const bars = () => findAll(element, (n) => n.tagName === 'RECT').length;
        expect(bars()).toBe(1);
        rows.value = [{ m: 'a', v: 1 }, { m: 'b', v: 2 }, { m: 'c', v: 3 }];
        Scheduler.flushSync();
        expect(bars()).toBe(3);
        expect(element.children.length).toBe(1);

        const target = new State(2);
        let ruled = null;
        const disposeRule = Signal.createRoot((d) => {
          ruled = render(C.Chart(() => [C.BarMark({ x: plot('M', 'a'), y: plot('V', 4) }), C.RuleMark({ y: plot('T', target.value) })]));
          return d;
        });
        const ruleY = () => findAll(ruled, (n) => n.tagName === 'LINE' && n.getAttribute('stroke') === '#999999')[0].getAttribute('y1');
        const before = ruleY();
        target.value = 3;
        Scheduler.flushSync();
        expect(ruleY() !== before).toBe(true);

        dispose();
        disposeRule();
        rows.value = [];
        Scheduler.flushSync();
        expect(bars()).toBe(3);
      });
    });

    // Gesture composition (#50): .simultaneousGesture, .highPriorityGesture,
    // .gesture(_:including:).
    describe('Gesture composition: simultaneous, high priority, GestureMask', () => {
      const { TapGesture, DragGesture, GestureMask, gestureAllowed } = GestureModule;
      const tap = (log, name) => TapGesture().onEnded(() => log.push(name));
      const mountAttached = (factory) => {
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(factory).mount(root);
        return { root, teardown: () => { app.unmount(); root.remove(); } };
      };
      const firstText = (root) => findAll(root, (n) => n.dataset?.view === 'Text')[0];

      it('every descriptor and the legacy View have simultaneousGesture and highPriorityGesture', () => {
        for (const view of [ModifierText('a'), VStack(ModifierText('a')), Button('b', () => {}), ModifierText('a').padding(2).bold()]) {
          expect(typeof view.simultaneousGesture).toBe('function');
          expect(typeof view.highPriorityGesture).toBe('function');
        }
        expect(Object.isFrozen(ModifierText('a').highPriorityGesture(TapGesture()))).toBe(true);
        expect(typeof LegacyView.prototype.simultaneousGesture).toBe('function');
        expect(typeof LegacyView.prototype.highPriorityGesture).toBe('function');
      });

      it("a high-priority tap on a parent beats the child's TapGesture and onTapGesture", () => {
        const log = [];
        const { root, teardown } = mountAttached(() => VStack(
          ModifierText('child').gesture(tap(log, 'child')).onTapGesture(() => log.push('onTap'))
        ).highPriorityGesture(tap(log, 'parent')));
        firstText(root).dispatchEvent(new MockEvent('click'));
        expect(log).toEqual(['parent']);
        teardown();
      });

      it("on one view, a high-priority tap beats .gesture but not .simultaneousGesture", () => {
        const log = [];
        const element = render(ModifierText('x')
          .gesture(tap(log, 'own'))
          .highPriorityGesture(tap(log, 'high'))
          .simultaneousGesture(tap(log, 'sim')));
        element.dispatchEvent(new MockEvent('click'));
        expect(log).toEqual(['high', 'sim']);
      });

      it('without a high-priority gesture, .gesture and .simultaneousGesture both fire', () => {
        const log = [];
        const element = render(ModifierText('x').gesture(tap(log, 'own')).simultaneousGesture(tap(log, 'sim')));
        element.dispatchEvent(new MockEvent('click'));
        expect(log).toEqual(['own', 'sim']);
      });

      it('a high-priority drag on a parent keeps a child drag from starting; a child tap still fires', () => {
        const log = [];
        const childDrag = DragGesture({ minimumDistance: 0 }).onChanged(() => log.push('child drag'));
        const parentDrag = DragGesture({ minimumDistance: 0 }).onEnded((v) => log.push('parent ' + v.translation.width));
        const { root, teardown } = mountAttached(() => VStack(
          ModifierText('c').gesture(childDrag).gesture(tap(log, 'child tap'))
        ).highPriorityGesture(parentDrag));
        const child = firstText(root);
        child.dispatchEvent(mouse('mousedown', 0, 0));
        document.dispatchEvent(mouse('mousemove', 12, 0));
        document.dispatchEvent(mouse('mouseup', 12, 0));
        child.dispatchEvent(new MockEvent('click'));
        expect(log).toEqual(['parent 12', 'child tap']);
        teardown();
      });

      it('.gesture(_, { including }) masks the subviews, the gesture, or both', () => {
        const run = (including) => {
          const log = [];
          const parent = render(VStack(ModifierText('c').gesture(tap(log, 'child'))).gesture(tap(log, 'parent'), { including }));
          findAll(parent, (n) => n.dataset?.view === 'Text')[0].dispatchEvent(new MockEvent('click'));
          return log;
        };
        expect(run(GestureMask.all)).toEqual(['child', 'parent']);
        expect(run(GestureMask.gesture)).toEqual(['parent']);
        expect(run(GestureMask.subviews)).toEqual(['child']);
        expect(run(GestureMask.none)).toEqual([]);
      });

      it('claims are released with the view: the child tap works again after the parent is disposed', () => {
        const log = [];
        const child = render(ModifierText('c').gesture(tap(log, 'child')));
        let parent = null;
        const dispose = Signal.createRoot((d) => {
          parent = render(VStack(ModifierText('x')).highPriorityGesture(TapGesture()));
          return d;
        });
        parent.appendChild(child);
        expect(gestureAllowed(child, 'tap')).toBe(false);
        dispose();
        expect(gestureAllowed(child, 'tap')).toBe(true);
        child.dispatchEvent(new MockEvent('click'));
        expect(log).toEqual(['child']);
      });
    });

    // Removal transitions (#50): a removed view with a .transition stays in
    // the document while the removal animation runs.
    {
      const { AnyTransition, Animation } = AnimationModule;
      const previousRAF = globalThis.requestAnimationFrame;
      globalThis.requestAnimationFrame = (callback) => setTimeout(callback, 0);
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const mountAttached = (factory) => {
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(factory).mount(root);
        return { root, wrapper: root.children[0].children[0], teardown: () => { app.unmount(); root.remove(); } };
      };

      await itAsync('Show: a view with a transition lingers for its removal animation; effects stop at once', async () => {
        const shown = new State(true);
        const n = new State(0);
        let runs = 0;
        const fade = AnyTransition.opacity.animation(Animation.linear(0.03));
        const { wrapper, teardown } = mountAttached(() => VStack(Show(() => shown.value,
          ModifierText(() => { runs++; return 'n' + n.value; }).transition(fade))));
        const node = wrapper.children[0];
        shown.value = false;
        Scheduler.flushSync();
        expect(wrapper.children.includes(node)).toBe(true);
        expect(node.style.pointerEvents).toBe('none');
        expect(node.getAttribute('aria-hidden')).toBe('true');
        const runsAtRemoval = runs;
        n.value = 1;
        Scheduler.flushSync();
        expect(runs).toBe(runsAtRemoval);
        await wait(5);
        expect(wrapper.children.includes(node)).toBe(true);
        expect(node.style.opacity).toBe('0');
        expect(node.style.transition).toBe(Animation.linear(0.03).toCSS());
        await wait(50);
        expect(wrapper.children.includes(node)).toBe(false);
        teardown();
      });

      await itAsync('without a transition, or outside an animation, removal is immediate', async () => {
        const shown = new State(true);
        const { wrapper, teardown } = mountAttached(() => VStack(Show(() => shown.value,
          ModifierText('plain'))));
        shown.value = false;
        Scheduler.flushSync();
        expect(wrapper.children.length).toBe(0);
        teardown();
        // A transition with no animation, outside withAnimation: immediate.
        const again = new State(true);
        const second = mountAttached(() => VStack(Show(() => again.value, ModifierText('t').transition(AnyTransition.opacity))));
        again.value = false;
        Scheduler.flushSync();
        expect(second.wrapper.children.length).toBe(0);
        second.teardown();
      });

      await itAsync('withAnimation animates removal with its animation; asymmetric uses the removal half', async () => {
        const shown = new State(true);
        const slideOut = AnyTransition.asymmetric(AnyTransition.opacity, AnyTransition.move('trailing'));
        const { wrapper, teardown } = mountAttached(() => VStack(Show(() => shown.value, ModifierText('m').transition(slideOut))));
        const node = wrapper.children[0];
        await AnimationModule.withAnimation(Animation.linear(0.02), () => {
          shown.value = false;
          Scheduler.flushSync();
          expect(wrapper.children.includes(node)).toBe(true);
        });
        // withAnimation resolves after the animation's duration.
        await wait(30);
        expect(wrapper.children.includes(node)).toBe(false);
        teardown();
      });

      await itAsync('For: a removed row lingers, the others update; prefers-reduced-motion removes at once', async () => {
        const items = new State([{ id: 'a' }, { id: 'b' }]);
        const fade = AnyTransition.scale().animation(Animation.linear(0.02));
        const { wrapper, teardown } = mountAttached(() => VStack(For(() => items.value,
          (item) => ModifierText(item.id).transition(fade), (item) => item.id)));
        const rowA = wrapper.children[0];
        items.value = [items.value[1]];
        Scheduler.flushSync();
        expect(wrapper.children.includes(rowA)).toBe(true);
        await wait(40);
        expect(wrapper.children.map((row) => row.textContent)).toEqual(['b']);

        const previousWindow = globalThis.window;
        globalThis.window = { matchMedia: () => ({ matches: true }) };
        try {
          items.value = [];
          Scheduler.flushSync();
          expect(wrapper.children.length).toBe(0);
        } finally {
          globalThis.window = previousWindow;
        }
        teardown();
      });

      await itAsync('unmounting while a view lingers cancels the pending removal', async () => {
        const shown = new State(true);
        const fade = AnyTransition.opacity.animation(Animation.linear(0.02));
        const { wrapper, teardown } = mountAttached(() => VStack(Show(() => shown.value, ModifierText('x').transition(fade))));
        const node = wrapper.children[0];
        shown.value = false;
        Scheduler.flushSync();
        teardown();
        // The element went back to the pool with its container; a view that
        // reuses it must not lose it to the old timer.
        const host = document.createElement('div');
        document.body.appendChild(host);
        host.appendChild(node);
        await wait(40);
        expect(node.parentNode).toBe(host);
        host.remove();
      });

      await itAsync('NavigationStack pop: the popped screen lingers over the root for its transition', async () => {
        let stack;
        const root = document.createElement('div');
        document.body.appendChild(root);
        const app = App(() => (stack = NavigationStack(ModifierText('Home'), { transitionStyle: 'none' }))).mount(root);
        const fade = AnyTransition.opacity.animation(Animation.linear(0.02));
        stack.push(() => ModifierText('Detail').transition(fade), '', false);
        const findStack = (node) => node.dataset?.view === 'NavigationStack' ? node : (node.children || []).map(findStack).find(Boolean);
        const container = findStack(root).children[0];
        const detail = container.children[0];
        stack.pop(false);
        expect(container.children.length).toBe(2);
        expect(detail.style.position).toBe('absolute');
        await wait(40);
        expect(container.children.length).toBe(1);
        expect(container.children.includes(detail)).toBe(false);
        app.unmount();
        root.remove();
      });

      globalThis.requestAnimationFrame = previousRAF;
    }

    // .navigationTitle of a view attached later (rAF, setTimeout, await).
    await itAsync('.navigationTitle updates when a titled view is attached later, and leaves no watcher after cleanup', async () => {
      const LifecycleModuleForTitle = await import('./src/Core/LifecycleObserver.js');
      const previousObserver = globalThis.MutationObserver;
      globalThis.MutationObserver = class { observe() {} disconnect() {} };
      const previousTitle = document.title;
      document.title = 'Page';
      try {
        const first = document.createElement('div');
        document.body.appendChild(first);
        const appA = App(() => VStack(ModifierText('a')).navigationTitle('A')).mount(first);
        expect(document.title).toBe('A');

        // Rendered into a detached host, attached after an await.
        const later = document.createElement('div');
        const appB = App(() => VStack(ModifierText('b')).navigationTitle('B')).mount(later);
        await Promise.resolve();
        expect(document.title).toBe('A');
        const pending = LifecycleModuleForTitle.getLifecycleStats().pendingAppear;
        expect(pending >= 1).toBe(true);
        await new Promise((resolve) => setTimeout(resolve, 1));
        document.body.appendChild(later);
        LifecycleModuleForTitle.flushLifecycleCallbacks();
        expect(document.title).toBe('B');
        appB.unmount();
        later.remove();
        expect(document.title).toBe('A');

        // Disposed before it was ever attached: the watcher goes with it.
        const never = document.createElement('div');
        const appC = App(() => VStack(ModifierText('c')).navigationTitle('C')).mount(never);
        await Promise.resolve();
        const watching = LifecycleModuleForTitle.getLifecycleStats().pendingAppear;
        appC.unmount();
        expect(LifecycleModuleForTitle.getLifecycleStats().pendingAppear).toBe(watching - 1);
        appA.unmount();
        first.remove();
        expect(document.title).toBe('Page');
      } finally {
        LifecycleModuleForTitle.flushLifecycleCallbacks();
        globalThis.MutationObserver = previousObserver;
        document.title = previousTitle;
      }
    });

    // Summary
    console.log('\n' + '='.repeat(50));
    console.log(`\n📊 Results: ${passed} passed, ${failed} failed`);

    if (failed === 0) {
      console.log('✅ All tests passed!\n');
    } else {
      console.log('❌ Some tests failed\n');
      process.exit(1);
    }

  } catch (error) {
    console.error('Test runner error:', error);
    process.exit(1);
  }
}

runTests();
