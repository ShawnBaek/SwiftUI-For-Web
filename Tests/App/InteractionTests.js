/** Mounted browser interactions for #38 and #51. */

import { describe, it, expect, afterEach } from '../TestUtils.js';
import { App } from '../../src/App/App.js';
import { State } from '../../src/Data/State.js';
import { flushSync } from '../../src/Core/Scheduler.js';
import { Environment, EnvironmentValues } from '../../src/Data/Environment.js';
import { Text } from '../../src/View/Text.js';
import { VStack } from '../../src/Layout/Stack/VStack.js';
import { Button } from '../../src/View/Control/Button.js';
import { Toggle } from '../../src/View/Control/Toggle.js';
import { Menu } from '../../src/View/Control/Menu.js';
import { DisclosureGroup } from '../../src/View/Container/DisclosureGroup.js';
import { Picker, PickerStyle } from '../../src/View/Control/Picker.js';
import { List } from '../../src/View/List/List.js';
import { NavigationStack, NavigationLink } from '../../src/View/Navigation/NavigationStack.js';
import { TabView } from '../../src/View/Navigation/TabView.js';

const key = (element, value) => {
  const event = new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event;
};

const mounted = [];
const mount = (factory) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const app = App(factory).mount(host);
  mounted.push(() => { app.unmount(); host.remove(); });
  return { host };
};

const cleanupMounted = () => {
  while (mounted.length) mounted.pop()();
};

describe('Mounted accessibility interactions (#51)', () => {
  afterEach(cleanupMounted);

  it('uses a named native switch and keeps aria-checked synchronized for click and external writes', () => {
    const isOn = new State(false);
    const { host } = mount(() => Toggle('Airplane Mode', isOn.binding));
    const toggle = host.querySelector('[role="switch"]');
    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle.getAttribute('aria-labelledby')).toBeTruthy();
    expect(document.getElementById(toggle.getAttribute('aria-labelledby')).textContent).toBe('Airplane Mode');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    toggle.focus();
    expect(document.activeElement).toBe(toggle);
    toggle.click();
    expect(isOn.value).toBe(true);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    isOn.value = false;
    flushSync();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });

  it('keeps NavigationLink native and TabView keyboard navigation updates selection, roles, and panel', () => {
    const selection = new State('home');
    const { host } = mount(() => NavigationStack(VStack(
      NavigationLink('Details', () => Text('Detail')),
      NavigationLink('Website', () => Text('Web detail'), { url: '/web' }),
      TabView(selection.binding,
        Text('Home panel').tag('home').tabItem(() => Text('Home')),
        Text('Search panel').tag('search').tabItem(() => Text('Search'))
      )
    ), { transitionStyle: 'none' }));
    const [button, anchor] = host.querySelectorAll('[data-view="NavigationLink"]');
    const tabs = host.querySelectorAll('[role="tab"]');
    const panel = host.querySelector('[role="tabpanel"]');
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.textContent).toBe('Details');
    expect(anchor.tagName).toBe('A');
    expect(anchor.getAttribute('href')).toBe('/web');
    expect(anchor.textContent).toBe('Website');
    expect(tabs.length).toBe(2);
    expect(tabs[0].textContent).toBe('Home');
    expect(tabs[1].textContent).toBe('Search');
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs[0].id);
    tabs[0].focus();
    const event = key(tabs[0], 'ArrowRight');
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(tabs[1]);
    expect(selection.value).toBe('search');
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].tabIndex).toBe(0);
    expect(panel.textContent).toContain('Search panel');
    button.click();
    expect(host.textContent).toContain('Detail');
  });

  it('opens Menu with keyboard, supports roving menu focus, invokes its action, and restores trigger focus', () => {
    let calls = 0;
    const { host } = mount(() => Menu('Actions', Button('Copy', () => { calls++; }), Button('Delete', () => { calls += 10; })));
    const trigger = host.querySelector('[data-menu-part="trigger"]');
    const menu = host.querySelector('[role="menu"]');
    trigger.focus();
    const event = key(trigger, 'ArrowDown');
    expect(event.defaultPrevented).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(menu.getAttribute('aria-hidden')).toBeNull();
    const items = menu.querySelectorAll('[role="menuitem"]');
    expect(items[0].textContent).toBe('Copy');
    expect(items[1].textContent).toBe('Delete');
    expect(document.activeElement).toBe(items[0]);
    key(items[0], 'ArrowDown');
    expect(document.activeElement).toBe(items[1]);
    key(items[1], 'Enter');
    expect(calls).toBe(10);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('gives DisclosureGroup, segmented Picker, and selectable List accessible state and keyboard behavior', () => {
    const expanded = new State(false);
    const flavor = new State('vanilla');
    const selected = new State('two');
    const { host } = mount(() => VStack(
      DisclosureGroup(expanded.binding, { label: 'Advanced' }, Text('Hidden settings')),
      Picker('Flavor', flavor.binding,
        Text('Vanilla').tag('vanilla'), Text('Chocolate').tag('chocolate'), Text('Mint').tag('mint')
      ).pickerStyle(PickerStyle.segmented),
      List([{ id: 'one', name: 'One' }, { id: 'two', name: 'Two' }, { id: 'three', name: 'Three' }],
        { selection: selected.binding }, (item) => Text(item.name))
    ));
    const header = host.querySelector('[data-disclosure-part="header"]');
    const disclosure = host.querySelector('[data-disclosure-part="content"]');
    const radios = host.querySelectorAll('[role="radio"]');
    const list = host.querySelector('[role="listbox"]');
    const rows = list.querySelectorAll('[role="option"]');
    expect(header.getAttribute('aria-expanded')).toBe('false');
    expect(header.textContent).toContain('Advanced');
    expect(disclosure.getAttribute('aria-hidden')).toBe('true');
    header.click();
    expect(expanded.value).toBe(true);
    expect(header.getAttribute('aria-expanded')).toBe('true');
    expect(disclosure.getAttribute('aria-hidden')).toBeNull();
    expect(host.querySelector('[role="radiogroup"]').getAttribute('aria-label')).toBe('Flavor');
    expect(Array.from(radios, (radio) => radio.textContent)).toEqual(['Vanilla', 'Chocolate', 'Mint']);
    expect(Array.from(radios, (radio) => radio.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    radios[0].focus();
    expect(key(radios[0], 'ArrowRight').defaultPrevented).toBe(true);
    expect(flavor.value).toBe('chocolate');
    expect(document.activeElement).toBe(radios[1]);
    expect(Array.from(radios, (radio) => radio.tabIndex)).toEqual([-1, 0, -1]);
    expect(Array.from(rows, (row) => row.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
    expect(Array.from(rows, (row) => row.textContent)).toEqual(['One', 'Two', 'Three']);
    rows[1].focus();
    expect(key(rows[1], 'ArrowDown').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(rows[2]);
    expect(key(rows[2], ' ').defaultPrevented).toBe(true);
    expect(selected.value).toBe('three');
    expect(Array.from(rows, (row) => row.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true']);
  });
});

describe('Mounted presentations (#38)', () => {
  afterEach(cleanupMounted);

  it('moves focus into a sheet, restores it after backdrop dismissal, locks scroll, and calls onDismiss once', async () => {
    const presented = new State(false);
    let dismisses = 0;
    const { host } = mount(() => Button('Present', () => { presented.value = true; })
      .sheet(presented.binding, { onDismiss: () => { dismisses++; }, content: () => Button('Close', () => {}) }));
    const presenter = host.querySelector('[data-view="Button"]');
    const originalOverflow = document.documentElement.style.overflow;
    presenter.focus();
    presenter.click();
    flushSync();
    const dialog = document.body.querySelector('[data-view="Sheet"]');
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(document.documentElement.style.overflow).toBe('hidden');
    await Promise.resolve();
    expect(dialog.contains(document.activeElement)).toBe(true);
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    flushSync();
    expect(presented.value).toBe(false);
    expect(document.body.querySelector('[data-view="Sheet"]')).toBeNull();
    expect(document.activeElement).toBe(presenter);
    expect(document.documentElement.style.overflow).toBe(originalOverflow);
    expect(dismisses).toBe(1);
  });

  it('keeps scroll locked for nested presentations and supports cancel plus binding and environment dismissal', () => {
    const outer = new State(false);
    const inner = new State(false);
    let dismissOuter;
    let outerDismisses = 0;
    let innerDismisses = 0;
    const { host } = mount(() => Button('Present', () => { outer.value = true; })
      .sheet(outer.binding, {
        onDismiss: () => { outerDismisses++; },
        content: () => {
          dismissOuter = Environment.get(EnvironmentValues.dismiss);
          return Button('Nested', () => { inner.value = true; })
            .confirmationDialog('Discard?', inner.binding, { onDismiss: () => { innerDismisses++; } });
        }
      }));
    host.querySelector('[data-view="Button"]').click();
    flushSync();
    const outerDialog = document.body.querySelector('[data-view="Sheet"]');
    outerDialog.querySelector('[data-view="Button"]').click();
    flushSync();
    const innerDialog = document.body.querySelector('[data-view="ConfirmationDialog"]');
    expect(document.documentElement.style.overflow).toBe('hidden');
    innerDialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    flushSync();
    expect(inner.value).toBe(false);
    expect(innerDismisses).toBe(1);
    expect(document.documentElement.style.overflow).toBe('hidden');
    inner.value = true;
    flushSync();
    inner.value = false;
    flushSync();
    expect(innerDismisses).toBe(2);
    expect(typeof dismissOuter).toBe('function');
    dismissOuter();
    flushSync();
    expect(outer.value).toBe(false);
    expect(document.body.querySelector('[data-view="Sheet"]')).toBeNull();
    expect(outerDismisses).toBe(1);
  });
});
