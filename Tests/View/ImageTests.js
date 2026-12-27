/**
 * ImageResource tests (#86): the space is reserved before the file loads, and
 * the browser picks a file for the displayed width.
 */

import { describe, it, expect } from '../TestUtils.js';
import { render } from '../../src/Core/Renderer.js';
import { App, Image, ImageResource, VStack, Text, State } from '../../src/index.js';
import { flushSync } from '../../src/Core/Scheduler.js';

function picture(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').fillRect(0, 0, width, height);
  const bytes = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
}

// 60 × 40 points at 1x, 2x and 3x. New URLs each time, and not data: URLs:
// Chromium reuses a larger file it already has.
let files;
function tile() {
  files = { 1: picture(60, 40), 2: picture(120, 80), 3: picture(180, 120) };
  return ImageResource({ width: 60, height: 40, scales: files });
}

const loaded = (img) => (img.complete && img.naturalWidth ? Promise.resolve()
  : new Promise((resolve, reject) => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', () => reject(new Error('the image failed to load')), { once: true });
  }));

// The image's box and the position of the text below it, before and after load.
async function layout(view) {
  const host = document.createElement('div');
  host.style.width = '400px';
  document.body.appendChild(host);
  const app = App(() => VStack({ alignment: 'leading' }, view, Text('below'))).mount(host);
  const img = host.querySelector('img');
  const measure = () => {
    const box = img.getBoundingClientRect();
    return [box.width, box.height, host.querySelector('span').getBoundingClientRect().top - host.getBoundingClientRect().top];
  };
  const before = measure();
  await loaded(img);
  const result = { before, after: measure(), file: img.currentSrc };
  app.unmount();
  host.remove();
  return result;
}

// The smallest file that covers `width` points on this screen.
const fileFor = (width) => files[Math.min(3, Math.ceil(width * devicePixelRatio / 60))];

describe('ImageResource (#86)', () => {
  it('reserves its size in points before the file loads', async () => {
    const { before, after } = await layout(Image(tile()));
    expect(before.slice(0, 2)).toEqual([60, 40]);
    expect(after).toEqual(before);
  });

  it('keeps its proportions in a frame with only a width', async () => {
    for (const view of [Image(tile()), Image(tile()).resizable()]) {
      const { before, after } = await layout(view.frame({ width: 30 }));
      expect(before.slice(0, 2)).toEqual([30, 20]);
      expect(after).toEqual(before);
    }
  });

  it('loads the file that fits the displayed width', async () => {
    for (const width of [60, 120, 180]) {
      const { file } = await layout(Image(tile()).resizable().frame({ width }));
      expect(file === fileFor(width)).toBe(true);
    }
    const { file } = await layout(Image(tile()));
    expect(file === fileFor(60)).toBe(true);
  });

  it('follows a State-driven frame', () => {
    const frame = new State({ width: 120 });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const app = App(() => Image(tile()).resizable().frame(frame)).mount(host);
    const img = host.querySelector('img');
    expect(img.sizes).toBe('120px');
    frame.value = { width: 180 };
    flushSync();
    expect(img.sizes).toBe('180px');
    frame.value = { height: 40 };
    flushSync();
    expect(img.sizes).toBe('60px');
    app.unmount();
    host.remove();
  });

  it('a string source keeps its markup', () => {
    const img = render(Image('data:,').frame({ width: 30 }));
    expect(img.getAttributeNames().sort()).toEqual(['alt', 'data-view', 'src', 'style']);
    expect(img.style.height).toBe('');
  });
});
