// A visible, scrollable workload for Event Timing. Leave scheduling and paint
// to the browser, unlike the synchronous microbenchmarks in updates.js.
import { App, Button, ForEach, HStack, State, Text, VStack } from '../../src/index.js';

const rows = new State(Array.from({ length: 1000 }, (_, id) => ({
  id, label: new State('Item ' + id),
})));

function swap() {
  const next = rows.value.slice();
  [next[1], next[998]] = [next[998], next[1]];
  rows.value = next;
}

App(() => VStack(
  Button('Swap two rows', swap).padding(12),
  ForEach(rows, { id: 'id' }, row => HStack(Text(row.id), Text(row.label))),
)).mount('#root');
