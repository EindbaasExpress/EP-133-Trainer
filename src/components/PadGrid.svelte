<script lang="ts">
  import { SvelteMap } from 'svelte/reactivity';
  import {
    GROUPS,
    PAD_LABELS,
    PAD_ROWS,
    lookupPad,
    notesForPad,
    padKey,
    padLabel,
    samePad,
    type Group,
  } from '../midi/ep133Map';
  import { noteName } from '../midi/music';
  import { midi } from '../lib/midi.svelte';
  import { padMap } from '../lib/padMap.svelte';

  let { now }: { now: number } = $props();

  const FLASH_MS = 180;
  const lastHit = new SvelteMap<string, number>();
  let activeGroup = $state<Group>('A');
  let fileInput: HTMLInputElement | undefined = $state();
  let message = $state<{ text: string; error: boolean } | null>(null);

  function exportMapping() {
    const url = URL.createObjectURL(new Blob([padMap.exportJson()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ep133-pad-mapping.json';
    link.click();
    URL.revokeObjectURL(url);
    message = { text: 'Mapping exported.', error: false };
  }

  async function importMapping(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    message = padMap.importJson(await file.text())
      ? { text: `Mapping imported from ${file.name}.`, error: false }
      : { text: `${file.name} isn't a valid pad mapping file.`, error: true };
  }

  $effect(() =>
    midi.subscribe((e) => {
      if (e.kind !== 'noteon') return;
      const pad = lookupPad(padMap.map, e.note);
      if (!pad) return;
      lastHit.set(padKey(pad), e.time);
      activeGroup = pad.group;
    }),
  );

  /** Highest held velocity per pad, across all channels. */
  const heldPads = $derived.by(() => {
    const result = new Map<string, number>();
    for (const h of midi.held.values()) {
      const pad = lookupPad(padMap.map, h.note);
      if (!pad) continue;
      const key = padKey(pad);
      result.set(key, Math.max(result.get(key) ?? 0, h.velocity));
    }
    return result;
  });
</script>

<section class="panel pads">
  <header>
    <h2>Pads</h2>
    <div class="tools">
      <button class:on={padMap.learning} onclick={() => padMap.toggleLearning()}>
        {padMap.learning ? 'Done' : 'Learn mapping'}
      </button>
      <button onclick={() => padMap.reset()} disabled={padMap.isDefault}>Reset mapping</button>
      <button onclick={exportMapping} title="Save the mapping to a file">Export</button>
      <button onclick={() => fileInput?.click()} title="Load a mapping file">Import</button>
      <input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={importMapping} />
    </div>
  </header>

  <p class="hint">
    {#if message}
      <span class:error={message.error}>{message.text}</span>
    {/if}
    {padMap.isDefault ? 'Using the default EP-133 mapping.' : 'Custom mapping, saved in this browser.'}
  </p>

  {#if padMap.learning}
    <p class="hint">
      {#if padMap.learnTarget}
        Press a pad on the EP-133 to assign it to <strong>{padLabel(padMap.learnTarget)}</strong>.
      {:else}
        Click a pad below, then press the matching pad on the EP-133.
      {/if}
    </p>
  {/if}

  <div class="groups">
    {#each GROUPS as group (group)}
      <div class="group" class:active={group === activeGroup}>
        <div class="group-name">{group}</div>
        <div class="keypad">
          {#each PAD_ROWS as row, r (r)}
            {#each row as index (index)}
              {@const pad = { group, index }}
              {@const key = padKey(pad)}
              {@const velocity = heldPads.get(key)}
              {@const hit = lastHit.get(key)}
              {@const notes = notesForPad(padMap.map, pad)}
              <button
                class="pad"
                class:held={velocity !== undefined}
                class:flash={hit !== undefined && now - hit < FLASH_MS}
                class:target={samePad(padMap.learnTarget, pad)}
                class:learning={padMap.learning}
                style:--vel={(velocity ?? 0) / 127}
                aria-label={`Pad ${padLabel(pad)}`}
                onclick={() => padMap.selectLearnTarget(pad)}
              >
                <span class="label" class:word={PAD_LABELS[index].length > 1}>{PAD_LABELS[index]}</span>
                <span class="note">{notes.length ? notes.map(noteName).join(' ') : '—'}</span>
              </button>
            {/each}
          {/each}
        </div>
      </div>
    {/each}
  </div>
</section>

<style>
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .error {
    color: var(--error);
  }
  .tools .on {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .groups {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 10px;
    margin-top: 12px;
  }
  .group {
    min-width: 0;
    padding: 8px;
    border-radius: 10px;
    border: 1px solid transparent;
  }
  .group.active {
    border-color: var(--line);
    background: var(--panel-2);
  }
  .group-name {
    font-weight: 700;
    margin-bottom: 6px;
    color: var(--muted);
  }
  .active .group-name {
    color: var(--accent);
  }
  .keypad {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
  }
  .pad {
    --vel: 0;
    min-width: 0;
    aspect-ratio: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 4px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--pad);
    color: var(--fg);
    cursor: default;
    transition: background 120ms ease-out;
  }
  .pad.learning {
    cursor: pointer;
  }
  .pad.learning:hover {
    border-color: var(--accent);
  }
  .pad.flash {
    background: color-mix(in srgb, var(--accent) 45%, var(--pad));
    transition: none;
  }
  .pad.held {
    background: color-mix(in srgb, var(--accent) calc(40% + var(--vel) * 60%), var(--pad));
    color: #fff;
    transition: none;
  }
  .pad.target {
    outline: 2px dashed var(--accent);
    outline-offset: 2px;
  }
  .label {
    font-size: 14px;
    font-weight: 700;
    line-height: 1;
  }
  .label.word {
    font-size: 10px;
    letter-spacing: 0.04em;
  }
  .note {
    font-size: 10px;
    opacity: 0.7;
  }
</style>
