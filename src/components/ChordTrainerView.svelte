<script lang="ts">
  import { SYNTH_PRESETS } from '../audio/synth';
  import { noteNameOf, pitchClassOf } from '../engine/chordNames';
  import { DRILL_QUALITIES, KEY_ROOTS, PROGRESSIONS } from '../engine/chordTheory';
  import { EP_SCALES, KEYS_PADS, unreachableChromas } from '../engine/keysLayout';
  import {
    chordTrainer as trainer,
    CHORD_BARS_OPTIONS,
    DRILL_LENGTHS,
    ROUND_OPTIONS,
    SOUND_SOURCES,
    type Feedback,
  } from '../lib/chordTrainer.svelte';
  import { chords } from '../lib/chords.svelte';
  import { customProgressions } from '../lib/customProgressions.svelte';
  import { keysLayout } from '../lib/keysLayout.svelte';
  import { metronome } from '../lib/metronome.svelte';
  import { midi } from '../lib/midi.svelte';
  import BeatDisplay from './BeatDisplay.svelte';
  import Keyboard from './Keyboard.svelte';
  import PadHelper from './PadHelper.svelte';
  import ProgressionEditor from './ProgressionEditor.svelte';

  const running = $derived(trainer.phase === 'running');
  const timed = $derived(trainer.mode === 'timed-progression');
  const earTraining = $derived(trainer.mode === 'ear-training');
  const drillMode = $derived(trainer.mode === 'spelling' || earTraining);
  const progressionMode = $derived(trainer.mode === 'progression' || timed);
  const target = $derived(trainer.target);
  /** Ear training hides the chord name and pad/keyboard hints until it's been answered. */
  const revealed = $derived(!earTraining || trainer.feedback?.result.status === 'correct');
  const midiReady = $derived(midi.status === 'ready' && !!midi.inputId);
  const played = $derived(chords.heldNotes.length ? chords.live : null);
  const roundIndex = $derived(trainer.roundLength ? Math.floor(trainer.index / trainer.roundLength) : 0);
  const roundStart = $derived(roundIndex * trainer.roundLength);
  const strip = $derived(
    progressionMode ? (running ? trainer.queue.slice(roundStart, roundStart + trainer.roundLength) : trainer.progressionPreview) : [],
  );
  const firstTrySoFar = $derived(trainer.attempts.filter((a) => a.timeMs !== null && a.misses === 0).length);
  const unreachable = $derived(target && revealed ? unreachableChromas(keysLayout.layout, target.chromas) : []);
  const rootOptions = Array.from({ length: 6 * 12 }, (_, i) => 24 + i);
  const beatPosition = $derived(metronome.owner === 'trainer' ? metronome.position : null);

  const names = (notes: number[]) => notes.map((n) => pitchClassOf(n, chords.sharps)).join(', ');
  const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
  const signed = (ms: number) => `${ms > 0 ? '+' : ms < 0 ? '−' : '±'}${Math.abs(Math.round(ms))} ms`;

  function feedbackText(f: Feedback): string {
    const r = f.result;
    switch (r.status) {
      case 'correct':
        return 'Correct!';
      case 'partial':
        return `Keep going: missing ${r.missing.join(', ')}`;
      case 'incomplete':
        return `Incomplete: missing ${r.missing.join(', ')}`;
      case 'wrong':
        if (r.wrongBass) return 'Right notes, but put the root in the bass';
        return `Not quite: ${r.extra.length ? `${names(r.extra)} ${r.extra.length > 1 ? "aren't" : "isn't"} in the chord` : ''}${
          r.extra.length && r.missing.length ? '; ' : ''
        }${r.missing.length ? `missing ${r.missing.join(', ')}` : ''}`;
    }
  }

  function toggleQuality(id: string, on: boolean) {
    const next = on ? [...trainer.qualities, id] : trainer.qualities.filter((q) => q !== id);
    if (next.length) trainer.setPrefs({ qualities: next });
  }
</script>

<div class="trainer-view">
  <aside class="side">
    <section class="panel setup">
      <h2>Chord trainer</h2>

      <fieldset class="segmented" disabled={running}>
        <legend>Exercise</legend>
        <label class:selected={trainer.mode === 'spelling'}>
          <input type="radio" name="mode" checked={trainer.mode === 'spelling'} onchange={() => trainer.setPrefs({ mode: 'spelling' })} />
          Chord spelling
        </label>
        <label class:selected={trainer.mode === 'progression'}>
          <input
            type="radio"
            name="mode"
            checked={trainer.mode === 'progression'}
            onchange={() => trainer.setPrefs({ mode: 'progression' })}
          />
          Progression
        </label>
        <label class:selected={timed}>
          <input type="radio" name="mode" checked={timed} onchange={() => trainer.setPrefs({ mode: 'timed-progression' })} />
          Progression (timed)
        </label>
        <label class:selected={earTraining}>
          <input type="radio" name="mode" checked={earTraining} onchange={() => trainer.setPrefs({ mode: 'ear-training' })} />
          Ear training
        </label>
      </fieldset>

      {#if drillMode}
        <fieldset class="qualities" disabled={running}>
          <legend>Chord types</legend>
          {#each DRILL_QUALITIES as q (q.id)}
            <label>
              <input
                type="checkbox"
                checked={trainer.qualities.includes(q.id)}
                onchange={(e) => toggleQuality(q.id, e.currentTarget.checked)}
              />
              {q.label}
            </label>
          {/each}
        </fieldset>
        <label class="field">
          <span>Number of chords</span>
          <select
            value={trainer.drillLength}
            disabled={running}
            onchange={(e) => trainer.setPrefs({ drillLength: Number(e.currentTarget.value) })}
          >
            {#each DRILL_LENGTHS as n (n)}
              <option value={n}>{n}</option>
            {/each}
          </select>
        </label>
        {#if earTraining}
          <div class="fields">
            <label class="field">
              <span>Play chord via</span>
              <select
                value={trainer.soundSource}
                disabled={running}
                onchange={(e) => trainer.setPrefs({ soundSource: e.currentTarget.value as typeof trainer.soundSource })}
              >
                {#each SOUND_SOURCES as s (s.id)}
                  <option value={s.id}>{s.label}</option>
                {/each}
              </select>
            </label>
            {#if trainer.soundSource !== 'midi'}
              <label class="field">
                <span>Synth preset</span>
                <select
                  value={trainer.synthPreset}
                  disabled={running}
                  onchange={(e) => trainer.setPrefs({ synthPreset: e.currentTarget.value as typeof trainer.synthPreset })}
                >
                  {#each SYNTH_PRESETS as p (p.id)}
                    <option value={p.id}>{p.label}</option>
                  {/each}
                </select>
              </label>
            {/if}
          </div>
          {#if trainer.soundSource !== 'synth' && !midi.outputId}
            <p class="warn">No MIDI output selected on the Setup tab, so the chord won't be sent to the EP-133.</p>
          {/if}
        {/if}
      {:else}
        <div class="fields">
          <label class="field">
            <span>Key</span>
            <select value={trainer.keyRoot} disabled={running} onchange={(e) => trainer.setPrefs({ keyRoot: e.currentTarget.value })}>
              {#each KEY_ROOTS[trainer.keyMode] as root (root)}
                <option value={root}>{root}</option>
              {/each}
            </select>
          </label>
          <label class="field">
            <span>Mode</span>
            <select
              value={trainer.keyMode}
              disabled={running}
              onchange={(e) => trainer.setPrefs({ keyMode: e.currentTarget.value as 'major' | 'minor' })}
            >
              <option value="major">Major</option>
              <option value="minor">Minor</option>
            </select>
          </label>
          <label class="field wide">
            <span>Progression</span>
            <select
              value={trainer.progressionId}
              disabled={running}
              onchange={(e) => trainer.setPrefs({ progressionId: e.currentTarget.value })}
            >
              {#each PROGRESSIONS.filter((p) => p.mode === trainer.keyMode) as p (p.id)}
                <option value={p.id}>{p.name}</option>
              {/each}
              {#each customProgressions.progressions.filter((p) => p.mode === trainer.keyMode) as p (p.id)}
                <option value={p.id}>{p.name}</option>
              {/each}
            </select>
          </label>
          <label class="field">
            <span>Chords</span>
            <select
              value={trainer.sevenths ? '7' : '3'}
              disabled={running}
              onchange={(e) => trainer.setPrefs({ sevenths: e.currentTarget.value === '7' })}
            >
              <option value="3">Triads</option>
              <option value="7">Sevenths</option>
            </select>
          </label>
          <label class="field">
            <span>Rounds</span>
            <select
              value={trainer.rounds}
              disabled={running}
              onchange={(e) => trainer.setPrefs({ rounds: Number(e.currentTarget.value) })}
            >
              {#each ROUND_OPTIONS as n (n)}
                <option value={n}>{n}</option>
              {/each}
            </select>
          </label>
          {#if timed}
            <label class="field">
              <span>Bars per chord</span>
              <select
                value={trainer.chordBars}
                disabled={running}
                onchange={(e) => trainer.setPrefs({ chordBars: Number(e.currentTarget.value) })}
              >
                {#each CHORD_BARS_OPTIONS as n (n)}
                  <option value={n}>{n}</option>
                {/each}
              </select>
            </label>
          {/if}
        </div>
        {#if timed}
          <p class="hint">Tempo and count-in come from the Metronome tab.</p>
        {/if}
        <ProgressionEditor locked={running} />
      {/if}

      <label class="check">
        <input
          type="checkbox"
          checked={trainer.rootPosition}
          disabled={running}
          onchange={(e) => trainer.setPrefs({ rootPosition: e.currentTarget.checked })}
        />
        Root in the bass (root position)
      </label>

      {#if !midiReady}
        <p class="warn">Connect the EP-133 on the Setup tab first.</p>
      {/if}

      <div class="row">
        <button class="primary big" onclick={() => trainer.toggle()}>{running ? 'Stop' : 'Start'}</button>
        {#if running}
          {#if !timed}
            <button onclick={() => trainer.skip()}>Skip</button>
          {/if}
          {#if earTraining}
            <button onclick={() => trainer.replay()}>Replay</button>
          {/if}
        {:else}
          <span class="hint">Space bar starts and stops</span>
        {/if}
      </div>
    </section>

    <section class="panel keys">
      <h2>KEYS layout</h2>
      <p class="hint">
        Match the root note and scale set on the EP-133 so the pad helper shows the right notes. The root lands on pad
        <strong>1</strong>, not the "." pad: "." , "0" and "ENTER" play the three notes just below the root, and "2"–"9"
        continue the scale upward. If your pads differ, use <em>Learn layout</em>.
      </p>
      {#if keysLayout.learned}
        <p class="learned">Using a learned layout ({noteNameOf(keysLayout.learned[0], chords.sharps)} … {noteNameOf(
            keysLayout.learned[KEYS_PADS - 1],
            chords.sharps,
          )}).
          <button onclick={() => keysLayout.clearLearned()}>Clear</button>
        </p>
      {:else}
        <div class="fields">
          <label class="field">
            <span>Root note (pad 1)</span>
            <select value={keysLayout.root} onchange={(e) => keysLayout.setRoot(Number(e.currentTarget.value))}>
              {#each rootOptions as n (n)}
                <option value={n}>{noteNameOf(n, chords.sharps)}</option>
              {/each}
            </select>
          </label>
          <label class="field">
            <span>Scale</span>
            <select value={keysLayout.scale} onchange={(e) => keysLayout.setScale(e.currentTarget.value)}>
              {#each EP_SCALES as s (s.id)}
                <option value={s.id}>{s.label}</option>
              {/each}
            </select>
          </label>
        </div>
      {/if}
      <div class="row wrap">
        {#if keysLayout.learning === 'root'}
          <button class="on" onclick={() => keysLayout.cancelLearning()}>Press the "1" pad…</button>
        {:else if keysLayout.learning === 'layout'}
          <button class="on" onclick={() => keysLayout.cancelLearning()}>
            Press pad {['.', '0', 'ENTER', '1', '2', '3', '4', '5', '6', '7', '8', '9'][keysLayout.progress.length]}
            ({keysLayout.progress.length + 1}/{KEYS_PADS})…
          </button>
        {:else}
          <button onclick={() => keysLayout.learnRoot()} disabled={!midiReady || running || !!keysLayout.learned}>
            Learn root
          </button>
          <button onclick={() => keysLayout.learnLayout()} disabled={!midiReady || running}>Learn layout</button>
        {/if}
      </div>
    </section>
  </aside>

  <section class="panel main">
    {#if running}
      {#if timed}
        {#if trainer.index >= 0}
          <div class="progress">
            Round {roundIndex + 1} of {trainer.rounds} · chord {trainer.index - roundStart + 1} of {trainer.roundLength}
          </div>
        {/if}
        <BeatDisplay beatsPerBar={metronome.settings.beatsPerBar} subdivision={1} position={beatPosition} idleLabel="Starting…" />
      {:else if target}
        <div class="progress">
          {#if trainer.mode === 'progression'}
            Round {roundIndex + 1} of {trainer.rounds} · chord {trainer.index - roundStart + 1} of {trainer.roundLength}
          {:else}
            Chord {trainer.index + 1} of {trainer.queue.length}
          {/if}
          {#if !earTraining}
            · first try {firstTrySoFar}/{trainer.attempts.length}
          {/if}
        </div>
      {/if}
      {#if target}
        <div class="prompt">
          {#if earTraining && !revealed}
            <span class="symbol">♪</span>
            <span class="name">Play what you hear, in KEYS mode</span>
          {:else}
            {#if target.roman}<span class="roman">{target.roman}</span>{/if}
            <span class="symbol">{target.display}</span>
            <span class="name">{target.name}{trainer.rootPosition ? ', root position' : ''}</span>
            <span class="notes">{target.notes.join(' · ')}</span>
          {/if}
        </div>
      {:else if timed}
        <p class="hint intro">Count-in…</p>
      {/if}
    {:else if trainer.phase === 'done' && timed && trainer.timedSummary}
      {@const s = trainer.timedSummary}
      <div class="summary">
        <span class="score">{s.score}%</span>
        <span class="caption">{s.perfect} perfect · {s.good} good · {s.ok} ok · {s.miss} miss, of {s.total}</span>
        <dl>
          <dt>Tendency</dt>
          <dd>
            {#if s.meanOffset === null}
              —
            {:else}
              {signed(s.meanOffset)} ({s.meanOffset < 0 ? 'rushing' : 'dragging'})
            {/if}
          </dd>
          <dt>Consistency</dt>
          <dd>{s.stdDev === null ? '—' : `±${Math.round(s.stdDev)} ms`}</dd>
        </dl>
        <div class="row">
          <button class="primary" onclick={() => trainer.start()}>Try again</button>
          <button onclick={() => trainer.reset()}>Clear</button>
        </div>
      </div>
    {:else if trainer.phase === 'done' && trainer.summary}
      {@const s = trainer.summary}
      <div class="summary">
        <span class="score">{s.total ? Math.round((s.firstTry / s.total) * 100) : 0}%</span>
        <span class="caption">first try ({s.firstTry} of {s.total})</span>
        <dl>
          <dt>Average time</dt>
          <dd>{s.averageMs === null ? '—' : seconds(s.averageMs)}</dd>
          <dt>Wrong attempts</dt>
          <dd>{s.misses}</dd>
          <dt>Skipped</dt>
          <dd>{s.skipped}</dd>
          {#if s.slowest.length}
            <dt>Slowest</dt>
            <dd>{s.slowest.map((a) => `${a.target.display} (${seconds(a.timeMs ?? 0)})`).join(', ')}</dd>
          {/if}
        </dl>
        <div class="row">
          <button class="primary" onclick={() => trainer.start()}>Try again</button>
          <button onclick={() => trainer.reset()}>Clear</button>
        </div>
      </div>
    {:else}
      <p class="hint intro">
        {#if trainer.mode === 'spelling'}
          The app names a chord; play it on the EP-133 in KEYS mode, in any octave and voicing (unless root position is on).
        {:else if earTraining}
          The app plays a chord; reproduce it on the EP-133 in KEYS mode, in any octave and voicing (unless root position is on).
          The name stays hidden until you get it, and you can replay it any time.
        {:else if timed}
          Play each chord of the progression on the downbeat. A new chord is due every {trainer.chordBars} bar{trainer.chordBars > 1
            ? 's'
            : ''}, scored on correctness and on how close to the beat it landed.
        {:else}
          Play each chord of the progression in turn. The next chord appears as soon as you get one right.
        {/if}
        The pad helper below shows which pads hold the chord tones.
      </p>
    {/if}

    {#if strip.length}
      <ol class="strip">
        {#each strip as chord, i (i)}
          <li
            class={timed ? trainer.timedSlots[roundStart + i]?.result?.grade ?? '' : ''}
            class:current={running && roundStart + i === trainer.index}
            class:done={running && !timed && roundStart + i < trainer.index}
          >
            <span class="r">{chord.roman}</span>
            <span class="s">{chord.display}</span>
          </li>
        {/each}
      </ol>
    {/if}

    {#if running}
      <div class="feedback {trainer.feedback?.result.status ?? ''}">
        {trainer.feedback ? feedbackText(trainer.feedback) : ' '}
      </div>
      <p class="played">
        You're holding: <strong>{played ? (played.chord?.symbol ?? played.noteNames.join(' ')) : '—'}</strong>
      </p>
    {/if}

    <div class="helpers">
      <div>
        <h3>Pads</h3>
        <PadHelper
          layout={keysLayout.layout}
          targets={revealed && target ? target.chromas : []}
          roles={revealed && target ? target.roles : {}}
          held={chords.heldNotes}
          sharps={chords.sharps}
        />
        {#if unreachable.length}
          <p class="warn">
            Not on any pad with this KEYS scale: {unreachable.map((c) => pitchClassOf(c + 60, chords.sharps)).join(', ')}.
            Switch the EP-133 to 12T (chromatic) or another scale.
          </p>
        {/if}
      </div>
      <div class="kb">
        <h3>Keyboard</h3>
        <Keyboard notes={chords.heldNotes} targets={revealed && target ? target.chromas : []} sharps={chords.sharps} />
      </div>
    </div>
  </section>
</div>

<style>
  .trainer-view {
    display: grid;
    grid-template-columns: minmax(280px, 1fr) minmax(0, 2fr);
    gap: 16px;
    align-items: start;
  }
  @media (max-width: 900px) {
    .trainer-view {
      grid-template-columns: 1fr;
    }
  }
  .side,
  .setup,
  .keys,
  .main {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .side {
    gap: 16px;
  }
  fieldset {
    border: none;
    padding: 0;
    margin: 0;
    min-width: 0;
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
  .qualities {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px 10px;
    font-size: 13px;
  }
  .qualities legend {
    grid-column: 1 / -1;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  .field.wide {
    grid-column: 1 / -1;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .row.wrap {
    flex-wrap: wrap;
  }
  .big {
    min-width: 120px;
    font-size: 15px;
  }
  .on {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .hint,
  .warn,
  .learned,
  .played {
    margin: 0;
  }
  .warn {
    font-size: 13px;
    color: var(--error);
  }
  .learned {
    font-size: 13px;
  }
  .intro {
    padding: 8px 0;
  }
  .progress {
    font-size: 13px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .prompt {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 18px 8px;
    border-radius: 10px;
    background: var(--panel-2);
    text-align: center;
  }
  .roman {
    font-size: 18px;
    font-weight: 700;
    color: var(--accent);
  }
  .symbol {
    font-size: 64px;
    font-weight: 800;
    line-height: 1;
  }
  .name {
    font-size: 16px;
    color: var(--muted);
  }
  .notes {
    font-size: 14px;
    letter-spacing: 0.04em;
  }
  .strip {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .strip li {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 58px;
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--pad);
  }
  .strip li.current {
    border: 2px solid var(--accent);
  }
  .strip li.done {
    opacity: 0.5;
  }
  .strip li.perfect,
  .strip li.good,
  .strip li.ok,
  .strip li.miss {
    color: #fff;
    border-color: transparent;
  }
  .strip li.perfect {
    background: var(--grade-perfect);
  }
  .strip li.good {
    background: var(--grade-good);
  }
  .strip li.ok {
    background: var(--grade-ok);
  }
  .strip li.miss {
    background: var(--grade-miss);
  }
  .strip li.perfect .r,
  .strip li.good .r,
  .strip li.ok .r,
  .strip li.miss .r {
    color: #fff;
    opacity: 0.85;
  }
  .strip .r {
    font-size: 12px;
    color: var(--accent);
    font-weight: 700;
  }
  .strip .s {
    font-size: 16px;
    font-weight: 700;
  }
  .feedback {
    min-height: 28px;
    text-align: center;
    font-size: 18px;
    font-weight: 700;
    color: var(--muted);
  }
  .feedback.correct {
    color: var(--grade-perfect);
  }
  .feedback.partial {
    color: var(--grade-ok);
  }
  .feedback.wrong,
  .feedback.incomplete {
    color: var(--grade-miss);
  }
  .played {
    text-align: center;
    font-size: 14px;
    color: var(--muted);
  }
  .played strong {
    color: var(--fg);
  }
  .helpers {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }
  @media (max-width: 700px) {
    .helpers {
      grid-template-columns: 1fr;
    }
  }
  h3 {
    margin: 0 0 6px;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
  }
  .summary {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .score {
    font-size: 44px;
    font-weight: 800;
    color: var(--accent);
  }
  .caption {
    color: var(--muted);
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 4px 12px;
    margin: 0;
    font-size: 14px;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    font-weight: 600;
  }
</style>
