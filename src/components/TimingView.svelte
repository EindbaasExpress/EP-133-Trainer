<script lang="ts">
  import { BPM_MAX, BPM_MIN } from '../audio/settings';
  import { EXERCISES, LANE_NAMES } from '../engine/exercises';
  import { DEFAULT_WINDOWS, type GroupStats } from '../engine/timingJudge';
  import { GROUPS, PAD_LABELS, PADS_PER_GROUP, padLabel } from '../midi/ep133Map';
  import { calibration } from '../lib/calibration.svelte';
  import { customExercises } from '../lib/customExercises.svelte';
  import { metronome } from '../lib/metronome.svelte';
  import { midi } from '../lib/midi.svelte';
  import {
    BAR_OPTIONS,
    EP_COUNT_IN_BARS,
    GAP_OPTIONS,
    parsePadKey,
    timingTrainer as trainer,
  } from '../lib/timingTrainer.svelte';
  import BeatDisplay from './BeatDisplay.svelte';
  import OffsetChart from './OffsetChart.svelte';
  import OffsetHistogram from './OffsetHistogram.svelte';
  import PatternEditor from './PatternEditor.svelte';
  import PatternGrid from './PatternGrid.svelte';

  let { now }: { now: number } = $props();

  const FEEDBACK_MS = 700;
  const GRADE_LABELS: Record<string, string> = { perfect: 'Perfect', good: 'Good', ok: 'OK' };
  const GROUPED = $derived(
    [
      { title: 'Pulse', items: EXERCISES.filter((e) => e.kind === 'pulse') },
      { title: 'Drum patterns', items: EXERCISES.filter((e) => e.kind === 'pattern') },
      { title: 'Custom patterns', items: customExercises.patterns },
    ].filter((g) => g.items.length),
  );

  const showingRun = $derived(trainer.phase !== 'idle' && !!trainer.runInfo);
  const info = $derived(trainer.runInfo);
  const exercise = $derived(showingRun && info ? info.exercise : trainer.exercise);
  const bars = $derived(showingRun && info ? info.bars : trainer.bars);
  const followEp = $derived(showingRun && info ? info.clockSource === 'ep' : trainer.clockSource === 'ep');
  const beatsPerBar = $derived(
    showingRun && info ? info.beatsPerBar : (exercise.beatsPerBar ?? metronome.settings.beatsPerBar),
  );
  const position = $derived(followEp ? trainer.epPosition : metronome.owner === 'trainer' ? metronome.position : null);
  const summary = $derived(trainer.summary);
  const midiReady = $derived(midi.status === 'ready' && !!midi.inputId);
  const locked = $derived(trainer.active);
  const padLabels = $derived(
    Object.fromEntries(
      exercise.lanes.map((l) => {
        const pad = parsePadKey(trainer.lanePadFor(l.id));
        return [l.id, pad ? padLabel(pad) : ''];
      }),
    ),
  );

  const feedback = $derived(trainer.feedback && now - trainer.feedback.at < FEEDBACK_MS ? trainer.feedback : null);

  const signed = (ms: number) => `${ms > 0 ? '+' : ms < 0 ? '−' : '±'}${Math.abs(Math.round(ms))}`;

  function tendency(mean: number | null): string {
    if (mean === null) return '—';
    const ms = Math.abs(Math.round(mean));
    if (ms < 3) return 'Right on the beat';
    return mean < 0 ? `${ms} ms ahead (rushing)` : `${ms} ms behind (dragging)`;
  }

  function feedbackText(f: NonNullable<typeof feedback>): string {
    switch (f.kind) {
      case 'hit':
        return `${GRADE_LABELS[f.grade ?? ''] ?? f.grade} ${signed(f.offset ?? 0)} ms`;
      case 'miss':
        return 'Miss';
      case 'extra':
        return 'Extra hit';
      case 'wrongpad':
        return 'Wrong pad';
      default:
        return '';
    }
  }

  const statsRow = (label: string, g: GroupStats) => ({
    label,
    score: `${g.score}%`,
    tendency: tendency(g.meanOffset),
    spread: g.stdDev === null ? '—' : `±${Math.round(g.stdDev)} ms`,
  });

  const breakdown = $derived.by(() => {
    if (!summary) return [];
    const rows = summary.lanes.map((l) => statsRow(LANE_NAMES[l.lane] ?? l.lane, l));
    if (summary.withClick && summary.silent) {
      rows.push(statsRow('With click', summary.withClick), statsRow('Without click', summary.silent));
    }
    return rows;
  });

  const idleLabel = $derived(
    trainer.phase === 'review'
      ? 'Finished'
      : trainer.phase === 'waiting'
        ? 'Waiting for the EP-133 to start…'
        : 'Ready',
  );
</script>

<div class="timing-view">
  <section class="panel setup">
    <h2>Timing exercise</h2>

    <fieldset class="segmented" disabled={locked}>
      <legend>Clock</legend>
      <label class:selected={trainer.clockSource === 'app'}>
        <input
          type="radio"
          name="clock"
          checked={trainer.clockSource === 'app'}
          onchange={() => trainer.setPrefs({ clockSource: 'app' })}
        />
        App metronome
      </label>
      <label class:selected={trainer.clockSource === 'ep'}>
        <input
          type="radio"
          name="clock"
          checked={trainer.clockSource === 'ep'}
          onchange={() => trainer.setPrefs({ clockSource: 'ep' })}
        />
        Follow EP-133
      </label>
    </fieldset>

    {#each GROUPED as group (group.title)}
      <fieldset class="exercises" disabled={locked}>
        <legend>{group.title}</legend>
        {#each group.items as ex (ex.id)}
          <label class="exercise" class:selected={trainer.exerciseId === ex.id}>
            <input
              type="radio"
              name="exercise"
              value={ex.id}
              checked={trainer.exerciseId === ex.id}
              onchange={() => trainer.setPrefs({ exerciseId: ex.id })}
            />
            <span class="name">{ex.name}</span>
            <span class="desc">{ex.description}</span>
          </label>
        {/each}
      </fieldset>
    {/each}

    <PatternEditor {locked} />

    {#if trainer.exercise.kind === 'pattern'}
      <fieldset class="lanes" disabled={locked}>
        <legend>Pads</legend>
        {#each trainer.exercise.lanes as lane (lane.id)}
          <div class="lane-row">
            <span class="lane-label">{lane.name}</span>
            <select
              value={trainer.lanePadFor(lane.id)}
              onchange={(e) => trainer.setLanePad(lane.id, e.currentTarget.value)}
              aria-label="{lane.name} pad"
            >
              {#each GROUPS as g (g)}
                <optgroup label="Group {g}">
                  {#each { length: PADS_PER_GROUP } as _, index (index)}
                    <option value="{g}{index}">{g} {PAD_LABELS[index]}</option>
                  {/each}
                </optgroup>
              {/each}
            </select>
            {#if trainer.learningLane === lane.id}
              <button class="on" onclick={() => trainer.stopLearning()}>Press a pad…</button>
            {:else}
              <button onclick={() => trainer.learnLanePad(lane.id)} disabled={!midiReady}>Learn</button>
            {/if}
          </div>
        {/each}
        {#if trainer.duplicateLanes.length}
          <p class="warn">{trainer.duplicateLanes.join(' and ')} share a pad; give each lane its own pad.</p>
        {/if}
      </fieldset>
    {/if}

    <div class="fields">
      {#if trainer.clockSource === 'app'}
        <label class="field">
          <span>Tempo (BPM)</span>
          <input
            type="number"
            min={BPM_MIN}
            max={BPM_MAX}
            value={metronome.settings.bpm}
            disabled={locked}
            onchange={(e) => metronome.update({ bpm: Number(e.currentTarget.value) })}
          />
        </label>
      {/if}
      <label class="field">
        <span>Length</span>
        <select
          value={trainer.bars}
          disabled={locked}
          onchange={(e) => trainer.setPrefs({ bars: Number(e.currentTarget.value) })}
        >
          {#each BAR_OPTIONS as n (n)}
            <option value={n}>{n} bars</option>
          {/each}
        </select>
      </label>
      {#if trainer.exercise.kind === 'pulse'}
        <label class="field">
          <span>Pad</span>
          <select
            value={trainer.pad ?? ''}
            disabled={locked}
            onchange={(e) => trainer.setPrefs({ pad: e.currentTarget.value || null })}
          >
            <option value="">Any pad</option>
            {#each GROUPS as g (g)}
              <optgroup label="Group {g}">
                {#each { length: PADS_PER_GROUP } as _, index (index)}
                  <option value="{g}{index}">{g} {PAD_LABELS[index]}</option>
                {/each}
              </optgroup>
            {/each}
          </select>
        </label>
      {/if}
      {#if trainer.clockSource === 'app'}
        <label class="field wide">
          <span>Gap mode</span>
          <select value={trainer.gap} disabled={locked} onchange={(e) => trainer.setPrefs({ gap: e.currentTarget.value })}>
            {#each GAP_OPTIONS as g (g.id)}
              <option value={g.id}>{g.label}</option>
            {/each}
          </select>
        </label>
      {/if}
    </div>

    {#if trainer.clockSource === 'app'}
      <p class="hint">
        {#if trainer.exercise.kind === 'pattern'}
          Patterns are in 4/4 and click on the beats only.
        {:else}
          Meter comes from the Metronome tab ({metronome.settings.beatsPerBar}/4).
        {/if}
        Click sound and count-in (at least 1 bar) come from the Metronome tab. Latency offset:
        <strong>{signed(calibration.offsetMs)} ms</strong>.
      </p>
    {:else}
      <p class="hint">
        Set <code>SHIFT + ERASE › MIDI › CLOCK</code> on the EP-133 to <code>OUT</code> (or <code>ON</code>). Press Start
        here, then press play on the EP-133. Its first bar is a count-in, and you play along with whatever the EP-133 plays.
        The tempo comes from the EP-133; no latency offset is applied.
      </p>
    {/if}

    {#if !midiReady}
      <p class="warn">Connect the EP-133 on the Setup tab to play along.</p>
    {/if}

    <div class="transport">
      <button class="primary big" onclick={() => trainer.toggle()}>{locked ? 'Stop' : 'Start'}</button>
      <span class="hint">Space bar starts and stops</span>
    </div>
  </section>

  <section class="panel session">
    <BeatDisplay
      {beatsPerBar}
      subdivision={exercise.subdivision}
      totalBars={bars}
      {idleLabel}
      position={followEp ? trainer.epPosition : undefined}
    />

    {#if followEp && trainer.phase === 'running'}
      <p class="meta">
        EP-133 tempo: <strong>{trainer.epBpm ?? '…'}</strong> BPM{trainer.epPosition?.countIn
          ? ` · count-in (${EP_COUNT_IN_BARS} bar)`
          : ''}
      </p>
    {/if}

    <div class="feedback {feedback?.kind === 'hit' ? feedback.grade : feedback?.kind}">
      {feedback ? feedbackText(feedback) : ' '}
    </div>

    {#if exercise.kind === 'pattern'}
      <PatternGrid {exercise} {beatsPerBar} targets={trainer.targets} {position} {padLabels} />
    {/if}

    <OffsetChart
      targets={trainer.targets}
      {bars}
      {beatsPerBar}
      subdivision={exercise.subdivision}
      windows={DEFAULT_WINDOWS}
      mean={summary?.meanOffset ?? null}
    />

    {#if trainer.phase === 'review' && summary}
      <div class="results">
        <div class="score">
          <span class="value">{summary.score}%</span>
          <span class="caption">
            {exercise.name} · {info?.bpm ?? '?'} BPM · {bars} bars{info?.clockSource === 'ep' ? ' · EP-133 clock' : ''}{info?.gapLabel
              ? ` · gap: ${info.gapLabel}`
              : ''}
          </span>
        </div>

        <ul class="counts">
          <li class="perfect"><strong>{summary.perfect}</strong> Perfect</li>
          <li class="good"><strong>{summary.good}</strong> Good</li>
          <li class="ok"><strong>{summary.ok}</strong> OK</li>
          <li class="miss"><strong>{summary.miss}</strong> Miss</li>
          <li><strong>{summary.extra}</strong> Extra</li>
          <li><strong>{summary.wrongPad}</strong> Wrong pad</li>
        </ul>

        {#if summary.meanOffset !== null && summary.stdDev !== null}
          <dl>
            <dt>Tendency</dt>
            <dd>{tendency(summary.meanOffset)}</dd>
            <dt>Consistency</dt>
            <dd>±{Math.round(summary.stdDev)} ms (1 SD)</dd>
          </dl>
        {/if}

        {#if breakdown.length}
          <table class="breakdown">
            <thead>
              <tr><th></th><th>Score</th><th>Tendency</th><th>Spread</th></tr>
            </thead>
            <tbody>
              {#each breakdown as row (row.label)}
                <tr><th>{row.label}</th><td>{row.score}</td><td>{row.tendency}</td><td>{row.spread}</td></tr>
              {/each}
            </tbody>
          </table>
        {/if}

        {#if summary.meanOffset !== null}
          <OffsetHistogram targets={trainer.targets} windows={DEFAULT_WINDOWS} />
        {/if}

        <div class="per-bar">
          {#each summary.bars as b (b.bar)}
            <div class="bar-score" style:--score={b.score / 100} title="Bar {b.bar + 1}: {b.score}%">
              <span class="n">{b.bar + 1}</span>
              <span class="pct">{b.score}</span>
            </div>
          {/each}
        </div>

        <div class="row">
          <button class="primary" onclick={() => trainer.start()}>Try again</button>
          <button onclick={() => trainer.reset()}>Clear</button>
        </div>
      </div>
    {:else if trainer.phase === 'waiting'}
      <p class="hint">Press play on the EP-133. If it's already playing, stop it and start it again.</p>
    {:else if trainer.phase === 'idle'}
      <p class="hint">
        Press Start, wait for the count-in, then play the pads on every target. Dots above the line are late, below are
        early; the shaded bands are the Perfect (±{DEFAULT_WINDOWS.perfect} ms), Good (±{DEFAULT_WINDOWS.good} ms) and OK
        (±{DEFAULT_WINDOWS.ok} ms) windows. In gap mode, hatched bars have no click.
      </p>
    {/if}
  </section>
</div>

<style>
  .timing-view {
    display: grid;
    grid-template-columns: minmax(280px, 1fr) minmax(0, 2fr);
    gap: 16px;
    align-items: start;
  }
  @media (max-width: 900px) {
    .timing-view {
      grid-template-columns: 1fr;
    }
  }
  .setup,
  .session {
    display: flex;
    flex-direction: column;
    gap: 12px;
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
  .segmented label.selected,
  .exercise.selected {
    border-color: var(--accent);
  }
  .exercises {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .exercise {
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: 8px;
    padding: 7px 10px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--pad);
    cursor: pointer;
  }
  .exercise input {
    grid-row: span 2;
    align-self: center;
  }
  .name {
    font-size: 14px;
    font-weight: 600;
  }
  .desc {
    font-size: 12px;
    color: var(--muted);
  }
  .lanes {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .lane-row {
    display: grid;
    grid-template-columns: 80px 1fr auto;
    gap: 6px;
    align-items: center;
  }
  .lane-label {
    font-size: 13px;
    font-weight: 600;
  }
  .lane-row .on {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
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
  .hint,
  .warn,
  .meta {
    margin: 0;
  }
  .warn {
    font-size: 13px;
    color: var(--error);
  }
  .meta {
    font-size: 13px;
    color: var(--muted);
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
  .feedback {
    height: 34px;
    text-align: center;
    font-size: 24px;
    font-weight: 800;
    letter-spacing: 0.02em;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .feedback.perfect {
    color: var(--grade-perfect);
  }
  .feedback.good {
    color: var(--grade-good);
  }
  .feedback.ok {
    color: var(--grade-ok);
  }
  .feedback.miss,
  .feedback.wrongpad,
  .feedback.extra {
    color: var(--grade-miss);
  }
  .results {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-top: 4px;
  }
  .score {
    display: flex;
    align-items: baseline;
    gap: 12px;
    flex-wrap: wrap;
  }
  .score .value {
    font-size: 40px;
    font-weight: 800;
    color: var(--accent);
    font-variant-numeric: tabular-nums;
  }
  .caption {
    color: var(--muted);
    font-size: 13px;
  }
  .counts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 13px;
    color: var(--muted);
  }
  .counts strong {
    color: var(--fg);
    font-size: 16px;
    margin-right: 2px;
  }
  .counts .perfect strong {
    color: var(--grade-perfect);
  }
  .counts .good strong {
    color: var(--grade-good);
  }
  .counts .ok strong {
    color: var(--grade-ok);
  }
  .counts .miss strong {
    color: var(--grade-miss);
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
  .breakdown {
    border-collapse: collapse;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }
  .breakdown th,
  .breakdown td {
    padding: 4px 12px 4px 0;
    text-align: left;
  }
  .breakdown thead th {
    font-weight: 500;
    color: var(--muted);
  }
  .breakdown tbody th {
    font-weight: 600;
  }
  .per-bar {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(44px, 1fr));
    gap: 4px;
  }
  .bar-score {
    --score: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 4px 0;
    border-radius: 6px;
    background: color-mix(
      in srgb,
      color-mix(in srgb, var(--grade-perfect) calc(var(--score) * 100%), var(--grade-miss)) 35%,
      var(--pad)
    );
    font-variant-numeric: tabular-nums;
  }
  .bar-score .n {
    font-size: 10px;
    color: var(--muted);
  }
  .bar-score .pct {
    font-size: 13px;
    font-weight: 700;
  }
  .row {
    display: flex;
    gap: 8px;
  }
</style>
