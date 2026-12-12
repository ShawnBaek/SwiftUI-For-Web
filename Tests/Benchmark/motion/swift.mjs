import { App, ForEach, Text, State, Animation, AnyTransition } from '/lib/index.js';
import { flushSync } from '/lib/Core/Scheduler.js';
export function mount(host, count, mode) {
  const dots = new State(Array.from({ length: count }, (_, id) => ({ id, opacity: new State(1) })));
  const app = App(() =>
    ForEach(dots, { id: 'id' }, (d) =>
      mode === 'fade'
        ? Text('').transition(AnyTransition.opacity.animation(Animation.linear(1)))
        : Text('').opacity(d.opacity),
    ),
  ).mount(host);
  flushSync();
  return {
    paint(v) {
      const data = dots.value;
      for (let i = 0; i < data.length; i++) data[i].opacity.value = v[i];
      flushSync();
    },
    clear() {
      dots.value = [];
      flushSync();
    },
    destroy() {
      app.unmount();
    },
  };
}
