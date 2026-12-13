<script lang="ts">
  import { noteNameOf, pitchClassOf } from '../engine/chordNames';

  let {
    notes,
    roles = {},
    sharps = true,
    low = 36,
    high = 83,
    targets = [],
  }: {
    /** Highlighted MIDI notes. */
    notes: number[];
    /** Pitch classes (0–11) to tint lightly in every octave, e.g. a chord to play. */
    targets?: number[];
    /** Chord-tone label per pitch class, e.g. { C: "R" }. */
    roles?: Record<string, string>;
    sharps?: boolean;
    low?: number;
    high?: number;
  } = $props();

  const BLACK = new Set([1, 3, 6, 8, 10]);
  const isBlack = (n: number) => BLACK.has(((n % 12) + 12) % 12);

  // Widen to whole octaves so played notes outside the default range still show.
  const range = $derived.by(() => {
    const min = Math.min(low, ...notes);
    const max = Math.max(high, ...notes);
    return { start: Math.floor(min / 12) * 12, end: Math.ceil((max + 1) / 12) * 12 - 1 };
  });
  const keys = $derived.by(() => {
    const whites: number[] = [];
    const blacks: { note: number; afterWhite: number }[] = [];
    for (let n = range.start; n <= range.end; n++) {
      if (isBlack(n)) blacks.push({ note: n, afterWhite: whites.length });
      else whites.push(n);
    }
    return { whites, blacks };
  });
  const lit = $derived(new Set(notes));
  const ghost = $derived(new Set(targets));
  const chroma = (n: number) => ((n % 12) + 12) % 12;
  const whiteWidth = $derived(100 / keys.whites.length);
</script>

<div class="keyboard" role="img" aria-label="Keyboard: {notes.map((n) => noteNameOf(n, sharps)).join(', ') || 'no notes'}">
  {#each keys.whites as note (note)}
    <div class="white" class:on={lit.has(note)} class:ghost={ghost.has(chroma(note))}>
      {#if lit.has(note)}
        <span class="role">{roles[pitchClassOf(note, sharps)] ?? ''}</span>
        <span class="name">{noteNameOf(note, sharps)}</span>
      {:else if note % 12 === 0}
        <span class="name c">{noteNameOf(note, sharps)}</span>
      {/if}
    </div>
  {/each}
  {#each keys.blacks as { note, afterWhite } (note)}
    <div class="black" class:on={lit.has(note)} class:ghost={ghost.has(chroma(note))} style:left="{afterWhite * whiteWidth - whiteWidth * 0.3}%" style:width="{whiteWidth * 0.6}%">
      {#if lit.has(note)}
        <span class="role">{roles[pitchClassOf(note, sharps)] ?? ''}</span>
      {/if}
    </div>
  {/each}
</div>

<style>
  .keyboard {
    position: relative;
    display: flex;
    height: 120px;
    user-select: none;
  }
  .white {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 2px;
    padding-bottom: 6px;
    border: 1px solid var(--line);
    border-left-width: 0;
    background: var(--pad);
    border-radius: 0 0 4px 4px;
    font-size: 10px;
  }
  .white:first-child {
    border-left-width: 1px;
  }
  .black {
    position: absolute;
    top: 0;
    height: 62%;
    display: flex;
    justify-content: center;
    align-items: flex-end;
    padding-bottom: 4px;
    background: var(--fg);
    border-radius: 0 0 3px 3px;
    font-size: 9px;
    color: var(--bg);
  }
  .white.ghost {
    background: color-mix(in srgb, var(--accent) 18%, var(--pad));
  }
  .black.ghost {
    background: color-mix(in srgb, var(--accent) 45%, var(--fg));
  }
  .on,
  .white.ghost.on {
    background: var(--accent);
    color: #fff;
  }
  .black.on {
    background: color-mix(in srgb, var(--accent) 80%, #000);
  }
  .black .role {
    font-size: 9px;
    letter-spacing: -0.02em;
  }
  .role {
    font-weight: 800;
    font-size: 11px;
  }
  .name {
    font-variant-numeric: tabular-nums;
  }
  .c {
    color: var(--muted);
  }
</style>
