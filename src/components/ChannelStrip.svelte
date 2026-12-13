<script lang="ts">
  import { midi } from '../lib/midi.svelte';

  let { now }: { now: number } = $props();

  const LIT_MS = 150;
</script>

<div class="channels" aria-label="MIDI channel activity">
  {#each midi.channelLastSeen as seen, i (i)}
    <div class="ch" class:lit={now - seen < LIT_MS}>
      <span class="led"></span>
      <span class="num">{i + 1}</span>
    </div>
  {/each}
</div>

<style>
  .channels {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    gap: 6px;
  }
  .ch {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    font-size: 11px;
    color: var(--muted);
  }
  .led {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--led-off);
  }
  .lit .led {
    background: var(--accent);
    box-shadow: 0 0 6px var(--accent);
  }
  .lit .num {
    color: var(--fg);
  }
</style>
