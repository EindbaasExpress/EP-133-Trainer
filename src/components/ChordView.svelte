<script lang="ts">
  import { chords, WINDOW_MAX, WINDOW_MIN, type ChordReading } from '../lib/chords.svelte';
  import { midi } from '../lib/midi.svelte';
  import { roleRank, type NoteReading } from '../engine/chordNames';
  import Keyboard from './Keyboard.svelte';

  const holding = $derived(chords.heldNotes.length > 0);
  /** What is held right now, or the last chord after release. */
  const shown = $derived<NoteReading | null>(holding ? chords.live : chords.current);
  const midiReady = $derived(midi.status === 'ready' && !!midi.inputId);
  /** Chord tones in formula order (R, 3, 5, …) rather than voicing order. */
  const tones = $derived.by(() => {
    const roles = shown?.chord?.roles;
    if (!roles) return [];
    return Object.entries(roles)
      .map(([pc, role]) => ({ pc, role }))
      .sort((a, b) => roleRank(a.role) - roleRank(b.role));
  });

  function headline(r: NoteReading): string {
    if (r.chord) return r.chord.symbol;
    if (r.pitchClasses.length === 1) return r.noteNames.length > 1 ? `${r.pitchClasses[0]} (octaves)` : r.noteNames[0];
    if (r.interval) return r.pitchClasses.join(' + ');
    return r.pitchClasses.join(' ');
  }

  function subline(r: NoteReading): string {
    if (r.chord) return r.chord.name;
    if (r.interval) return r.interval;
    if (r.pitchClasses.length === 1) return 'single note';
    return 'no common chord name';
  }

  function historyLabel(r: ChordReading): string {
    if (!r.chord) return r.interval ?? '';
    return r.chord.inversion === 0 ? 'root' : r.chord.inversion > 0 ? `inv ${r.chord.inversion}` : `over ${r.chord.bass}`;
  }
</script>

<div class="chords-view">
  <section class="panel now">
    <header>
      <h2>Chord detection</h2>
      <span class="state" class:holding>{holding ? 'Holding' : shown ? 'Last chord' : 'Waiting'}</span>
    </header>

    <div class="headline" class:dim={!holding}>
      {#if shown}
        <span class="symbol">{headline(shown)}</span>
        <span class="name">{subline(shown)}</span>
        {#if shown.chord?.alternatives.length}
          <span class="alt">also {shown.chord.alternatives.join(', ')}</span>
        {/if}
      {:else}
        <span class="symbol placeholder">–</span>
        <span class="name">Hold a few pads in KEYS mode</span>
      {/if}
    </div>

    {#if shown?.chord}
      <ul class="tones">
        {#each tones as t (t.pc)}
          <li><strong>{t.role}</strong> {t.pc}</li>
        {/each}
      </ul>
    {:else if shown}
      <ul class="tones">
        {#each shown.noteNames as n (n)}
          <li>{n}</li>
        {/each}
      </ul>
    {/if}

    <Keyboard notes={shown?.notes ?? []} roles={shown?.chord?.roles ?? {}} sharps={chords.sharps} />

    {#if !midiReady}
      <p class="warn">Connect the EP-133 on the Setup tab first.</p>
    {/if}
    <details class="setup-steps" open={!chords.current}>
      <summary>Set up KEYS mode MIDI output on the EP-133</summary>
      <p class="hint">
        In KEYS mode the EP-133 only sends notes for a sound that has its own MIDI channel. Set that up once per pad:
      </p>
      <ol class="steps">
        <li>Connect the EP-133 with USB-C to your computer (or with TRS MIDI Type A to external gear).</li>
        <li>Select the pad you want to play in KEYS mode (for example on group D).</li>
        <li>Hold <kbd>SHIFT</kbd> and press <kbd>SOUND</kbd> to open sound edit, then go to the MIDI page with <kbd>+</kbd> / <kbd>−</kbd>.</li>
        <li>Turn <kbd>KNOB X</kbd> to choose the MIDI channel (1–16).</li>
        <li>Turn <kbd>KNOB Y</kbd> to set the root note (for example C4).</li>
      </ol>
      <p class="hint">
        Then press <kbd>KEYS</kbd> and hold several pads together. The app reads the notes the EP-133 sends on any channel, so
        any scale, root note or octave works. If nothing appears here, check the MIDI monitor on the Setup tab. To hear chords
        on the EP-133 itself, the sound's play mode needs to be polyphonic (KEY).
      </p>
    </details>
  </section>

  <aside class="side">
    <section class="panel history">
      <header>
        <h2>History</h2>
        <button onclick={() => chords.clearHistory()} disabled={chords.history.length === 0}>Clear</button>
      </header>
      {#if chords.history.length}
        <ol>
          {#each chords.history as r (r.id)}
            <li>
              <span class="h-symbol">{headline(r)}</span>
              <span class="h-meta">{historyLabel(r)}</span>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="hint">Chords of two or more notes appear here.</p>
      {/if}
    </section>

    <section class="panel settings">
      <h2>Settings</h2>
      <label class="field">
        <span>Chord window: <strong>{chords.windowMs} ms</strong></span>
        <input
          type="range"
          min={WINDOW_MIN}
          max={WINDOW_MAX}
          step="5"
          value={chords.windowMs}
          oninput={(e) => chords.setWindow(Number(e.currentTarget.value))}
        />
        <small>Notes that start within this time count as one chord. Raise it if your chords get split.</small>
      </label>
      <fieldset class="segmented">
        <legend>Accidentals</legend>
        <label class:selected={chords.sharps}>
          <input type="radio" name="accidentals" checked={chords.sharps} onchange={() => chords.setSharps(true)} />
          Sharps (♯)
        </label>
        <label class:selected={!chords.sharps}>
          <input type="radio" name="accidentals" checked={!chords.sharps} onchange={() => chords.setSharps(false)} />
          Flats (♭)
        </label>
      </fieldset>
      <button onclick={() => chords.releaseAll()} disabled={!holding}>Release stuck notes</button>
    </section>
  </aside>
</div>

<style>
  .chords-view {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr);
    gap: 16px;
    align-items: start;
  }
  @media (max-width: 900px) {
    .chords-view {
      grid-template-columns: 1fr;
    }
  }
  .now,
  .side,
  .settings,
  .history {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .side {
    gap: 16px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .state {
    font-size: 12px;
    padding: 3px 10px;
    border-radius: 999px;
    background: var(--panel-2);
    color: var(--muted);
  }
  .state.holding {
    background: var(--accent);
    color: #fff;
  }
  .headline {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 18px 8px;
    border-radius: 10px;
    background: var(--panel-2);
    text-align: center;
  }
  .headline.dim .symbol {
    opacity: 0.55;
  }
  .symbol {
    font-size: 64px;
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.01em;
  }
  .placeholder {
    color: var(--muted);
  }
  .name {
    font-size: 16px;
    color: var(--muted);
  }
  .alt {
    font-size: 13px;
    color: var(--muted);
  }
  .tones {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tones li {
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--pad);
    border: 1px solid var(--line);
    font-size: 14px;
  }
  .tones strong {
    color: var(--accent);
    margin-right: 4px;
  }
  .hint,
  .warn {
    margin: 0;
  }
  .setup-steps {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--pad);
  }
  .setup-steps summary {
    cursor: pointer;
    font-weight: 600;
    font-size: 14px;
  }
  .setup-steps[open] summary {
    margin-bottom: 8px;
  }
  .steps {
    margin: 8px 0;
    padding-left: 22px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 14px;
  }
  kbd {
    font-family: var(--mono);
    font-size: 12px;
    padding: 1px 5px;
    border-radius: 4px;
    border: 1px solid var(--line);
    background: var(--panel-2);
  }
  .warn {
    font-size: 13px;
    color: var(--error);
  }
  .history ol {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    max-height: 360px;
    overflow: auto;
  }
  .history ol li {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 6px 10px;
    border-radius: 6px;
    background: var(--panel-2);
  }
  .history ol li:first-child {
    outline: 1px solid var(--accent);
  }
  .h-symbol {
    font-weight: 700;
    font-size: 16px;
  }
  .h-meta {
    font-size: 12px;
    color: var(--muted);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
  }
  .field small {
    color: var(--muted);
  }
  fieldset {
    border: none;
    padding: 0;
    margin: 0;
  }
  legend {
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 6px;
  }
  .segmented {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .segmented legend {
    width: 100%;
  }
  .segmented label {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--pad);
    font-size: 13px;
    cursor: pointer;
  }
  .segmented label.selected {
    border-color: var(--accent);
  }
</style>
