<script lang="ts">
  import { progressionChords, type ProgressionStep } from '../engine/chordTheory';
  import { chordTrainer as trainer } from '../lib/chordTrainer.svelte';
  import { customProgressions } from '../lib/customProgressions.svelte';

  const ROMAN_PLAIN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  let { locked = false }: { locked?: boolean } = $props();

  let open = $state(false);
  let name = $state('');
  let steps = $state<ProgressionStep[]>([]);

  // Built against the trainer's current key mode, so roman numerals and chord
  // names in the preview match what this progression will show once saved.
  const preview = $derived(
    steps.length ? progressionChords({ id: 'draft', name: '', mode: trainer.keyMode, steps }, trainer.keyRoot, trainer.sevenths) : [],
  );

  function addStep(degree: number) {
    steps = [...steps, { degree, harmonic: false }];
  }

  function removeStep(i: number) {
    steps = steps.filter((_, idx) => idx !== i);
  }

  function toggleHarmonic(i: number, harmonic: boolean) {
    steps = steps.map((s, idx) => (idx === i ? { ...s, harmonic } : s));
  }

  function resetDraft() {
    name = '';
    steps = [];
  }

  function save() {
    if (!name.trim() || !steps.length) return;
    const progression = customProgressions.add(name, trainer.keyMode, steps);
    resetDraft();
    open = false;
    trainer.setPrefs({ progressionId: progression.id });
  }

  function remove(id: string) {
    if (trainer.progressionId === id) trainer.setPrefs({ progressionId: trainer.keyMode === 'major' ? 'pop' : 'minor-pop' });
    customProgressions.remove(id);
  }
</script>

<div class="progression-editor">
  <button type="button" class="toggle" onclick={() => (open = !open)} disabled={locked}>
    {open ? '▾' : '▸'} New custom progression ({trainer.keyMode})
  </button>

  {#if open}
    <div class="draft">
      <label class="field wide">
        <span>Name</span>
        <input type="text" bind:value={name} placeholder="My progression" maxlength={40} />
      </label>

      <div class="pick-row">
        {#each ROMAN_PLAIN as label, i (label)}
          <button type="button" onclick={() => addStep(i + 1)}>+{label}</button>
        {/each}
      </div>

      {#if steps.length}
        <ol class="strip">
          {#each preview as chord, i (i)}
            <li>
              <span class="r">{chord.roman}</span>
              <span class="s">{chord.display}</span>
              {#if trainer.keyMode === 'minor'}
                <label class="harmonic">
                  <input
                    type="checkbox"
                    checked={!!steps[i].harmonic}
                    onchange={(e) => toggleHarmonic(i, e.currentTarget.checked)}
                  />
                  harm.
                </label>
              {/if}
              <button type="button" class="remove" onclick={() => removeStep(i)} aria-label="Remove step {i + 1}">×</button>
            </li>
          {/each}
        </ol>
        <p class="hint">"harm." borrows the harmonic-minor V/VII, as the built-in minor progressions do.</p>
      {:else}
        <p class="hint">Add scale degrees to build a progression, e.g. I, V, vi, IV.</p>
      {/if}

      <div class="row">
        <button class="primary" onclick={save} disabled={!name.trim() || !steps.length}>Save progression</button>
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

  {#if customProgressions.progressions.length}
    <ul class="saved">
      {#each customProgressions.progressions as p (p.id)}
        <li>
          <span>{p.name} <small>({p.mode})</small></span>
          <button onclick={() => remove(p.id)} disabled={locked}>Delete</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .progression-editor {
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
  .pick-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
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
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--pad);
  }
  .r {
    font-size: 12px;
    color: var(--accent);
    font-weight: 700;
  }
  .s {
    font-size: 14px;
    font-weight: 700;
  }
  .harmonic {
    display: flex;
    align-items: center;
    gap: 2px;
    font-size: 11px;
    color: var(--muted);
  }
  .remove {
    padding: 0 4px;
    font-size: 14px;
    line-height: 1;
    color: var(--muted);
  }
  .row {
    display: flex;
    gap: 8px;
  }
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--muted);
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
