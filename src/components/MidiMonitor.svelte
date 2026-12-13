<script lang="ts">
  import { lookupPad, padLabel } from '../midi/ep133Map';
  import { describeEvent, toHex, type MidiEvent, type MidiEventKind } from '../midi/parser';
  import { midi } from '../lib/midi.svelte';
  import { padMap } from '../lib/padMap.svelte';

  const KIND_LABELS: Record<MidiEventKind, string> = {
    noteon: 'Note on',
    noteoff: 'Note off',
    polypressure: 'Poly AT',
    cc: 'CC',
    program: 'Program',
    channelpressure: 'Ch. AT',
    pitchbend: 'Bend',
    clock: 'Clock',
    start: 'Start',
    continue: 'Continue',
    stop: 'Stop',
    songposition: 'Song pos',
    activesensing: 'Active sense',
    reset: 'Reset',
    sysex: 'SysEx',
    other: 'Other',
  };

  function padFor(e: MidiEvent): string {
    if (e.kind !== 'noteon' && e.kind !== 'noteoff') return '';
    const pad = lookupPad(padMap.map, e.note);
    return pad ? padLabel(pad) : '';
  }
</script>

<section class="panel monitor">
  <header>
    <h2>MIDI monitor</h2>
    <div class="tools">
      <label><input type="checkbox" bind:checked={midi.showRealtime} /> Show clock</label>
      <button onclick={() => (midi.logPaused = !midi.logPaused)}>
        {midi.logPaused ? 'Resume' : 'Pause'}
      </button>
      <button onclick={() => midi.clearLog()} disabled={midi.log.length === 0}>Clear</button>
    </div>
  </header>

  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th>Time (s)</th>
          <th>Ch</th>
          <th>Type</th>
          <th>Data</th>
          <th>Pad</th>
          <th>Raw</th>
        </tr>
      </thead>
      <tbody>
        {#each midi.log as entry (entry.id)}
          {@const e = entry.event}
          <tr class={e.kind}>
            <td>{(e.time / 1000).toFixed(3)}</td>
            <td>{'channel' in e ? e.channel : ''}</td>
            <td>{KIND_LABELS[e.kind]}</td>
            <td>{describeEvent(e)}</td>
            <td>{padFor(e)}</td>
            <td class="raw">{toHex(e.raw)}</td>
          </tr>
        {:else}
          <tr><td colspan="6" class="empty">Press a pad on the EP-133…</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</section>

<style>
  .monitor {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .tools {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 13px;
  }
  .scroll {
    overflow: auto;
    height: 340px;
    margin-top: 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  th {
    position: sticky;
    top: 0;
    background: var(--panel-2);
    text-align: left;
    font-weight: 600;
    color: var(--muted);
  }
  th,
  td {
    padding: 4px 8px;
    white-space: nowrap;
  }
  tbody tr:nth-child(even) {
    background: var(--panel-2);
  }
  tr.noteon td:nth-child(3) {
    color: var(--accent);
    font-weight: 600;
  }
  .raw {
    font-family: var(--mono);
    color: var(--muted);
  }
  .empty {
    text-align: center;
    color: var(--muted);
    padding: 24px;
  }
</style>
