export interface ChordCapture {
  /** Sorted, distinct MIDI notes. */
  notes: number[];
  /** Timestamp of the first note-on of the chord. */
  time: number;
}

/** A chord is committed at the latest this long after its first note, even if notes keep arriving. */
const MAX_SPREAD_FACTOR = 4;

/**
 * Groups note-ons into chords. Notes that start within `windowMs` of each
 * other belong to the same chord; the chord is committed once no new note has
 * arrived for `windowMs`. Notes still held from earlier are included, so
 * adding a note to a held chord produces the bigger chord. Notes tapped and
 * released before the commit still count, so short stabs are captured too.
 */
export class ChordDetector {
  windowMs: number;
  /** "channel:note" → note */
  #held = new Map<string, number>();
  #burst = new Set<number>();
  #burstStart: number | null = null;
  #lastOn = 0;

  constructor(windowMs = 60) {
    this.windowMs = windowMs;
  }

  /** Distinct held notes, lowest first. */
  get heldNotes(): number[] {
    return [...new Set(this.#held.values())].sort((a, b) => a - b);
  }

  /** Time at which the pending chord will be committed, or null. */
  get deadline(): number | null {
    if (this.#burstStart === null) return null;
    return Math.min(this.#lastOn + this.windowMs, this.#burstStart + this.windowMs * MAX_SPREAD_FACTOR);
  }

  /**
   * Returns the previous chord if its window had already closed before this
   * note (e.g. when the poll timer ran late), so it isn't merged with this one.
   */
  noteOn(note: number, time: number, channel = 1): ChordCapture | null {
    const deadline = this.deadline;
    const committed = deadline !== null && time >= deadline ? this.#commit() : null;
    this.#held.set(`${channel}:${note}`, note);
    this.#burst.add(note);
    if (this.#burstStart === null) this.#burstStart = time;
    this.#lastOn = time;
    return committed;
  }

  noteOff(note: number, channel = 1) {
    this.#held.delete(`${channel}:${note}`);
  }

  /** Returns the chord once its window has closed, otherwise null. */
  poll(now: number): ChordCapture | null {
    const deadline = this.deadline;
    if (deadline === null || now < deadline) return null;
    return this.#commit();
  }

  #commit(): ChordCapture {
    const notes = [...new Set([...this.#held.values(), ...this.#burst])].sort((a, b) => a - b);
    const capture = { notes, time: this.#burstStart! };
    this.#burst.clear();
    this.#burstStart = null;
    return capture;
  }

  reset() {
    this.#held.clear();
    this.#burst.clear();
    this.#burstStart = null;
  }
}
