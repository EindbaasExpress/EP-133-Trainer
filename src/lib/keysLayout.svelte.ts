import { computeKeysLayout, EP_SCALES, KEYS_PADS } from '../engine/keysLayout';
import { midi } from './midi.svelte';

const STORAGE_KEY = 'ep133.keysLayout';

interface Stored {
  root: number;
  scale: string;
  learned: number[] | null;
}

function load(): Stored {
  const fallback: Stored = { root: 60, scale: '12T', learned: null };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Stored> | null;
    if (!raw) return fallback;
    const root = Number(raw.root);
    const learned =
      Array.isArray(raw.learned) &&
      raw.learned.length === KEYS_PADS &&
      raw.learned.every((n) => Number.isInteger(n) && n >= 0 && n <= 127)
        ? raw.learned
        : null;
    return {
      root: Number.isInteger(root) && root >= 0 && root <= 127 ? root : fallback.root,
      scale: EP_SCALES.some((s) => s.id === raw.scale) ? (raw.scale as string) : fallback.scale,
      learned,
    };
  } catch {
    return fallback;
  }
}

/**
 * Which note each pad sends in KEYS mode: computed from the root note and
 * scale set on the EP-133, or learned by pressing all 12 pads in order.
 */
class KeysLayoutStore {
  #stored = load();
  /** The KEYS root note set on the EP-133 (sound edit, knob Y), e.g. 60 = C4. Lands on pad "1", not ".". */
  root = $state(this.#stored.root);
  scale = $state(this.#stored.scale);
  /** Notes recorded by "Learn layout"; overrides root and scale. */
  learned = $state.raw<number[] | null>(this.#stored.learned);
  learning = $state<'root' | 'layout' | null>(null);
  /** Notes recorded so far while learning the layout. */
  progress = $state.raw<number[]>([]);

  layout = $derived(this.learned ?? computeKeysLayout(this.root, this.scale));

  #unsubscribe: (() => void) | null = null;

  setRoot(root: number) {
    this.root = Math.min(127, Math.max(0, Math.round(root)));
    this.#save();
  }

  setScale(scale: string) {
    if (!EP_SCALES.some((s) => s.id === scale)) return;
    this.scale = scale;
    this.#save();
  }

  clearLearned() {
    this.learned = null;
    this.#save();
  }

  /** The next note received becomes the root (press pad "1" in KEYS mode — that's the root pad, not "."). */
  learnRoot() {
    this.#listen('root', (note) => {
      this.setRoot(note);
      this.cancelLearning();
    });
  }

  /** Records 12 notes: press the pads from "." (bottom-left) to "9" (top-right). */
  learnLayout() {
    this.#listen('layout', (note) => {
      this.progress = [...this.progress, note];
      if (this.progress.length < KEYS_PADS) return;
      this.learned = this.progress;
      this.#save();
      this.cancelLearning();
    });
  }

  cancelLearning() {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.learning = null;
    this.progress = [];
  }

  #listen(mode: 'root' | 'layout', onNote: (note: number) => void) {
    this.cancelLearning();
    this.learning = mode;
    this.#unsubscribe = midi.subscribe((e) => {
      if (e.kind === 'noteon') onNote(e.note);
    });
  }

  #save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ root: this.root, scale: this.scale, learned: this.learned } satisfies Stored),
      );
    } catch {
      // Not persisted when storage is unavailable.
    }
  }
}

export const keysLayout = new KeysLayoutStore();
