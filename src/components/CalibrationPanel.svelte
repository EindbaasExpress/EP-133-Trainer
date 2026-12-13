<script lang="ts">
  import {
    calibration,
    CALIBRATION_BPM,
    CALIBRATION_CLICKS,
    DEVICE_DELAY_THRESHOLD_MS,
    OFFSET_MAX,
    OFFSET_MIN,
  } from '../lib/calibration.svelte';
  import { midi } from '../lib/midi.svelte';

  const CHART_RANGE = 150;
  const x = (ms: number) => 50 + (Math.max(-CHART_RANGE, Math.min(CHART_RANGE, ms)) / CHART_RANGE) * 50;
  const signed = (ms: number) => `${ms > 0 ? '+' : ''}${Math.round(ms)}`;
</script>

<section class="panel calibration">
  <h2>Latency calibration <span class="optional">optional</span></h2>
  <p class="hint">
    The app already corrects for the audio delay your browser reports, so most setups need no calibration. Use it when
    scoring feels consistently off, typically with Bluetooth headphones, HDMI or TV speakers, or some audio interfaces.
  </p>
  <p class="hint">
    Tap any EP-133 pad in time with the clicks ({CALIBRATION_BPM} BPM, one bar count-in, then {CALIBRATION_CLICKS} clicks),
    using the headphones or speakers you'll practise with.
  </p>

  {#if midi.status !== 'ready' || !midi.inputId}
    <p class="warn">Connect the EP-133 on the Setup tab first.</p>
  {/if}

  <div class="row">
    {#if calibration.phase === 'running'}
      <button onclick={() => calibration.cancel()}>Cancel</button>
      <span class="progress">Taps: {calibration.tapCount}</span>
    {:else}
      <button class="primary" onclick={() => calibration.start()} disabled={midi.status !== 'ready' || !midi.inputId}>
        {calibration.phase === 'done' ? 'Run again' : 'Start calibration'}
      </button>
    {/if}
  </div>

  {#if calibration.error}
    <p class="warn">{calibration.error}</p>
  {/if}

  {#if calibration.phase === 'done' && calibration.summary}
    {@const r = calibration.summary}
    <div class="result">
      <svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-label="Tap offsets">
        <line x1="50" x2="50" y1="0" y2="24" class="zero" />
        <line x1={x(r.median)} x2={x(r.median)} y1="2" y2="22" class="median" />
        {#each calibration.offsets as offset, i (i)}
          <line x1={x(offset)} x2={x(offset)} y1="7" y2="17" class="tap" />
        {/each}
      </svg>
      <div class="axis"><span>−{CHART_RANGE} ms (early)</span><span>0</span><span>+{CHART_RANGE} ms (late)</span></div>
      <dl>
        <dt>Typical offset</dt>
        <dd>{signed(r.median)} ms</dd>
        <dt>Spread (±1 SD)</dt>
        <dd>±{Math.round(r.stdDev)} ms</dd>
        <dt>Taps used</dt>
        <dd>{r.count} of {CALIBRATION_CLICKS}{r.rejected ? `, ${r.rejected} outlier${r.rejected > 1 ? 's' : ''} ignored` : ''}</dd>
      </dl>
      {#if Math.abs(r.median) < DEVICE_DELAY_THRESHOLD_MS}
        <p class="advice">
          This is within normal human timing (most players land slightly ahead of a click), so there's probably no extra
          device delay. Keeping the offset at 0 ms lets the Timing trainer show your own tendency to rush or drag.
        </p>
        <button onclick={() => calibration.apply()}>Use {signed(r.median)} ms anyway</button>
      {:else}
        <p class="advice">
          That's more than human timing usually explains, so your setup likely adds delay the browser doesn't report.
          Using this offset will correct it.
        </p>
        <button class="primary" onclick={() => calibration.apply()}>Use {signed(r.median)} ms</button>
      {/if}
    </div>
  {/if}

  <div class="current">
    <label for="offset">Current offset: <strong>{signed(calibration.offsetMs)} ms</strong></label>
    <input
      id="offset"
      type="range"
      min={OFFSET_MIN}
      max={OFFSET_MAX}
      step="1"
      value={calibration.offsetMs}
      oninput={(e) => calibration.setOffset(Number(e.currentTarget.value))}
    />
    <button onclick={() => calibration.setOffset(0)} disabled={calibration.offsetMs === 0}>Reset</button>
  </div>
  <p class="hint">
    The Timing trainer subtracts this from every pad hit before scoring. Leave it at 0 ms unless calibration shows extra
    device delay.
  </p>
</section>

<style>
  .calibration {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .hint,
  .warn,
  .advice {
    margin: 0;
  }
  .optional {
    margin-left: 6px;
    padding: 1px 6px;
    border-radius: 4px;
    background: var(--panel-2);
    font-size: 11px;
    font-weight: 500;
    color: var(--muted);
    vertical-align: middle;
  }
  .advice {
    font-size: 13px;
  }
  .warn {
    font-size: 13px;
    color: var(--error);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .progress {
    font-variant-numeric: tabular-nums;
  }
  .result {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-radius: 10px;
    background: var(--panel-2);
  }
  svg {
    width: 100%;
    height: 36px;
    background: var(--pad);
    border-radius: 6px;
  }
  line {
    vector-effect: non-scaling-stroke;
  }
  .zero {
    stroke: var(--line);
    stroke-width: 1;
  }
  .median {
    stroke: var(--accent);
    stroke-width: 2;
  }
  .tap {
    stroke: var(--fg);
    stroke-width: 2;
    opacity: 0.5;
  }
  .axis {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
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
  .result button {
    align-self: flex-start;
  }
  .current {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    font-size: 13px;
  }
  .current input {
    flex: 1;
    min-width: 120px;
  }
</style>
