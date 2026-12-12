// Optional lab sample for cold-load.js. These short visits are not field INP.
function observe() {
  for (const type of ['largest-contentful-paint', 'layout-shift', 'event']) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) {
      throw new Error('Unsupported performance entry type: ' + type);
    }
  }
  const metrics = window.labMetrics = { lcp: null, cls: 0, click: null, clicked: false };
  const watch = (type, callback) => {
    new PerformanceObserver(list => list.getEntries().forEach(callback))
      .observe({ type, buffered: true, durationThreshold: 16 });
  };
  watch('largest-contentful-paint', entry => { metrics.lcp = entry.startTime; });
  let start = -Infinity, last = -Infinity, score = 0;
  watch('layout-shift', entry => {
    if (entry.hadRecentInput) return;
    if (entry.startTime - last >= 1000 || entry.startTime - start >= 5000) {
      start = entry.startTime;
      score = 0;
    }
    last = entry.startTime;
    score += entry.value;
    metrics.cls = Math.max(score, metrics.cls);
  });
  watch('event', entry => {
    if (entry.interactionId) metrics.click = Math.max(metrics.click || 0, entry.duration);
  });
  document.addEventListener('click', event => { metrics.clicked = event.isTrusted; }, true);
}

export async function prepareVitals(send) {
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await send('Network.enable');
  await send('Network.emulateNetworkConditions', {
    offline: false, latency: 100, downloadThroughput: -1, uploadThroughput: -1,
  });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observe.toString() + ')()' });
}

export async function sampleClick(send, selector) {
  const evaluate = async expression => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  const point = await evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element || !window.labMetrics?.lcp) return null;
    const r = element.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!element.contains(document.elementFromPoint(x, y))) return null;
    return { x, y };
  })()`);
  if (!point) throw new Error('Missing LCP or clickable ' + selector + '. Check the page or increase --wait.');
  const before = await evaluate('document.body.innerText');
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }
  await new Promise(resolve => setTimeout(resolve, 800));
  const metrics = await evaluate('window.labMetrics');
  if (!metrics.clicked || before === await evaluate('document.body.innerText')) {
    throw new Error('Expected a trusted click that changes visible text');
  }
  return metrics;
}

export function reportVitals(samples) {
  const median = key => samples.map(s => s[key] ?? 0).sort((a, b) => a - b)[Math.floor(samples.length / 2)];
  console.log('  Lab medians (390x844, 4x CPU slowdown, 100 ms latency, unlimited throughput)');
  console.log(`  LCP ${median('lcp')} ms, click ${median('click') || '<16'} ms, CLS ${median('cls').toFixed(4)}`);
  console.log('  Samples:', JSON.stringify(samples));
}
