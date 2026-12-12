import { App, VStack, HStack, Text, ForEach, State } from '../../src/index.js';
import { flushSync } from '../../src/Core/Scheduler.js';

export function mountRows(host) {
  const rows = new State([]);
  const selected = new State(0);
  const app = App(() => VStack(
    ForEach(rows, { id: 'id' }, (row) => HStack(
      Text(String(row.id)),
      Text(row.label),
      Text(() => (selected.value === row.id ? 'selected' : '')),
    )),
  )).mount(host);

  return {
    makeLabel: (value) => new State(value),
    setRows: (next) => { rows.value = next; },
    select: (id) => { selected.value = id; },
    flushSync,
    unmount: () => app.unmount(),
  };
}
