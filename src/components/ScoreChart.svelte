<script lang="ts">
  let { scores }: { scores: readonly number[] } = $props();

  const x = (i: number) => (scores.length > 1 ? (i / (scores.length - 1)) * 100 : 50);
  const y = (score: number) => 100 - Math.max(0, Math.min(100, score));
  const points = $derived(scores.map((s, i) => `${x(i)},${y(s)}`).join(' '));
</script>

<svg class="chart" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Score per run, oldest to newest">
  <line x1="0" y1={y(100)} x2="100" y2={y(100)} class="grid" vector-effect="non-scaling-stroke" />
  <line x1="0" y1={y(50)} x2="100" y2={y(50)} class="grid" vector-effect="non-scaling-stroke" />
  <line x1="0" y1={y(0)} x2="100" y2={y(0)} class="grid" vector-effect="non-scaling-stroke" />
  {#if scores.length > 1}
    <polyline {points} class="line" vector-effect="non-scaling-stroke" />
  {/if}
  {#each scores as s, i (i)}
    <circle cx={x(i)} cy={y(s)} r="1.8" class="dot" vector-effect="non-scaling-stroke">
      <title>Run {i + 1}: {s}%</title>
    </circle>
  {/each}
</svg>

<style>
  .chart {
    width: 100%;
    height: 140px;
    border-radius: 8px;
    background: var(--pad);
    border: 1px solid var(--line);
  }
  .grid {
    stroke: var(--line);
    stroke-width: 1;
  }
  .line {
    fill: none;
    stroke: var(--accent);
    stroke-width: 1.5;
  }
  .dot {
    fill: var(--accent);
  }
</style>
