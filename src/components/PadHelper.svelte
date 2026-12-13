<script lang="ts">
  import { noteNameOf } from '../engine/chordNames';
  import { PAD_LABELS, PAD_ROWS } from '../midi/ep133Map';

  let {
    layout,
    targets = [],
    roles = {},
    held = [],
    sharps = true,
  }: {
    /** Note per pad, index 0 = "." … 11 = "9". */
    layout: number[];
    /** Pitch classes to press. */
    targets?: number[];
    /** Chord-tone label per pitch class. */
    roles?: Record<number, string>;
    /** MIDI notes currently held. */
    held?: number[];
    sharps?: boolean;
  } = $props();

  const chroma = (n: number) => ((n % 12) + 12) % 12;
  const targetSet = $derived(new Set(targets));
  const heldSet = $derived(new Set(held));
</script>

<div class="keypad" role="img" aria-label="EP-133 pads in KEYS mode">
  {#each PAD_ROWS as row, r (r)}
    {#each row as index (index)}
      {@const note = layout[index]}
      {@const isTarget = targetSet.has(chroma(note))}
      {@const isHeld = heldSet.has(note)}
      <div class="pad" class:target={isTarget} class:held={isHeld} class:wrong={isHeld && targets.length > 0 && !isTarget}>
        <span class="label">{PAD_LABELS[index]}</span>
        <span class="note">{noteNameOf(note, sharps)}</span>
        <span class="role">{isTarget ? (roles[chroma(note)] ?? '') : ''}</span>
      </div>
    {/each}
  {/each}
</div>

<style>
  .keypad {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    max-width: 260px;
  }
  .pad {
    aspect-ratio: 1.15;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--pad);
    min-width: 0;
  }
  .label {
    font-size: 10px;
    color: var(--muted);
  }
  .note {
    font-size: 15px;
    font-weight: 700;
  }
  .role {
    font-size: 11px;
    font-weight: 800;
    min-height: 13px;
    color: var(--accent);
  }
  .pad.target {
    border: 2px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, var(--pad));
  }
  .pad.held {
    background: var(--grade-perfect);
    border-color: var(--grade-perfect);
    color: #fff;
  }
  .pad.held .label,
  .pad.held .role {
    color: #fff;
  }
  .pad.wrong {
    background: var(--grade-miss);
    border-color: var(--grade-miss);
  }
</style>
