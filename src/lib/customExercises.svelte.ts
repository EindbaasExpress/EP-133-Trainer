import { LANE_NAMES, type Exercise, type Lane } from '../engine/exercises';

const STORAGE_KEY = 'ep133.customExercises';
export const CUSTOM_PREFIX = 'custom:';

function isLane(v: unknown): v is Lane {
  if (typeof v !== 'object' || v === null) return false;
  const l = v as Record<string, unknown>;
  return typeof l.id === 'string' && typeof l.name === 'string' && typeof l.steps === 'string' && l.steps.length > 0;
}

function isExercise(v: unknown): v is Exercise {
  if (typeof v !== 'object' || v === null) return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.id === 'string' &&
    e.id.startsWith(CUSTOM_PREFIX) &&
    typeof e.name === 'string' &&
    e.kind === 'pattern' &&
    Number.isInteger(e.subdivision) &&
    (e.subdivision as number) > 0 &&
    Array.isArray(e.lanes) &&
    e.lanes.length > 0 &&
    e.lanes.every(isLane)
  );
}

function load(): Exercise[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return Array.isArray(raw) ? raw.filter(isExercise) : [];
  } catch {
    return [];
  }
}

/** Builds the step strings for a new custom pattern from which steps are "on" per lane. */
export function buildLanes(laneIds: readonly string[], subdivision: number, beatsPerBar: number, on: ReadonlySet<string>): Lane[] {
  const steps = beatsPerBar * subdivision;
  return laneIds.map((id) => ({
    id,
    name: LANE_NAMES[id] ?? id,
    steps: Array.from({ length: steps }, (_, i) => (on.has(`${id}:${i}`) ? 'x' : '.')).join(''),
  }));
}

class CustomExercisesStore {
  patterns = $state.raw<Exercise[]>(load());
  #nextId = 1;

  find(id: string): Exercise | null {
    return this.patterns.find((p) => p.id === id) ?? null;
  }

  /** Saves a new custom pattern; `lanes` with no hits at all are dropped. */
  add(name: string, subdivision: number, lanes: readonly Lane[]): Exercise {
    const kept = lanes.filter((l) => l.steps.includes('x'));
    const exercise: Exercise = {
      id: `${CUSTOM_PREFIX}${Date.now()}-${this.#nextId++}`,
      name: name.trim() || 'Custom pattern',
      description: 'Custom pattern',
      kind: 'pattern',
      subdivision,
      beatsPerBar: 4,
      lanes: kept.length ? kept : [...lanes],
      subClicks: false,
    };
    this.patterns = [...this.patterns, exercise];
    this.#save();
    return exercise;
  }

  remove(id: string) {
    this.patterns = this.patterns.filter((p) => p.id !== id);
    this.#save();
  }

  #save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.patterns));
    } catch {
      // Not persisted when storage is unavailable.
    }
  }
}

export const customExercises = new CustomExercisesStore();
