import {
  assignNote,
  createDefaultMap,
  exportNoteMap,
  isDefaultMap,
  parseNoteMap,
  type NoteMap,
  type PadRef,
} from '../midi/ep133Map';
import type { MidiEvent } from '../midi/parser';

const STORAGE_KEY = 'ep133.noteMap';

function load(): NoteMap {
  try {
    return parseNoteMap(localStorage.getItem(STORAGE_KEY)) ?? createDefaultMap();
  } catch {
    return createDefaultMap();
  }
}

class PadMapStore {
  map = $state.raw<NoteMap>(load());
  learning = $state(false);
  learnTarget = $state<PadRef | null>(null);
  isDefault = $derived(isDefaultMap(this.map));

  toggleLearning() {
    this.learning = !this.learning;
    this.learnTarget = null;
  }

  selectLearnTarget(pad: PadRef) {
    if (this.learning) this.learnTarget = pad;
  }

  /** In learn mode, the next note-on is assigned to the selected pad. */
  handle(event: MidiEvent) {
    if (!this.learnTarget || event.kind !== 'noteon') return;
    this.#set(assignNote(this.map, event.note, this.learnTarget));
    this.learnTarget = null;
  }

  reset() {
    this.#set(createDefaultMap());
    this.learnTarget = null;
  }

  /** Backup file contents for the current map. */
  exportJson(): string {
    return exportNoteMap(this.map);
  }

  /** Applies a backup file (or a plain saved map); returns false if it isn't valid. */
  importJson(json: string): boolean {
    const map = parseNoteMap(json);
    if (!map) return false;
    this.#set(map);
    this.learnTarget = null;
    return true;
  }

  #set(map: NoteMap) {
    this.map = map;
    try {
      if (isDefaultMap(map)) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
        // Ask the browser not to evict site data under storage pressure; it may decline silently.
        void navigator.storage?.persist?.().catch(() => {});
      }
    } catch {
      // Not persisted when storage is unavailable.
    }
  }
}

export const padMap = new PadMapStore();
