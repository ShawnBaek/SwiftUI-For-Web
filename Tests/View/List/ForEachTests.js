/**
 * ForEach Tests
 * Tests for the ForEach list iteration component (descriptor-based API)
 */

import { describe, it, expect } from '../../TestUtils.js';
import { ForEach, Range } from '../../../src/View/List/ForEach.js';
import { TextField } from '../../../src/View/Control/TextField.js';
import { Text, AccessibilityHeadingLevel } from '../../../src/View/Text.js';
import { VStack } from '../../../src/Layout/Stack/VStack.js';
import { HStack } from '../../../src/Layout/Stack/HStack.js';
import { Show } from '../../../src/View/ControlFlow/Show.js';
import { App } from '../../../src/App/App.js';
import { State } from '../../../src/Data/State.js';
import { flushSync } from '../../../src/Core/Scheduler.js';
import { render, registerRenderer, renderKeyedRows } from '../../../src/Core/Renderer.js';
import { createDescriptor } from '../../../src/Core/ViewDescriptor.js';
import { createEffect, createRoot } from '../../../src/Data/Signal.js';
import { acquireElement, clearPools, getPoolStats, onRelease, releaseElement } from '../../../src/Core/ElementPool.js';
import { delegateEvent, initDelegation, teardownDelegation } from '../../../src/Core/EventDelegate.js';
import { flushLifecycleCallbacks, onDisappear } from '../../../src/Core/LifecycleObserver.js';

describe('ForEach', () => {
  // #89: more rows than the pool holds, mixing pooled (span) and unpooled
  // (tr, td) tags, so every branch of release runs.
  it('clearing a long list releases every handler, callback, hook and effect', () => {
    clearPools();
    const table = document.createElement('table');
    const tbody = document.createElement('tbody');
    table.appendChild(tbody);
    document.body.appendChild(table);
    const count = 120;
    const rows = new State(Array.from({ length: count }, (_, id) => ({ id })));
    const tick = new State(0);
    const calls = { click: 0, disappear: 0, release: 0, effect: 0 };
    let dispose;

    registerRenderer('ClearForEachTestRow', () => {
      const row = acquireElement('tr');
      const cell = acquireElement('td');
      const label = acquireElement('span');
      cell.appendChild(label);
      row.appendChild(cell);
      for (const element of [row, cell, label]) {
        delegateEvent(element, 'click', () => { calls.click++; });
        onDisappear(element, () => { calls.disappear++; });
        onRelease(element, () => { calls.release++; });
      }
      createEffect(() => { calls.effect++; label.textContent = String(tick.value); });
      return row;
    });

    const other = document.createElement('div');
    try {
      const descriptor = ForEach(rows, { id: 'id' }, row =>
        createDescriptor('ClearForEachTestRow', { row })
      );
      createRoot(stop => {
        dispose = stop;
        renderKeyedRows(tbody, descriptor.props);
      });
      const elements = Array.from(tbody.querySelectorAll('*'));
      expect(elements.length).toBe(count * 3);

      rows.value = [];
      flushSync();
      flushLifecycleCallbacks();
      expect(tbody.childNodes.length).toBe(0);
      expect(calls.release).toBe(count * 3);
      expect(calls.disappear).toBe(count * 3);

      tick.value++;
      flushSync();
      expect(calls.effect).toBe(count);

      // Only pooled tags are kept, up to the cap, and cleaned.
      const { poolSizes } = getPoolStats();
      expect(poolSizes.span).toBe(50);
      expect(poolSizes.tr).toBe(undefined);
      const reused = acquireElement('span');
      expect(elements.includes(reused)).toBe(true);
      expect(reused.textContent).toBe('');

      // Reattached under a delegating root, no old handler fires.
      document.body.appendChild(other);
      initDelegation(other);
      for (const element of elements) {
        other.appendChild(element);
        element.click();
      }
      expect(calls.click).toBe(0);
    } finally {
      dispose?.();
      teardownDelegation(other);
      other.remove();
      table.remove();
      clearPools();
    }
  });

  it('an element in use when the pools are cleared can still be recycled', () => {
    clearPools();
    const element = acquireElement('span');
    clearPools();
    releaseElement(element);
    expect(acquireElement('span')).toBe(element);
    clearPools();
  });

  it('renders keyed rows into a supplied table body, retaining identity and disposing removed row effects', () => {
    const tbody = document.createElement('tbody');
    const alpha = { id: 'a', label: new State('Alpha') };
    const beta = { id: 'b', label: new State('Beta') };
    const gamma = { id: 'c', label: new State('Gamma') };
    const rows = new State([alpha, beta, gamma]);
    let effectRuns = 0;
    let dispose;

    registerRenderer('TableBodyForEachTestRow', ({ row }) => {
      const element = document.createElement('tr');
      const cell = document.createElement('td');
      element.appendChild(cell);
      createEffect(() => {
        effectRuns++;
        cell.textContent = row.label.value;
      });
      return element;
    });

    try {
      const descriptor = ForEach(rows, { id: 'id' }, row =>
        createDescriptor('TableBodyForEachTestRow', { row })
      );
      createRoot(stop => {
        dispose = stop;
        renderKeyedRows(tbody, descriptor.props);
      });

      const gammaNode = tbody.children[2];
      rows.value = [gamma, beta, alpha];
      flushSync();
      expect(tbody.children[0]).toBe(gammaNode);
      expect(Array.from(tbody.children, row => row.textContent)).toEqual(['Gamma', 'Beta', 'Alpha']);

      rows.value = [gamma, beta];
      flushSync();
      const beforeDetachedWrite = effectRuns;
      alpha.label.value = 'Detached';
      gamma.label.value = 'Updated';
      flushSync();
      expect(effectRuns).toBe(beforeDetachedWrite + 1);
      expect(Array.from(tbody.children, row => row.textContent)).toEqual(['Updated', 'Beta']);
    } finally {
      dispose?.();
    }
  });

  it('reuses plain text stack structure without sharing nodes, styles or bindings', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const items = new State(Array.from({ length: 64 }, (_, id) => ({ id, label: new State('a' + id) })));
    const create = document.createElement;
    const original = Object.getOwnPropertyDescriptor(document, 'createElement');
    let created = 0;
    let app;
    try {
      document.createElement = function (tag, ...args) {
        if (tag === 'span') created++;
        return create.call(this, tag, ...args);
      };
      app = App(() => ForEach(items, { id: 'id' }, row =>
        HStack(Text(row.id), Text(row.label))
      )).mount(host);
      const nodes = host.firstElementChild.children;
      expect(nodes).toHaveLength(64);
      expect(created < items.value.length).toBe(true);
      nodes[0].style.gap = '99px';
      items.value[1].label.value = 'changed';
      items.value = [...items.value, { id: 64, label: new State('new') }];
      flushSync();
      expect(nodes[0].textContent).toBe('0a0');
      expect(nodes[1].textContent).toBe('1changed');
      expect(nodes[64].textContent).toBe('64new');
      expect(nodes[64].style.gap).toBe('8px');
      expect(nodes[64].lastElementChild.dataset.view).toBe('Text');
    } finally {
      if (original) Object.defineProperty(document, 'createElement', original);
      else delete document.createElement;
      app?.unmount();
      host.remove();
    }
  });

  it('batches keyed simple-row mutations while disposing replaced row effects', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const oldRows = [
      { id: 'a', label: 'Alpha', value: new State('A') },
      { id: 'b', label: 'Beta', value: new State('B') },
      { id: 'c', label: 'Gamma', value: new State('C') },
    ];
    const rows = new State(oldRows);
    let oldThunkReads = 0;
    let newThunkReads = 0;
    const app = App(() => ForEach(rows, { id: 'id' }, row => HStack(
      Text(row.label),
      Text(() => {
        if (oldRows.includes(row)) oldThunkReads++;
        else newThunkReads++;
        return row.value.value;
      })
    ))).mount(host);
    const list = host.firstElementChild;
    const observer = new MutationObserver(() => {});
    const changes = () => observer.takeRecords().filter(record => record.type === 'childList');
    observer.observe(list, { childList: true });
    try {
      expect(list.textContent).toBe('AlphaABetaBGammaC');

      rows.value = [];
      flushSync();
      let records = changes();
      expect(records).toHaveLength(1);
      expect(records[0].removedNodes.length).toBe(3);
      expect(list.children).toHaveLength(0);
      const readsBeforeOldWrite = oldThunkReads;
      oldRows[0].value.value = 'stale';
      flushSync();
      expect(oldThunkReads).toBe(readsBeforeOldWrite);

      rows.value = oldRows;
      flushSync();
      records = changes();
      expect(records).toHaveLength(1);
      expect(records[0].addedNodes.length).toBe(3);
      const retained = Array.from(list.children);

      const appended = [
        { id: 'd', label: 'Delta', value: new State('D') },
        { id: 'e', label: 'Echo', value: new State('E') },
      ];
      rows.value = [...oldRows, ...appended];
      flushSync();
      records = changes();
      expect(records).toHaveLength(1);
      expect(records[0].addedNodes.length).toBe(2);
      expect(list.children[0]).toBe(retained[0]);
      expect(list.children[1]).toBe(retained[1]);
      expect(list.children[2]).toBe(retained[2]);

      const replacement = [
        { id: 'f', label: 'Foxtrot', value: new State('F') },
        { id: 'g', label: 'Golf', value: new State('G') },
        { id: 'h', label: 'Hotel', value: new State('H') },
      ];
      const readsBeforeReplacement = oldThunkReads;
      rows.value = replacement;
      flushSync();
      records = changes();
      expect(records.length <= 2).toBeTruthy();
      expect(list.textContent).toBe('FoxtrotFGolfGHotelH');
      oldRows[1].value.value = 'stale again';
      flushSync();
      expect(oldThunkReads).toBe(readsBeforeReplacement);
      replacement[0].value.value = 'Fresh';
      flushSync();
      expect(list.textContent).toBe('FoxtrotFreshGolfGHotelH');
      expect(newThunkReads > 0).toBeTruthy();
    } finally {
      observer.disconnect();
      app.unmount();
      host.remove();
    }
  });

  it('keeps mixed keyed rows and an empty fallback correct across count changes', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const rows = new State([
      { id: 'one', title: 'One', detail: 'first' },
      { id: 'two', title: 'Two', detail: 'second' },
    ]);
    const list = ForEach(rows, { id: 'id' }, row => HStack(
      Text(row.title).accessibilityHeading(AccessibilityHeadingLevel.h3),
      Text(row.detail).bold().padding(2)
    ).padding(4));
    const app = App(() => Show(
      () => rows.value.length > 0,
      list,
      Text('No rows').accessibilityHeading(AccessibilityHeadingLevel.h2)
    )).mount(host);
    try {
      expect(host.querySelectorAll('h3')).toHaveLength(2);
      expect(host.textContent).toBe('OnefirstTwosecond');
      expect(host.querySelector('h3').parentElement.style.padding).toBe('4px');
      expect(host.querySelector('h3').nextElementSibling.style.fontWeight).toBe('700');

      rows.value = [{ id: 'three', title: 'Three', detail: 'third' }];
      flushSync();
      expect(host.querySelectorAll('h3')).toHaveLength(1);
      expect(host.textContent).toBe('Threethird');

      rows.value = [];
      flushSync();
      expect(host.querySelector('h2').textContent).toBe('No rows');
      expect(host.querySelectorAll('h3')).toHaveLength(0);

      rows.value = [
        { id: 'four', title: 'Four', detail: 'fourth' },
        { id: 'five', title: 'Five', detail: 'fifth' },
        { id: 'six', title: 'Six', detail: 'sixth' },
      ];
      flushSync();
      expect(host.querySelectorAll('h3')).toHaveLength(3);
      expect(host.textContent).toBe('FourfourthFivefifthSixsixth');
      expect(host.querySelector('h2')).toBeNull();
    } finally {
      app.unmount();
      host.remove();
    }
  });

  it('releases partially built rows when a later row throws', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const items = new State([1]);
    const label = new State('first');
    let reads = 0;
    const app = App(() => ForEach(items, { id: value => value }, id => {
      if (id === 3) throw new Error('bad row');
      if (id === 2) return Text(() => { reads++; return label.value; });
      return Text(id);
    })).mount(host);
    const report = console.error;
    const errors = [];
    try {
      console.error = (...args) => errors.push(args.join(' '));
      items.value = [1, 2, 3];
      flushSync();
      expect(errors.some(message => message.includes('bad row'))).toBe(true);
      expect(reads).toBe(1);
      label.value = 'second';
      flushSync();
      expect(reads).toBe(1);
      items.value = [1, 2];
      flushSync();
      expect(host.textContent).toBe('1second');
    } finally {
      console.error = report;
      app.unmount();
      host.remove();
    }
  });

  it('moves only the swapped rows and keeps focus on an untouched row during removal', () => {
    const host = document.body.appendChild(document.createElement('div'));
    const items = new State(Array.from({ length: 10 }, (_, id) => ({ id })));
    const app = App(() => ForEach(items, { id: 'id' }, row => Text(row.id))).mount(host);
    const list = host.firstElementChild;
    const original = Array.from(list.children);
    const observer = new MutationObserver(() => {});
    observer.observe(list, { childList: true });
    const insertions = () => observer.takeRecords().reduce((n, record) => n + record.addedNodes.length, 0);
    try {
      original[5].tabIndex = 0;
      original[5].focus();
      const next = items.value.slice();
      [next[1], next[8]] = [next[8], next[1]];
      items.value = next;
      flushSync();
      expect(list.textContent).toBe('0823456719');
      expect(insertions()).toBe(2);
      expect(document.activeElement).toBe(original[5]);

      items.value = next.slice(1);
      flushSync();
      expect(list.textContent).toBe('823456719');
      expect(insertions()).toBe(0);
      expect(document.activeElement).toBe(original[5]);

      items.value = [next[9], ...next.slice(1, 9), { id: 10 }];
      flushSync();
      expect(list.textContent).toBe('98234567110');
      expect(insertions()).toBe(2);
      expect(list.firstElementChild).toBe(original[9]);
    } finally {
      observer.disconnect();
      app.unmount();
      host.remove();
    }
  });

  for (const fallback of [false, true]) {
    const suffix = fallback ? ' without moveBefore' : '';
    it('keeps the selection when the focused row rotates to the end' + suffix, () => {
      const host = document.body.appendChild(document.createElement('div'));
      const items = new State(['Alpha', 'Beta', 'Gamma'].map(id => ({ id, name: new State(id) })));
      const app = App(() => ForEach(items, { id: 'id' }, row =>
        VStack(TextField('Name', row.name.binding))
      )).mount(host);
      try {
        if (fallback) Object.defineProperty(host.firstElementChild, 'moveBefore', { value: undefined });
        const input = host.querySelector('input');
        input.focus();
        input.setSelectionRange(1, 4);
        const [a, b, c] = items.value;
        items.value = [b, c, a];
        flushSync();
        expect(host.querySelectorAll('input')[2]).toBe(input);
        expect(document.activeElement).toBe(input);
        expect(input.selectionStart).toBe(1);
        expect(input.selectionEnd).toBe(4);
      } finally {
        app.unmount();
        host.remove();
      }
    });
  }

  describe('Factory Function', () => {
    it('should create a descriptor with type ForEach', () => {
      const forEach = ForEach(['a', 'b'], item => Text(item));
      expect(forEach.type).toBe('ForEach');
    });

    it('should be a frozen object', () => {
      const forEach = ForEach(['a', 'b'], item => Text(item));
      expect(Object.isFrozen(forEach)).toBeTruthy();
    });
  });

  describe('Basic Iteration', () => {
    it('should iterate over array of strings', () => {
      const items = ['Apple', 'Banana', 'Cherry'];
      const forEach = ForEach(items, item => Text(item));
      expect(forEach.children).toHaveLength(3);
    });

    it('should iterate over array of numbers', () => {
      const items = [1, 2, 3, 4, 5];
      const forEach = ForEach(items, num => Text(String(num)));
      expect(forEach.children).toHaveLength(5);
    });

    it('should iterate over array of objects', () => {
      const items = [
        { id: 1, name: 'Item 1' },
        { id: 2, name: 'Item 2' }
      ];
      const forEach = ForEach(items, item => Text(item.name));
      expect(forEach.children).toHaveLength(2);
    });

    it('should pass index as second parameter', () => {
      const items = ['a', 'b', 'c'];
      const forEach = ForEach(items, (item, index) => Text(`${index}: ${item}`));
      expect(forEach.children).toHaveLength(3);
      expect(forEach.children[0].props.content).toBe('0: a');
      expect(forEach.children[1].props.content).toBe('1: b');
    });

    it('should handle empty array', () => {
      const forEach = ForEach([], item => Text(item));
      expect(forEach.children).toHaveLength(0);
    });

    it('should filter null/undefined results', () => {
      const items = [1, 2, 3];
      const forEach = ForEach(items, item => {
        if (item === 2) return null;
        return Text(String(item));
      });
      expect(forEach.children).toHaveLength(2);
    });
  });

  describe('ID Parameter', () => {
    it('should use id property for identity', () => {
      const items = [
        { id: 'a', name: 'Apple' },
        { id: 'b', name: 'Banana' }
      ];
      const forEach = ForEach(items, { id: 'id' }, item => Text(item.name));
      const children = forEach.children;
      expect(children[0].key).toBe('a');
      expect(children[1].key).toBe('b');
    });

    it('should use index as fallback when no id specified', () => {
      const items = ['Apple', 'Banana'];
      const forEach = ForEach(items, item => Text(item));
      const children = forEach.children;
      expect(children[0].key).toBe(0);
      expect(children[1].key).toBe(1);
    });

    it('should support function as id', () => {
      const items = [
        { uuid: 'uuid-1', name: 'Apple' },
        { uuid: 'uuid-2', name: 'Banana' }
      ];
      const forEach = ForEach(items, { id: item => item.uuid }, item => Text(item.name));
      const children = forEach.children;
      expect(children[0].key).toBe('uuid-1');
      expect(children[1].key).toBe('uuid-2');
    });
  });

  describe('Range Support', () => {
    it('should support Range object', () => {
      const range = new Range(0, 5);
      const forEach = ForEach(range, i => Text(String(i)));
      expect(forEach.children).toHaveLength(5);
    });

    it('should support Range with non-zero start', () => {
      const range = new Range(5, 10);
      const forEach = ForEach(range, i => Text(String(i)));
      expect(forEach.children).toHaveLength(5);
    });

    it('should convert Range to array correctly', () => {
      const range = new Range(0, 3);
      expect(range.toArray()).toEqual([0, 1, 2]);
    });
  });

  describe('render()', () => {
    it('should render container div', () => {
      const forEach = ForEach(['a', 'b'], item => Text(item));
      const element = render(forEach);
      expect(element.tagName).toBe('DIV');
    });

    it('should use display: contents', () => {
      const forEach = ForEach(['a', 'b'], item => Text(item));
      const element = render(forEach);
      expect(element.style.display).toBe('contents');
    });

    it('should render child elements', () => {
      const forEach = ForEach(['a', 'b', 'c'], item => Text(item));
      const element = render(forEach);
      expect(element.children.length).toBe(3);
    });
  });

  describe('Composition', () => {
    it('should work inside VStack', () => {
      const items = ['a', 'b', 'c'];
      const stack = VStack(
        Text('Header'),
        ForEach(items, item => Text(item)),
        Text('Footer')
      );
      const element = render(stack);
      // VStack should have 3 children: Header, ForEach container, Footer
      expect(element.children.length).toBe(3);
    });

    it('should work with complex child views', () => {
      const items = [{ id: 1, title: 'A' }, { id: 2, title: 'B' }];
      const forEach = ForEach(items, { id: 'id' }, item =>
        VStack(
          Text(item.title),
          Text(`ID: ${item.id}`)
        )
      );
      const element = render(forEach);
      expect(element.children.length).toBe(2);
      // Children are VStacks (flex column divs)
      expect(element.children[0].style.flexDirection).toBe('column');
    });
  });

  describe('Modifier Support', () => {
    it('should support padding modifier', () => {
      const forEach = ForEach(['a'], item => Text(item)).padding(10);
      const element = render(forEach);
      expect(element.style.padding).toBe('10px');
    });

    it('should support background modifier', () => {
      const forEach = ForEach(['a'], item => Text(item)).background('red');
      const element = render(forEach);
      expect(element.style.backgroundColor).toBe('red');
    });
  });
});
