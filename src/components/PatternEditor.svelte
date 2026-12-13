<script lang="ts">
  import { LANE_NAMES } from '../engine/exercises';
  import { buildLanes, customExercises } from '../lib/customExercises.svelte';
  import { timingTrainer as trainer } from '../lib/timingTrainer.svelte';

  const LANE_IDS = Object.keys(LANE_NAMES);
  const SUBDIVISIONS = [
    { value: 1, label: 'Quarter notes' },
    { value: 2, label: 'Eighth notes' },
    { value: 4, label: 'Sixteenth notes' },
  ] as const;
  /** Custom patterns are one 4/4 bar, like the built-in ones. */
  const BEATS_PER_BAR = 4;

  let { locked = false }: { locked?: boolean } = $props();

  let open = $state(false);
  let name = $state('');
  let subdivision = $state(2);
  let activeLanes = $state<string[]>(['kick', 'snare']);
  let on = $state<Set<string>>(new Set());

  const steps = $derived(BEATS_PER_BAR * subdivision);

  function setSubdivision(n: number) {
    subdivision = n;
    on = new Set();
  }

  function toggleLaneUse(id: string, checked: boolean) {
    activeLanes = checked ? [...activeLanes, id] : activeLanes.filter((l) => l !== id);
  }

  function toggleStep(laneId: string, step: number) {
    const key = `${laneId}:${step}`;
    const next = new Set(on);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    on = next;
  }

  function resetDraft() {
    name = '';
    subdivision = 2;
    activeLanes = ['kick', 'snare'];
    on = new Set();
  }

  function save() {
    if (!name.trim() || !activeLanes.length) return;
    const lanes = buildLanes(activeLanes, subdivision, BEATS_PER_BAR, on);
    const exercise = customExercises.add(name, subdivision, lanes);
    resetDraft();
    open = false;
    trainer.setPrefs({ exerciseId: exercise.id });
  }

  function remove(id: string) {
    if (trainer.exerciseId === id) trainer.setPrefs({ exerciseId: 'quarters' });
    customExercises.remove(id);
  }
</script>

<div class="pattern-editor">
  <button type="button" class="toggle" onclick={() => (open = !open)} disabled={locked}>
    {open ? '▾' : '▸'} New custom pattern
  </button>

  {#if open}
    <div class="draft">
      <div class="fields">
        <label class="field wide">
          <span>Name</span>
          <input type="text" bind:value={name} placeholder="My pattern" maxlength={40} />
        </label>
        <label class="field">
          <span>Subdivision</span>
          <select value={subdivision} onchange={(e) => setSubdivision(Number(e.currentTarget.value))}>
            {#each SUBDIVISIONS as s (s.value)}
              <option value={s.value}>{s.label}</option>
            {/each}
          </select>
        </label>
      </div>

      <fieldset class="lane-pick">
        <legend>Lanes (press one or more pads)</legend>
        {#each LANE_IDS as id (id)}
          <label>
            <input
              type="checkbox"
              checked={activeLanes.includes(id)}
              onchange={(e) => toggleLaneUse(id, e.currentTarget.checked)}
            />
            {LANE_NAMES[id]}
          </label>
        {/each}
      </fieldset>

      {#if activeLanes.length}
        <div class="grid" style:--steps={steps}>
          {#each activeLanes as id (id)}
            <div class="lane-name">{LANE_NAMES[id]}</div>
            {#each { length: steps } as _, i (i)}
              <button
                type="button"
                class="cell"
                class:on={on.has(`${id}:${i}`)}
                class:beat={i % subdivision === 0}
                onclick={() => toggleStep(id, i)}
                aria-label="{LANE_NAMES[id]} step {i + 1}"
              ></button>
            {/each}
          {/each}
        </div>
      {/if}

      <div class="row">
        <button class="primary" onclick={save} disabled={!name.trim() || !activeLanes.length}>Save pattern</button>
        <button
          onclick={() => {
            resetDraft();
            open = false;
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  {/if}

  {#if customExercises.patterns.length}
    <ul class="saved">
      {#each customExercises.patterns as p (p.id)}
        <li>
          <span>{p.name}</span>
          <button onclick={() => remove(p.id)} disabled={locked}>Delete</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .pattern-editor {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .toggle {
    align-self: flex-start;
    background: none;
    border: none;
    padding: 0;
    color: var(--muted);
    font-size: 12px;
    cursor: pointer;
  }
  .draft {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px;
    border-radius: 8px;
    background: var(--panel-2);
  }
  .fields {
    display: grid;
    grid-template-columns: 2fr 1fr;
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
  .lane-pick {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    border: none;
    padding: 0;
    margin: 0;
    font-size: 13px;
  }
  .lane-pick legend {
    width: 100%;
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 4px;
  }
  .grid {
    display: grid;
    grid-template-columns: 70px repeat(var(--steps), minmax(0, 1fr));
    gap: 3px;
    align-items: center;
  }
  .lane-name {
    font-size: 12px;
    font-weight: 600;
  }
  .cell {
    height: 24px;
    padding: 0;
    border-radius: 4px;
    background: var(--pad);
    border: 1px solid var(--line);
    cursor: pointer;
  }
  .cell.beat {
    border-left-color: var(--muted);
  }
  .cell.on {
    background: var(--accent);
    border-color: var(--accent);
  }
  .row {
    display: flex;
    gap: 8px;
  }
  .saved {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 13px;
  }
  .saved li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 8px;
    border-radius: 6px;
    background: var(--panel-2);
  }
</style>
