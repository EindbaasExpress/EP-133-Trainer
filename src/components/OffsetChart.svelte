<script lang="ts">
  import { LANE_NAMES, stepIndex } from '../engine/exercises';
  import type { JudgeWindows, Target } from '../engine/timingJudge';

  let {
    targets,
    bars,
    beatsPerBar,
    subdivision,
    windows,
    mean = null,
  }: {
    targets: Target[];
    bars: number;
    beatsPerBar: number;
    subdivision: number;
    windows: JudgeWindows;
    mean?: number | null;
  } = $props();

  /** ms shown above and below the zero line. */
  const RANGE = 80;

  const stepsPerBar = $derived(beatsPerBar * subdivision);
  const totalSteps = $derived(Math.max(1, bars * stepsPerBar));
  const x = (t: Target) => ((stepIndex(t, beatsPerBar, subdivision) + 0.5) / totalSteps) * 100;
  // Late hits plot above the line, early hits below.
  const y = (ms: number) => 50 - (Math.max(-RANGE, Math.min(RANGE, ms)) / RANGE) * 50;
  const bandStyle = (ms: number) => `top: ${y(ms)}%; height: ${y(-ms) - y(ms)}%`;
  const silentBars = $derived([...new Set(targets.filter((t) => t.silent).map((t) => t.bar))]);
  const describe = (t: Target) => {
    const lane = t.lane ? `${LANE_NAMES[t.lane] ?? t.lane}: ` : '';
    const at = `bar ${t.bar + 1} beat ${t.beat + 1}${subdivision > 1 ? `.${t.sub + 1}` : ''}`;
    if (!t.result) return `${lane}${at}`;
    if (t.result.grade === 'miss') return `${lane}miss at ${at}`;
    return `${lane}${t.result.grade} ${Math.round(t.result.offset ?? 0)} ms at ${at}`;
  };
</script>

<div class="chart" role="img" aria-label="Hit offsets per target">
  {#each silentBars as bar (bar)}
    <div class="silent" style:left="{(bar / bars) * 100}%" style:width="{100 / bars}%"></div>
  {/each}
  <div class="band ok" style={bandStyle(windows.ok)}></div>
  <div class="band good" style={bandStyle(windows.good)}></div>
  <div class="band perfect" style={bandStyle(windows.perfect)}></div>
  <div class="zero"></div>
  {#each { length: Math.max(0, bars - 1) } as _, b (b)}
    <div class="sep" style:left="{((b + 1) / bars) * 100}%"></div>
  {/each}
  {#if mean !== null}
    <div class="mean" style:top="{y(mean)}%" title="Average offset"></div>
  {/if}
  {#each targets as t (t.id)}
    {#if !t.result}
      <div class="pending" style:left="{x(t)}%" title={describe(t)}></div>
    {:else if t.result.grade === 'miss'}
      <div class="miss" style:left="{x(t)}%" title={describe(t)}>×</div>
    {:else}
      <div class="dot {t.result.grade}" style:left="{x(t)}%" style:top="{y(t.result.offset ?? 0)}%" title={describe(t)}></div>
    {/if}
  {/each}
  <span class="label late">late +{RANGE} ms</span>
  <span class="label early">early −{RANGE} ms</span>
</div>

<style>
  .chart {
    position: relative;
    height: 180px;
    border-radius: 8px;
    background: var(--pad);
    border: 1px solid var(--line);
    overflow: hidden;
  }
  .silent {
    position: absolute;
    top: 0;
    bottom: 0;
    background: repeating-linear-gradient(
      135deg,
      transparent 0 6px,
      color-mix(in srgb, var(--muted) 10%, transparent) 6px 12px
    );
  }
  .band {
    position: absolute;
    left: 0;
    right: 0;
  }
  .band.ok {
    background: color-mix(in srgb, var(--grade-ok) 10%, transparent);
  }
  .band.good {
    background: color-mix(in srgb, var(--grade-good) 12%, transparent);
  }
  .band.perfect {
    background: color-mix(in srgb, var(--grade-perfect) 16%, transparent);
  }
  .zero {
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    border-top: 1px solid var(--line);
  }
  .sep {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 1px dashed var(--line);
  }
  .mean {
    position: absolute;
    left: 0;
    right: 0;
    border-top: 2px dashed var(--accent);
  }
  .dot,
  .pending,
  .miss {
    position: absolute;
    transform: translate(-50%, -50%);
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }
  .dot.perfect {
    background: var(--grade-perfect);
  }
  .dot.good {
    background: var(--grade-good);
  }
  .dot.ok {
    background: var(--grade-ok);
  }
  .pending {
    top: 50%;
    width: 2px;
    height: 10px;
    background: var(--muted);
    opacity: 0.5;
  }
  .miss {
    top: 50%;
    font-size: 14px;
    font-weight: 700;
    line-height: 1;
    color: var(--grade-miss);
  }
  .label {
    position: absolute;
    left: 6px;
    font-size: 10px;
    color: var(--muted);
  }
  .late {
    top: 4px;
  }
  .early {
    bottom: 4px;
  }
</style>
