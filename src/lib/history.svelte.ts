import type { HistoryEntry } from '../engine/history';

const STORAGE_KEY = 'ep133.history';
/** Oldest runs drop off past this; keeps localStorage small and charts readable. */
const LIMIT = 300;

function isEntry(v: unknown): v is HistoryEntry {
  if (typeof v !== 'object' || v === null) return false;
  const e = v as Record<string, unknown>;
  return (
    Number.isInteger(e.id) &&
    Number.isFinite(e.at) &&
    (e.tab === 'timing' || e.tab === 'chord') &&
    typeof e.key === 'string' &&
    typeof e.label === 'string' &&
    typeof e.score === 'number'
  );
}

function load(): HistoryEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return Array.isArray(raw) ? raw.filter(isEntry) : [];
  } catch {
    return [];
  }
}

class HistoryStore {
  entries = $state.raw<HistoryEntry[]>(load());
  #nextId = 1 + this.entries.reduce((max, e) => Math.max(max, e.id), 0);

  /** Records a finished run. */
  add(entry: Omit<HistoryEntry, 'id' | 'at'>) {
    const next = [...this.entries, { ...entry, id: this.#nextId++, at: Date.now() }];
    this.entries = next.length > LIMIT ? next.slice(next.length - LIMIT) : next;
    this.#save();
  }

  clear() {
    this.entries = [];
    this.#save();
  }

  #save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // Not persisted when storage is unavailable.
    }
  }
}

export const history = new HistoryStore();
