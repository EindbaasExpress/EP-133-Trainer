<script lang="ts">
  import type { Exercise } from '../engine/exercises';
  import type { Target } from '../engine/timingJudge';
  import type { BeatPosition } from '../lib/metronome.svelte';

  let {
    exercise,
    beatsPerBar,
    targets,
    position,
    padLabels,
  }: {
    exercise: Exercise;
    beatsPerBar: number;
    targets: Target[];
    position: BeatPosition | null;
    padLabels: Record<string, string>;
  } = $props();

  const steps = $derived(beatsPerBar * exercise.subdivision);
  // No playhead in count-in or silent bars.
  const current = $derived(
    position && !position.countIn && !position.muted ? position.beat * exercise.subdivision + position.sub : null,
  );
  /** Most recent grade per lane and step within the bar. */
  const latest = $derived.by(() => {
    const grades = new Map<string, string>();
    for (const t of targets) {
      if (t.result) grades.set(`${t.lane}:${t.beat * exercise.subdivision + t.sub}`, t.result.grade);
    }
    return grades;
  });
</script>

<div class="grid" style:--steps={steps} role="img" aria-label="Pattern grid">
  {#each exercise.lanes as lane (lane.id)}
    <div class="lane-name">
      {lane.name}
      <small>{padLabels[lane.id] ?? ''}</small>
    </div>
    {#each { length: steps } as _, i (i)}
      {@const on = lane.steps[i % lane.steps.length] === 'x'}
      <div
        class="cell {on ? (latest.get(`${lane.id}:${i}`) ?? '') : ''}"
        class:on
        class:now={current === i}
        class:beat={i % exercise.subdivision === 0}
      ></div>
    {/each}
  {/each}
</div>

<style>
  .grid {
    display: grid;
    grid-template-columns: 90px repeat(var(--steps), minmax(0, 1fr));
    gap: 3px;
    align-items: center;
  }
  .lane-name {
    display: flex;
    flex-direction: column;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.2;
  }
  .lane-name small {
    font-weight: 400;
    color: var(--muted);
  }
  .cell {
    height: 26px;
    border-radius: 4px;
    background: var(--panel-2);
    border: 1px solid transparent;
  }
  .cell.beat {
    border-left-color: var(--line);
  }
  .cell.on {
    background: color-mix(in srgb, var(--fg) 55%, var(--pad));
  }
  .cell.on.perfect {
    background: var(--grade-perfect);
  }
  .cell.on.good {
    background: var(--grade-good);
  }
  .cell.on.ok {
    background: var(--grade-ok);
  }
  .cell.on.miss {
    background: var(--grade-miss);
  }
  .cell.now {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
</style>
