<script>
  let rows = $state.raw([]);
  let selected = $state.raw(0);

  class Label {
    value = $state('');
    constructor(value) { this.value = value; }
  }

  export function makeLabel(value) {
    return new Label(value);
  }

  export function setRows(next) {
    rows = next;
  }

  export function select(id) {
    selected = id;
  }
</script>

<div data-view="VStack" style="display: flex; flex-direction: column; align-items: center; gap: 8px;">
  <div data-view="For" style="display: contents;">
    {#each rows as row (row.id)}
      <div data-view="HStack" style="display: flex; flex-direction: row; align-items: center; gap: 8px;">
        <span data-view="Text">{row.id}</span>
        <span data-view="Text">{row.label.value}</span>
        <span data-view="Text">{selected === row.id ? 'selected' : ''}</span>
      </div>
    {/each}
  </div>
</div>
