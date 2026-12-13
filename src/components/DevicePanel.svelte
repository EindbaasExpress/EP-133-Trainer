<script lang="ts">
  import { isEp133 } from '../midi/access';
  import { noteName } from '../midi/music';
  import { midi } from '../lib/midi.svelte';
  import ChannelStrip from './ChannelStrip.svelte';

  let { now }: { now: number } = $props();

  let testChannel = $state(1);

  const hasEp133 = $derived(midi.inputs.some((p) => p.connected && isEp133(p.name)));
  const heldNotes = $derived(
    [...midi.held.values()].sort((a, b) => a.note - b.note).map((h) => noteName(h.note)),
  );
</script>

<section class="panel device">
  <h2>Device</h2>

  <label class="field">
    <span>Input</span>
    <select value={midi.inputId ?? ''} onchange={(e) => midi.selectInput(e.currentTarget.value || null)}>
      <option value="">— none —</option>
      {#each midi.inputs as port (port.id)}
        <option value={port.id} disabled={!port.connected}>
          {port.name}{port.connected ? '' : ' (disconnected)'}
        </option>
      {/each}
    </select>
  </label>

  <label class="field">
    <span>Output</span>
    <select value={midi.outputId ?? ''} onchange={(e) => midi.selectOutput(e.currentTarget.value || null)}>
      <option value="">— none —</option>
      {#each midi.outputs as port (port.id)}
        <option value={port.id} disabled={!port.connected}>
          {port.name}{port.connected ? '' : ' (disconnected)'}
        </option>
      {/each}
    </select>
  </label>

  {#if !hasEp133}
    <p class="hint">
      No EP-133 found. Connect it over USB-C; it appears here automatically. Other MIDI devices work too.
    </p>
  {/if}

  <div class="row">
    <label class="inline">
      Ch
      <input type="number" min="1" max="16" bind:value={testChannel} />
    </label>
    <button
      onclick={() => midi.sendTestNote(36, Math.min(16, Math.max(1, testChannel || 1)))}
      disabled={!midi.outputId}
    >
      Send test note (C2)
    </button>
  </div>

  <h3>Channels</h3>
  <ChannelStrip {now} />

  <h3>Status</h3>
  <dl>
    <dt>Held</dt>
    <dd>{heldNotes.length ? heldNotes.join(' ') : '—'}</dd>
    <dt>Transport</dt>
    <dd>{midi.transport}</dd>
    <dt>Clock ticks</dt>
    <dd>{midi.clockTicks}</dd>
  </dl>

  <button onclick={() => midi.releaseAll()} disabled={midi.held.size === 0}>Release all notes</button>
</section>

<style>
  .device {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  .row {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .inline {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  .inline input {
    width: 52px;
  }
  h3 {
    margin: 6px 0 0;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 12px;
    margin: 0;
    font-size: 13px;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
</style>
