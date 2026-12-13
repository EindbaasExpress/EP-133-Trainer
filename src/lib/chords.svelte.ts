import { ChordDetector, type ChordCapture } from '../engine/chordDetector';
import { describeNotes, type NoteReading } from '../engine/chordNames';
import { midi } from './midi.svelte';

const STORAGE_KEY = 'ep133.chords';
export const WINDOW_MIN = 20;
export const WINDOW_MAX = 200;
const HISTORY_LIMIT = 16;

export interface ChordReading extends NoteReading {
  id: number;
  /** Timestamp of the chord's first note (performance.now() clock). */
  time: number;
}

type Listener = (reading: ChordReading) => void;

function loadPrefs(): { windowMs: number; sharps: boolean } {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { windowMs?: unknown; sharps?: unknown } | null;
    const windowMs = Number(raw?.windowMs);
    return {
      windowMs: Number.isFinite(windowMs) ? Math.min(WINDOW_MAX, Math.max(WINDOW_MIN, Math.round(windowMs))) : 60,
      sharps: typeof raw?.sharps === 'boolean' ? raw.sharps : true,
    };
  } catch {
    return { windowMs: 60, sharps: true };
  }
}

class ChordStore {
  #prefs = loadPrefs();
  /** Notes starting within this many ms of each other form one chord. */
  windowMs = $state(this.#prefs.windowMs);
  sharps = $state(this.#prefs.sharps);
  heldNotes = $state.raw<number[]>([]);
  /** Last committed chord; stays after release until the next chord. */
  current = $state.raw<ChordReading | null>(null);
  /** Committed chords of two or more notes, newest first. */
  history = $state.raw<ChordReading[]>([]);
  /** Immediate reading of what is held right now. */
  live = $derived(describeNotes(this.heldNotes, { sharps: this.sharps }));

  #detector = new ChordDetector(this.#prefs.windowMs);
  #listeners = new Set<Listener>();
  #timer = 0;
  #nextId = 1;
  #unsubscribe: (() => void) | null = null;

  /** Starts listening to MIDI; safe to call more than once. */
  start() {
    this.#unsubscribe ??= midi.subscribe((e) => {
      if (e.kind === 'noteon') {
        const overdue = this.#detector.noteOn(e.note, e.time, e.channel);
        if (overdue) this.#commit(overdue);
        this.heldNotes = this.#detector.heldNotes;
        this.#schedule();
      } else if (e.kind === 'noteoff') {
        this.#detector.noteOff(e.note, e.channel);
        this.heldNotes = this.#detector.heldNotes;
      }
    });
  }

  /** Called with every committed chord (including single notes). */
  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  setWindow(ms: number) {
    this.windowMs = Math.min(WINDOW_MAX, Math.max(WINDOW_MIN, Math.round(ms)));
    this.#detector.windowMs = this.windowMs;
    this.#save();
  }

  setSharps(sharps: boolean) {
    this.sharps = sharps;
    const respell = (r: ChordReading): ChordReading => ({ ...describeNotes(r.notes, { sharps }), id: r.id, time: r.time });
    this.history = this.history.map(respell);
    this.current = this.current && respell(this.current);
    this.#save();
  }

  clearHistory() {
    this.history = [];
  }

  /** Clears stuck notes in the detector and the MIDI store. */
  releaseAll() {
    this.#detector.reset();
    window.clearTimeout(this.#timer);
    this.heldNotes = [];
    midi.releaseAll();
  }

  #schedule() {
    window.clearTimeout(this.#timer);
    const deadline = this.#detector.deadline;
    if (deadline === null) return;
    this.#timer = window.setTimeout(
      () => {
        const capture = this.#detector.poll(performance.now());
        if (capture) this.#commit(capture);
        else this.#schedule();
      },
      Math.max(0, deadline - performance.now()),
    );
  }

  #commit(capture: ChordCapture) {
    if (capture.notes.length === 0) return;
    const reading: ChordReading = {
      ...describeNotes(capture.notes, { sharps: this.sharps }),
      id: this.#nextId++,
      time: capture.time,
    };
    this.current = reading;
    if (reading.pitchClasses.length >= 2) this.history = [reading, ...this.history].slice(0, HISTORY_LIMIT);
    for (const listener of this.#listeners) {
      try {
        listener(reading);
      } catch (err) {
        console.error('Chord listener failed', err);
      }
    }
  }

  #save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ windowMs: this.windowMs, sharps: this.sharps }));
    } catch {
      // Not persisted when storage is unavailable.
    }
  }
}

export const chords = new ChordStore();
