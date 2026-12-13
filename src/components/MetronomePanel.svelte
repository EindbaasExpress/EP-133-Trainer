<script lang="ts">
  import { CLICK_SOUNDS, type ClickSound } from '../audio/clicks';
  import { BPM_MAX, BPM_MIN, SUBDIVISIONS } from '../audio/settings';
  import { metronome } from '../lib/metronome.svelte';
  import { midi } from '../lib/midi.svelte';
  import BeatDisplay from './BeatDisplay.svelte';

  const s = $derived(metronome.settings);

  const numberValue = (e: Event) => Number((e.currentTarget as HTMLInputElement | HTMLSelectElement).value);
</script>

<section class="panel metronome">
  <header>
    <h2>Metronome</h2>
    {#if metronome.latency}
      <span class="meta">
        Browser-reported audio latency ≈ {Math.round(metronome.latency.base + metronome.latency.output)} ms
      </span>
    {/if}
  </header>

  <div class="display-wrap">
    <BeatDisplay beatsPerBar={s.beatsPerBar} subdivision={s.subdivision} />
  </div>

  <div class="transport">
    <button class="primary big" onclick={() => metronome.toggle()}>
      {metronome.running ? 'Stop' : 'Start'}
    </button>
    <span class="hint">Space bar starts and stops</span>
  </div>

  <div class="controls">
    <div class="field tempo">
      <span>Tempo</span>
      <div class="row">
        <button onclick={() => metronome.update({ bpm: s.bpm - 1 })} aria-label="Slower">−</button>
        <input
          type="number"
          min={BPM_MIN}
          max={BPM_MAX}
          value={s.bpm}
          onchange={(e) => metronome.update({ bpm: numberValue(e) })}
          aria-label="Tempo in BPM"
        />
        <button onclick={() => metronome.update({ bpm: s.bpm + 1 })} aria-label="Faster">+</button>
        <span class="unit">BPM</span>
      </div>
      <input
        type="range"
        min={BPM_MIN}
        max={BPM_MAX}
        value={s.bpm}
        oninput={(e) => metronome.update({ bpm: numberValue(e) })}
        aria-label="Tempo slider"
      />
    </div>

    <label class="field">
      <span>Beats per bar</span>
      <select value={s.beatsPerBar} onchange={(e) => metronome.update({ beatsPerBar: numberValue(e) })}>
        {#each [2, 3, 4, 5, 6, 7] as n (n)}
          <option value={n}>{n}/4</option>
        {/each}
      </select>
    </label>

    <label class="field">
      <span>Subdivision</span>
      <select value={s.subdivision} onchange={(e) => metronome.update({ subdivision: numberValue(e) })}>
        {#each SUBDIVISIONS as sub (sub.value)}
          <option value={sub.value}>{sub.label}</option>
        {/each}
      </select>
    </label>

    <label class="field">
      <span>Count-in</span>
      <select value={s.countInBars} onchange={(e) => metronome.update({ countInBars: numberValue(e) })}>
        <option value={0}>None</option>
        <option value={1}>1 bar</option>
        <option value={2}>2 bars</option>
      </select>
    </label>

    <label class="field">
      <span>Sound</span>
      <select
        value={s.sound}
        onchange={(e) => metronome.update({ sound: e.currentTarget.value as ClickSound })}
      >
        {#each CLICK_SOUNDS as sound (sound.id)}
          <option value={sound.id}>{sound.label}</option>
        {/each}
      </select>
    </label>

    <label class="field">
      <span>Volume</span>
      <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={s.volume}
        oninput={(e) => metronome.update({ volume: numberValue(e) })}
      />
    </label>

    <label class="check">
      <input type="checkbox" checked={s.accent} onchange={(e) => metronome.update({ accent: e.currentTarget.checked })} />
      Accent first beat
    </label>

    <label class="check">
      <input
        type="checkbox"
        checked={s.sendClock}
        onchange={(e) => metronome.update({ sendClock: e.currentTarget.checked })}
      />
      Send MIDI clock and start/stop to the output
    </label>
  </div>

  {#if s.sendClock}
    <p class="hint">
      {#if !midi.output}
        No MIDI output selected; connect on the Setup tab.
      {:else}
        To make the EP-133 follow, set <code>SHIFT + ERASE › MIDI › CLOCK</code> to <code>ON</code> (<code>OUT</code> only
        sends). It starts on bar 1, after the count-in.
      {/if}
    </p>
  {/if}
</section>

<style>
  header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
  }
  .meta {
    font-size: 12px;
    color: var(--muted);
  }
  .display-wrap {
    margin: 14px 0;
  }
  .transport {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .big {
    min-width: 120px;
    font-size: 15px;
  }
  .hint {
    margin: 0;
  }
  .controls + .hint {
    margin-top: 12px;
  }
  .controls {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 12px 16px;
    margin-top: 16px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  .tempo {
    grid-column: span 2;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .row input {
    width: 72px;
    font-size: 18px;
    font-weight: 700;
    text-align: center;
  }
  .unit {
    font-size: 12px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  @media (max-width: 500px) {
    .tempo {
      grid-column: auto;
    }
  }
</style>
