import type { KeyMode, Progression, ProgressionStep } from '../engine/chordTheory';

const STORAGE_KEY = 'ep133.customProgressions';
export const CUSTOM_PREFIX = 'custom:';

function isStep(v: unknown): v is ProgressionStep {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    Number.isInteger(s.degree) &&
    (s.degree as number) >= 1 &&
    (s.degree as number) <= 7 &&
    (s.harmonic === undefined || typeof s.harmonic === 'boolean')
  );
}

function isProgression(v: unknown): v is Progression {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    p.id.startsWith(CUSTOM_PREFIX) &&
    typeof p.name === 'string' &&
    (p.mode === 'major' || p.mode === 'minor') &&
    Array.isArray(p.steps) &&
    p.steps.length > 0 &&
    p.steps.every(isStep)
  );
}

function load(): Progression[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return Array.isArray(raw) ? raw.filter(isProgression) : [];
  } catch {
    return [];
  }
}

class CustomProgressionsStore {
  progressions = $state.raw<Progression[]>(load());
  #nextId = 1;

  find(id: string): Progression | null {
    return this.progressions.find((p) => p.id === id) ?? null;
  }

  add(name: string, mode: KeyMode, steps: readonly ProgressionStep[]): Progression {
    const progression: Progression = {
      id: `${CUSTOM_PREFIX}${Date.now()}-${this.#nextId++}`,
      name: name.trim() || 'Custom progression',
      mode,
      steps: [...steps],
    };
    this.progressions = [...this.progressions, progression];
    this.#save();
    return progression;
  }

  remove(id: string) {
    this.progressions = this.progressions.filter((p) => p.id !== id);
    this.#save();
  }

  #save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progressions));
    } catch {
      // Not persisted when storage is unavailable.
    }
  }
}

export const customProgressions = new CustomProgressionsStore();
