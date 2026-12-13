/** Scales offered by the EP-133 in KEYS mode (−/+ while in KEYS). */
export const EP_SCALES = [
  { id: '12T', label: 'Chromatic (12T)', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  { id: 'MAJ', label: 'Major (MAJ)', intervals: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'MIN', label: 'Minor (MIN)', intervals: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'DOR', label: 'Dorian (DOR)', intervals: [0, 2, 3, 5, 7, 9, 10] },
  { id: 'PHR', label: 'Phrygian (PHR)', intervals: [0, 1, 3, 5, 7, 8, 10] },
  { id: 'LYD', label: 'Lydian (LYD)', intervals: [0, 2, 4, 6, 7, 9, 11] },
  { id: 'MIX', label: 'Mixolydian (MIX)', intervals: [0, 2, 4, 5, 7, 9, 10] },
  { id: 'LOC', label: 'Locrian (LOC)', intervals: [0, 1, 3, 5, 6, 8, 10] },
  { id: 'MA.P', label: 'Major pentatonic (MA.P)', intervals: [0, 2, 4, 7, 9] },
  { id: 'MI.P', label: 'Minor pentatonic (MI.P)', intervals: [0, 3, 5, 7, 10] },
] as const;

export const KEYS_PADS = 12;

/**
 * Pad index (0 = "." bottom-left … 11 = "9" top-right) that plays the root
 * note. Measured on real hardware in chromatic (12T) mode: pad "." sends
 * root−3, "0" root−2, "ENTER" root−1, "1" root, … up to "9" at root+8. So
 * the root lands on pad "1", not pad ".", with the three pads before it
 * wrapping to the notes just below the root. Inferred (not hardware-tested)
 * for the other scales: the same 3-pad offset is applied to the scale step
 * before the usual octave wrap.
 */
export const ROOT_PAD_OFFSET = 3;

/**
 * Note per pad (index 0 = "." … 11 = "9"), computed from the root note and
 * scale set on the EP-133. A learned layout can override this when the
 * device differs. See `ROOT_PAD_OFFSET` for the root's actual pad position.
 */
export function computeKeysLayout(root: number, scaleId: string): number[] {
  const scale = EP_SCALES.find((s) => s.id === scaleId) ?? EP_SCALES[0];
  const n = scale.intervals.length;
  return Array.from({ length: KEYS_PADS }, (_, i) => {
    const j = i - ROOT_PAD_OFFSET;
    const step = ((j % n) + n) % n;
    return root + 12 * Math.floor(j / n) + scale.intervals[step];
  });
}

/** Pad indices whose note belongs to one of the pitch classes. */
export function padsForChromas(layout: readonly number[], chromas: readonly number[]): number[] {
  const set = new Set(chromas);
  return layout.flatMap((note, i) => (set.has(((note % 12) + 12) % 12) ? [i] : []));
}

/** Chord tones that no pad can play with this layout. */
export function unreachableChromas(layout: readonly number[], chromas: readonly number[]): number[] {
  const available = new Set(layout.map((n) => ((n % 12) + 12) % 12));
  return chromas.filter((c) => !available.has(c));
}
