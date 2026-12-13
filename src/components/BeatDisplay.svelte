<script lang="ts">
  import { metronome, type BeatPosition } from '../lib/metronome.svelte';

  let {
    beatsPerBar,
    subdivision,
    idleLabel = 'Stopped',
    totalBars,
    position,
  }: {
    beatsPerBar: number;
    subdivision: number;
    idleLabel?: string;
    totalBars?: number;
    /** Overrides the metronome's position (e.g. when following external clock). */
    position?: BeatPosition | null;
  } = $props();

  const pos = $derived(position !== undefined ? position : metronome.position);
  // In silent bars the beat isn't shown, so you have to keep time yourself.
  const lit = $derived(pos && !pos.muted ? pos : null);
  const beats = $derived(pos?.beatsPerBar ?? beatsPerBar);
  const subs = $derived(pos?.subdivision ?? subdivision);
</script>

<div class="display" class:countin={pos?.countIn} class:muted={pos?.muted}>
  <div class="bar-label">
    {#if !pos}
      {position === undefined && metronome.running ? 'Starting…' : idleLabel}
    {:else if pos.countIn}
      Count-in
    {:else}
      Bar {pos.bar + 1}{totalBars ? ` of ${totalBars}` : ''}{pos.muted ? ' · no click, keep time' : ''}
    {/if}
  </div>
  <div class="beats" style:--beats={beats}>
    {#each { length: beats } as _, i (i)}
      <div class="beat" class:on={lit?.beat === i} class:down={i === 0}>
        <span>{i + 1}</span>
        {#if subs > 1 && !pos?.countIn}
          <div class="subs">
            {#each { length: subs } as _, j (j)}
              <i class:on={lit?.beat === i && lit.sub === j}></i>
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .display {
    padding: 14px;
    border-radius: 10px;
    background: var(--panel-2);
  }
  .bar-label {
    font-size: 13px;
    color: var(--muted);
    margin-bottom: 8px;
    font-variant-numeric: tabular-nums;
  }
  .countin .bar-label,
  .muted .bar-label {
    color: var(--accent);
    font-weight: 600;
  }
  .muted .beat {
    border-style: dashed;
  }
  .beats {
    display: grid;
    grid-template-columns: repeat(var(--beats), minmax(0, 1fr));
    gap: 8px;
  }
  .beat {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 72px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--pad);
    font-size: 22px;
    font-weight: 700;
    color: var(--muted);
  }
  .beat.down {
    border-width: 2px;
  }
  .beat.on {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .countin .beat.on {
    background: var(--fg);
    border-color: var(--fg);
    color: var(--bg);
  }
  .subs {
    display: flex;
    gap: 4px;
  }
  .subs i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    opacity: 0.3;
  }
  .subs i.on {
    opacity: 1;
  }
</style>
