/**
 * Static rendering tests (#40). Node only (reads snapshot files).
 *
 * Snapshots live in Tests/Server/__snapshots__. To accept new output after
 * an intentional change: UPDATE_SNAPSHOTS=1 node scripts/run-node-suites.js
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from '../TestUtils.js';
import {
  VStack, HStack, Text, Button, Spacer, Toggle, State, Color, Font,
  List, NavigationStack, NavigationLink, TabView, Picker, PickerStyle,
  WindowGroup, Divider,
  Chart, BarMark, LineMark, PointMark, RuleMark, SectorMark, MarkDimension, value,
} from '../../src/index.js';
import { renderToString, renderDocument, DocumentMetadata, sitemap, serializeJSONLD } from '../../src/server.js';
import { getLifecycleStats } from '../../src/Core/LifecycleObserver.js';

const snapshotDir = fileURLToPath(new URL('./__snapshots__/', import.meta.url));

function matchSnapshot(name, actual) {
  const file = `${snapshotDir}${name}.html`;
  if (process.env.UPDATE_SNAPSHOTS === '1' || !existsSync(file)) {
    writeFileSync(file, actual);
    if (process.env.UPDATE_SNAPSHOTS !== '1') throw new Error(`Snapshot ${name} was missing and has been written; run again`);
    return;
  }
  expect(actual).toBe(readFileSync(file, 'utf8'));
}

const views = {
  'text-and-modifiers': () => VStack({ alignment: 'leading', spacing: 12 },
    Text('Hello, <SwiftUI> & "web"').font(Font.largeTitle).foregroundColor(Color.blue),
    Text('Padded').padding(16).background(Color.gray).cornerRadius(8),
    Divider(),
    Text('Framed').frame({ width: 120, height: 40 }),
  ),
  controls: () => HStack(
    Button('Tap me', () => {}),
    Spacer(),
    Toggle('Notifications', new State(true).binding),
  ),
  'segmented-picker': () => Picker('Flavor', new State('b').binding,
    Text('A').tag('a'), Text('B').tag('b')).pickerStyle(PickerStyle.segmented),
  'list-selection': () => List(
    [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }],
    { selection: new State(2).binding },
    (item) => Text(item.name),
  ),
  // #42: representative modifiers.
  'accessibility-modifiers': () => VStack(
    Text('42').accessibilityLabel('Answer').accessibilityValue('forty-two').accessibilityHint('The answer')
      .accessibilityIdentifier('answer'),
  ),
  'searchable-and-sheet': () => VStack(Text('Results'))
    .searchable(new State('swift').binding, { prompt: 'Search samples' })
    .sheet(new State(false).binding, () => Text('Sheet content')),
  'ordered-modifiers': () => VStack(
    Text('outside').background(Color.blue).padding(8),
    Text('stacked').padding(8).padding({ top: 4 }),
    Text('same').padding(8).background(Color.gray).cornerRadius(4).opacity(0.5),
  ),
  // #48: Chart and the marks are descriptors; the SVG is drawn by the
  // Chart renderer.
  chart: () => VStack(
    Chart([{ m: 'Jan', v: 120, s: 'Sales' }, { m: 'Feb', v: 150, s: 'Sales' }, { m: 'Jan', v: 45, s: 'Profit' }, { m: 'Feb', v: 55, s: 'Profit' }], (row) => [
      BarMark({ x: value('Month', row.m), y: value('Value', row.v) }).foregroundStyle({ by: value('Type', row.s) }).cornerRadius(2),
      PointMark({ x: value('Month', row.m), y: value('Value', row.v) }).symbol('diamond'),
    ]).frame({ width: 240, height: 160 }),
    Chart([
      LineMark({ x: value('Day', 1), y: value('Price', 10) }).interpolationMethod('monotone'),
      LineMark({ x: value('Day', 2), y: value('Price', 14) }).interpolationMethod('monotone'),
      LineMark({ x: value('Day', 3), y: value('Price', 12) }).interpolationMethod('monotone'),
      RuleMark({ y: value('Target', 13) }).foregroundStyle(Color.red).lineStyle({ lineWidth: 2, dash: [4, 2] }),
    ]).frame({ width: 240, height: 160 }).chartYScale({ domain: [8, 16] }),
    Chart([['A', 2], ['B', 1]], ([name, share]) =>
      SectorMark({ angle: value('Share', share), innerRadius: MarkDimension.ratio(0.5) }).foregroundStyle({ by: value('Name', name) }),
    ).frame({ width: 160, height: 160 }),
  ),
  'navigation-and-tabs': () => VStack(
    NavigationStack(VStack(Text('Home'), NavigationLink('Details', () => Text('Detail')))),
    TabView(new State(0), Text('First'), Text('Second')),
  ),
};

describe('renderToString (#40)', () => {
  for (const [name, factory] of Object.entries(views)) {
    it(`matches the ${name} snapshot`, () => {
      matchSnapshot(name, renderToString(factory));
    });
  }

  it('is deterministic: the same view renders byte-identical HTML, ids included', () => {
    for (const factory of Object.values(views)) {
      expect(renderToString(factory)).toBe(renderToString(factory));
    }
    const html = renderToString(views.controls);
    expect(html.includes('aria-labelledby="swiftui-toggle-label-1"')).toBe(true);
  });

  it('escapes text content and attribute values', () => {
    const html = renderToString(() => VStack(Text('</span><script>alert(1)</script>'), Text('a & b')));
    expect(html.includes('<script>')).toBe(false);
    expect(html.includes('&lt;/span&gt;&lt;script&gt;alert(1)&lt;/script&gt;')).toBe(true);
    expect(html.includes('a &amp; b')).toBe(true);
  });

  it('runs without a browser and restores the globals it installs', () => {
    expect(typeof globalThis.document).toBe('undefined');
    renderToString(() => Text('x'));
    expect(typeof globalThis.document).toBe('undefined');
    expect(typeof globalThis.window).toBe('undefined');
    expect(typeof globalThis.HTMLElement).toBe('undefined');
  });

  it('keeps nothing registered after a render and never runs onAppear or onDisappear', () => {
    let calls = 0;
    for (let i = 0; i < 100; i++) {
      renderToString(() => VStack(Text('hi').onAppear(() => calls++).onDisappear(() => calls++)));
    }
    const stats = getLifecycleStats();
    expect(stats.pendingAppear).toBe(0);
    expect(stats.pendingDisappear).toBe(0);
    expect(stats.observerActive).toBe(false);
    expect(calls).toBe(0);
  });

  it('restores the globals when the render throws', () => {
    expect(() => renderToString(() => { throw new Error('boom'); })).toThrow('boom');
    expect(typeof globalThis.document).toBe('undefined');
    expect(typeof globalThis.window).toBe('undefined');
  });

  it('containers keep a view descriptor given as their first argument', async () => {
    const { ScrollView, LazyVStack, LazyHStack, Form, ViewThatFits } = await import('../../src/index.js');
    // Lazy stacks render every row in a static page (no IntersectionObserver).
    expect(renderToString(() => LazyVStack(Text('r1'), Text('r2'))).includes('r2')).toBe(true);
    for (const container of [ScrollView, LazyVStack, LazyHStack, Form]) {
      const html = renderToString(() => container(VStack(Text('inside'))));
      expect(html.includes('inside')).toBe(true);
    }
    // ViewThatFits needs layout to pick a child (empty in a static render),
    // but it must keep the descriptor as a candidate.
    expect(ViewThatFits(VStack(Text('inside'))).children.length).toBe(1);
    expect(renderToString(() => WindowGroup(VStack(Text('scene')))).includes('scene')).toBe(true);
  });

  it('keeps accessibility value and hint nodes on reactive Text and void elements', async () => {
    const { Image } = await import('../../src/index.js');
    const text = renderToString(() => Text(() => 'hi').accessibilityHint('Opens it').accessibilityValue('on'));
    const id = text.match(/aria-describedby="([^"]+)"/)[1];
    expect(text.includes(`id="${id}"`)).toBe(true);
    expect(text.includes(', on</span>')).toBe(true);
    const image = renderToString(() => Image('/a.png').accessibilityLabel('Chart').accessibilityValue('rising'));
    expect(image.includes('aria-label="Chart, rising"')).toBe(true);
    // A void element's hint is an aria-description: no extra node to leak.
    const field = renderToString(() => Image('/b.png').accessibilityHint('Opens the chart'));
    expect(field.includes('aria-description="Opens the chart"')).toBe(true);
    expect(field.includes('data-accessibility-hint')).toBe(false);
  });

  it('LazyVStack lays out a static ForEach as one row per item', async () => {
    const { LazyVStack, ForEach } = await import('../../src/index.js');
    const html = renderToString(() => LazyVStack({ spacing: 20 }, ForEach([1, 2], (i) => Text(String(i)))));
    expect((html.match(/data-lazy-index=/g) || []).length).toBe(2);
  });

  it('an ImageResource emits its size, files and displayed width (#86)', async () => {
    const { Image, ImageResource } = await import('../../src/index.js');
    const hero = ImageResource({ width: 390, height: 844, scales: { 3: '/hero@3x.png', 1: '/hero.png', 2: new URL('https://x.test/a b.png') } });
    const img = (view) => renderToString(() => view);
    const html = img(Image(hero).accessibilityLabel('Home'));
    for (const part of ['width="390"', 'height="844"', 'src="/hero.png"', 'sizes="390px"', 'alt="Home"', 'height: auto',
      'srcset="/hero.png 390w, https://x.test/a%20b.png 780w, /hero@3x.png 1170w"']) {
      expect(html.includes(part)).toBe(true);
    }
    expect(html.includes('loading=')).toBe(false);
    const sizes = (view) => img(view).match(/sizes="([^"]*)"/)?.[1];
    const flexible = Image(hero).resizable();
    expect(sizes(flexible.frame({ width: 300 }))).toBe('300px');
    expect(sizes(flexible.frame({ width: '50%' }))).toBe('390px');
    expect(sizes(flexible.frame({ maxWidth: Infinity }))).toBe('390px');
    // Filling a wide frame draws the image wider than a tall one shows.
    expect(sizes(flexible.scaledToFill().frame({ width: 100, height: 844 }))).toBe('390px');
    expect(sizes(flexible.scaledToFit().frame({ width: 780, height: 422 }))).toBe('195px');
    // One file: nothing to choose from.
    const one = img(Image(ImageResource({ width: 10, height: 10, scales: { 2: '/one.png' } })));
    expect(one.includes('src="/one.png"')).toBe(true);
    expect(one.includes('srcset') || one.includes('sizes')).toBe(false);
  });

  it('ImageResource rejects a missing size or file (#86)', async () => {
    const { ImageResource } = await import('../../src/index.js');
    for (const options of [undefined, {}, { width: 10, height: 10 }, { width: 10, height: 10, scales: {} },
      { width: 10, scales: { 1: '/a.png' } }, { width: 0, height: 10, scales: { 1: '/a.png' } },
      { width: 10, height: 10, scales: { x: '/a.png' } }, { width: 10, height: 10, scales: { 1: '' } }]) {
      expect(() => ImageResource(options)).toThrow();
    }
  });

  it('images in a lazy stack load lazily past the first screen (#86)', async () => {
    const { Image, ImageResource, LazyVStack, LazyHStack, ForEach } = await import('../../src/index.js');
    const rows = Array.from({ length: 6 }, (_, i) => i);
    const lazy = (html) => (html.match(/<img[^>]*>/g) || []).map((tag) => tag.includes('loading="lazy"'));
    // 392 points a row: rows 0 and 1 start inside the first 768.
    const list = (row) => renderToString(() => LazyVStack({ itemHeight: 384, spacing: 8 }, ForEach(rows, row)));
    expect(lazy(list((i) => Image(`/${i}.png`)))).toEqual([false, false, true, true, true, true]);
    // `loading` comes first, so the browser knows it before it sees the file.
    expect(/loading="lazy"[^>]*src=/.test(list((i) => Image(`/${i}.png`)))).toBe(true);
    // Everything inside a lazy row is lazy, a nested stack's first item too.
    expect(lazy(list((i) => VStack(LazyHStack({ itemWidth: 1100 }, Image('/a.png'), Image('/b.png'))))))
      .toEqual([false, true, false, true, true, true, true, true, true, true, true, true]);
    const tile = ImageResource({ width: 60, height: 40, scales: { 1: '/1.png', 2: '/2.png' } });
    const sizes = [...list(() => Image(tile).resizable().frame({ width: 30 })).matchAll(/sizes="([^"]*)"/g)].map((m) => m[1]);
    expect(sizes[0]).toBe('30px');
    expect(sizes[5]).toBe('auto, 30px');
    // `auto` is the box's width; a filling image is drawn wider than its box.
    expect(list(() => Image(tile).scaledToFill().frame({ width: 30, height: 40 })).includes('auto,')).toBe(false);
    // The state doesn't leak out of the stack.
    expect(lazy(renderToString(() => VStack(LazyVStack({ itemHeight: 900 }, Image('/a.png'), Image('/b.png')), Image('/c.png')))))
      .toEqual([false, true, false]);
  });

  it('controls are native descriptors and accept a descriptor label (#48)', async () => {
    const { Toggle, Stepper } = await import('../../src/index.js');
    const on = new State(true);
    const toggle = Toggle(Text('Wi-Fi'), on.binding);
    // Descriptors have the modifiers legacy Views had, and they render on the server.
    expect(typeof toggle.animation).toBe('function');
    expect(typeof toggle.gesture).toBe('function');
    const html = renderToString(() => toggle.padding(4).onLongPressGesture(() => {}).animation());
    expect(html.includes('Wi-Fi')).toBe(true);
    expect(html.includes('aria-checked="true"')).toBe(true);
    expect(renderToString(() => Stepper(Text('Count'), new State(1).binding)).includes('Count')).toBe(true);
  });

  it('serializes properties controls set on inputs (autocapitalize)', async () => {
    const { TextField } = await import('../../src/index.js');
    expect(renderToString(() => TextField('Name', new State('').binding)).includes('autocapitalize="sentences"')).toBe(true);
  });

  it('accepts a descriptor, a factory and a legacy View', () => {
    expect(renderToString(Text('a'))).toBe(renderToString(() => Text('a')));
    expect(renderToString(Toggle('x', new State(false).binding)).startsWith('<')).toBe(true);
  });
});

describe('DocumentMetadata (#40)', () => {
  const metadata = new DocumentMetadata({
    title: 'Learn </title><script>x</script> & more',
    description: 'Quotes " and <tags>',
    canonical: 'https://example.org/a?b=1&c=2',
    robots: { index: true, follow: false },
    openGraph: { type: 'website', image: 'https://example.org/og.png', siteName: 'Site "One"' },
    twitter: { card: 'summary_large_image' },
    jsonLD: { '@context': 'https://schema.org', '@type': 'WebSite', name: '</script><!-- & \u2028' },
  });

  it('escapes every value in the head tags', () => {
    const head = metadata.headHTML();
    expect(head.includes('<title>Learn &lt;/title&gt;&lt;script&gt;x&lt;/script&gt; &amp; more</title>')).toBe(true);
    expect(head.includes('content="Quotes &quot; and &lt;tags&gt;"')).toBe(true);
    expect(head.includes('href="https://example.org/a?b=1&amp;c=2"')).toBe(true);
    expect(head.includes('content="Site &quot;One&quot;"')).toBe(true);
    expect(head.includes('content="index, nofollow"')).toBe(true);
    // JSON-LD can't close its script element or open a comment.
    const script = head.slice(head.indexOf('<script type="application/ld+json">'));
    expect(script.indexOf('</script>')).toBe(script.length - '</script>'.length);
    expect(script.includes('<!--')).toBe(false);
    expect(script.includes('\\u003c/script\\u003e\\u003c!-- \\u0026 \\u2028')).toBe(true);
    expect(JSON.parse(serializeJSONLD({ a: '</script>' })).a).toBe('</script>');
  });

  it('falls back to the title and description for Open Graph', () => {
    const head = new DocumentMetadata({ title: 'T', description: 'D', canonical: 'https://e.org/', openGraph: {} }).headHTML();
    expect(head.includes('<meta property="og:title" content="T">')).toBe(true);
    expect(head.includes('<meta property="og:description" content="D">')).toBe(true);
    expect(head.includes('<meta property="og:url" content="https://e.org/">')).toBe(true);
  });

  it('rejects URLs that are not absolute http(s) and invalid robots directives', () => {
    expect(() => new DocumentMetadata({ canonical: '/relative' })).toThrow('absolute http(s) URL');
    expect(() => new DocumentMetadata({ canonical: 'javascript:alert(1)' })).toThrow('absolute http(s) URL');
    expect(() => new DocumentMetadata({ openGraph: { image: 'data:x' } })).toThrow('absolute http(s) URL');
    expect(() => new DocumentMetadata({ robots: 'noindex"><script>' })).toThrow('invalid robots directive');
  });

  it('renders a full document from a WindowGroup with metadata (snapshot)', () => {
    const scene = WindowGroup({ title: 'Scene title', metadata }, () => VStack(Text('Body copy')));
    const html = renderDocument(scene, { stylesheets: ['/styles/index.css?v=1&x=2'], scripts: ['/main.js'] });
    matchSnapshot('document', html);
    expect(renderDocument(scene, { stylesheets: ['/styles/index.css?v=1&x=2'], scripts: ['/main.js'] })).toBe(html);
  });

  it('uses .navigationTitle for a missing metadata title, before the WindowGroup title', () => {
    const scene = WindowGroup('Scene', () => VStack(Text('Lessons')).navigationTitle('Lessons & <Quizzes>'));
    const html = renderDocument(scene);
    expect(html.includes('<title>Lessons &amp; &lt;Quizzes&gt;</title>')).toBe(true);
    const explicit = renderDocument(scene, { metadata: { title: 'Explicit' } });
    expect(explicit.includes('<title>Explicit</title>')).toBe(true);
  });

  it('uses the WindowGroup title when the metadata has none', () => {
    const html = renderDocument(WindowGroup('Only a title', () => Text('x')));
    expect(html.includes('<title>Only a title</title>')).toBe(true);
  });
});

describe('sitemap (#40)', () => {
  it('writes escaped, validated sitemap XML', () => {
    const xml = sitemap([
      '/',
      { path: '/search?q=a&b', lastModified: '2026-11-01T10:00:00Z', changeFrequency: 'weekly', priority: 0.8 },
    ], { baseURL: 'https://example.org' });
    matchSnapshot('sitemap', xml);
    expect(xml.includes('<loc>https://example.org/search?q=a&amp;b</loc>')).toBe(true);
    expect(() => sitemap(['/x'], {})).toThrow('absolute http(s) URL');
    expect(() => sitemap([{ path: '/', changeFrequency: 'often' }], { baseURL: 'https://e.org' })).toThrow('changeFrequency');
    expect(() => sitemap([{ path: '/', priority: 2 }], { baseURL: 'https://e.org' })).toThrow('priority');
  });
});
