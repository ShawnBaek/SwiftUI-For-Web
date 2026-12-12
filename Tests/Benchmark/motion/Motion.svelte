<script>
  import { fade } from 'svelte/transition';
  import { linear } from 'svelte/easing';
  let { count, mode } = $props();
  class Dot {
    opacity = $state(1);
    constructor(id) { this.id = id; }
  }
  let dots = $state.raw(Array.from({length: count}, (_, i) => new Dot(i)));
  export function paint(v) { for (let i = 0; i < dots.length; i++) dots[i].opacity = v[i]; }
  export function clear() { dots = []; }
</script>
<div style="display:contents">
  {#each dots as dot (dot.id)}
    {#if mode === 'fade'}
      <span out:fade|global={{ duration: 1000, easing: linear }}></span>
    {:else}
      <span style:opacity={dot.opacity}></span>
    {/if}
  {/each}
</div>
