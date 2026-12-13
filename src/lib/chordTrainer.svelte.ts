import { playChord, SYNTH_PRESETS, type SynthPreset } from '../audio/synth';
import { matchChord, type MatchResult } from '../engine/chordMatch';
import {
  DRILL_QUALITIES,
  drillChords,
  findProgression,
  KEY_ROOTS,
  progressionChords,
  voiceChord,
  type ChordTarget,
  type KeyMode,
} from '../engine/chordTheory';
import { ChordTimingJudge, type ChordSlot, type ChordTimingSummary } from '../engine/chordTimingJudge';
import { sendChordOut } from '../midi/chordOut';
import { chords, type ChordReading } from './chords.svelte';
import { customProgressions } from './customProgressions.svelte';
import { history } from './history.svelte';
import { keysLayout } from './keysLayout.svelte';
import { metronome } from './metronome.svelte';
import { midi } from './midi.svelte';

/** Built-in progressions plus any saved custom ones. */
function findAnyProgression(id: string) {
  return customProgressions.find(id) ?? findProgression(id);
}

const STORAGE_KEY = 'ep133.chordTrainer';
export const DRILL_LENGTHS = [10, 20, 50] as const;
export const ROUND_OPTIONS = [1, 2, 4] as const;
export const CHORD_BARS_OPTIONS = [1, 2] as const;
export type SoundSource = 'synth' | 'midi' | 'both';
export const SOUND_SOURCES: readonly { id: SoundSource; label: string }[] = [
  { id: 'synth', label: 'Browser synth' },
  { id: 'midi', label: 'MIDI out to EP-133' },
  { id: 'both', label: 'Both' },
];
/** Pause after a correct chord before the next prompt (spelling, progression, ear training). */
const ADVANCE_MS = 600;
/** How long a reference chord rings for ear training and the MIDI-out channel it plays on. */
const REFERENCE_MS = 1200;
const REFERENCE_CHANNEL = 1;

export type TrainerMode = 'spelling' | 'progression' | 'timed-progression' | 'ear-training';

interface Prefs {
  mode: TrainerMode;
  qualities: string[];
  drillLength: number;
  keyRoot: string;
  keyMode: KeyMode;
  progressionId: string;
  sevenths: boolean;
  rounds: number;
  rootPosition: boolean;
  chordBars: number;
  soundSource: SoundSource;
  synthPreset: SynthPreset;
}

const DEFAULT_PREFS: Prefs = {
  mode: 'spelling',
  qualities: ['major', 'minor'],
  drillLength: 10,
  keyRoot: 'C',
  keyMode: 'major',
  progressionId: 'pop',
  sevenths: false,
  rounds: 2,
  rootPosition: false,
  chordBars: 1,
  soundSource: 'synth',
  synthPreset: 'keys',
};

const MODES: readonly TrainerMode[] = ['spelling', 'progression', 'timed-progression', 'ear-training'];

function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Prefs> | null;
    if (!raw) return { ...DEFAULT_PREFS };
    const keyMode: KeyMode = raw.keyMode === 'minor' ? 'minor' : 'major';
    const progression = findAnyProgression(String(raw.progressionId));
    const qualities = Array.isArray(raw.qualities)
      ? raw.qualities.filter((q) => DRILL_QUALITIES.some((d) => d.id === q))
      : [];
    return {
      mode: MODES.includes(raw.mode as TrainerMode) ? (raw.mode as TrainerMode) : 'spelling',
      qualities: qualities.length ? qualities : DEFAULT_PREFS.qualities,
      drillLength: DRILL_LENGTHS.includes(raw.drillLength as 10) ? (raw.drillLength as number) : DEFAULT_PREFS.drillLength,
      keyRoot: KEY_ROOTS[keyMode].includes(String(raw.keyRoot)) ? String(raw.keyRoot) : 'C',
      keyMode,
      progressionId: progression.mode === keyMode ? progression.id : DEFAULT_PREFS.progressionId,
      sevenths: raw.sevenths === true,
      rounds: ROUND_OPTIONS.includes(raw.rounds as 1) ? (raw.rounds as number) : DEFAULT_PREFS.rounds,
      rootPosition: raw.rootPosition === true,
      chordBars: CHORD_BARS_OPTIONS.includes(raw.chordBars as 1) ? (raw.chordBars as number) : DEFAULT_PREFS.chordBars,
      soundSource: SOUND_SOURCES.some((s) => s.id === raw.soundSource) ? (raw.soundSource as SoundSource) : DEFAULT_PREFS.soundSource,
      synthPreset: SYNTH_PRESETS.some((p) => p.id === raw.synthPreset) ? (raw.synthPreset as SynthPreset) : DEFAULT_PREFS.synthPreset,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export interface Attempt {
  target: ChordTarget;
  /** Wrong or incomplete attempts before getting it right. */
  misses: number;
  /** ms from prompt to the correct chord, null when skipped. */
  timeMs: number | null;
}

export interface Feedback {
  result: MatchResult | { status: 'incomplete'; missing: string[]; extra: number[]; wrongBass: false };
  at: number;
}

export interface TrainerSummary {
  total: number;
  firstTry: number;
  misses: number;
  skipped: number;
  /** Average ms to the correct chord. */
  averageMs: number | null;
  slowest: Attempt[];
}

class ChordTrainerStore {
  #prefs = loadPrefs();
  mode = $state<TrainerMode>(this.#prefs.mode);
  qualities = $state<string[]>(this.#prefs.qualities);
  drillLength = $state(this.#prefs.drillLength);
  keyRoot = $state(this.#prefs.keyRoot);
  keyMode = $state<KeyMode>(this.#prefs.keyMode);
  progressionId = $state(this.#prefs.progressionId);
  sevenths = $state(this.#prefs.sevenths);
  rounds = $state(this.#prefs.rounds);
  /** Require the root as the lowest note. */
  rootPosition = $state(this.#prefs.rootPosition);
  /** Progression (timed): bars each chord gets before the next one is due. */
  chordBars = $state(this.#prefs.chordBars);
  /** Ear training: where the reference chord is played. */
  soundSource = $state<SoundSource>(this.#prefs.soundSource);
  synthPreset = $state<SynthPreset>(this.#prefs.synthPreset);

  phase = $state<'idle' | 'running' | 'done'>('idle');
  queue = $state.raw<ChordTarget[]>([]);
  index = $state(0);
  attempts = $state.raw<Attempt[]>([]);
  feedback = $state.raw<Feedback | null>(null);
  summary = $state.raw<TrainerSummary | null>(null);
  /** Length of one progression pass, for grouping the queue into rounds. */
  roundLength = $state(0);
  /** Progression (timed): one entry per queue slot, filled in as each is scheduled and resolved. */
  timedSlots = $state.raw<ChordSlot[]>([]);
  timedSummary = $state.raw<ChordTimingSummary | null>(null);

  target = $derived(this.phase === 'running' ? (this.queue[this.index] ?? null) : null);
  /** Chords of the selected progression in the selected key (for preview). */
  progressionPreview = $derived(progressionChords(findAnyProgression(this.progressionId), this.keyRoot, this.sevenths));

  #promptAt = 0;
  #misses = 0;
  #advancing = false;
  #held = new Set<string>();
  #unsubscribers: (() => void)[] = [];
  #advanceTimer = 0;
  #chordJudge: ChordTimingJudge | null = null;
  #audioCtx: AudioContext | null = null;

  setPrefs(patch: Partial<Prefs>) {
    if (this.phase === 'running') return;
    if (patch.mode !== undefined) this.mode = patch.mode;
    if (patch.qualities !== undefined) this.qualities = patch.qualities.length ? patch.qualities : this.qualities;
    if (patch.drillLength !== undefined) this.drillLength = patch.drillLength;
    if (patch.keyMode !== undefined && patch.keyMode !== this.keyMode) {
      this.keyMode = patch.keyMode;
      if (!KEY_ROOTS[this.keyMode].includes(this.keyRoot)) this.keyRoot = 'C';
      if (findAnyProgression(this.progressionId).mode !== this.keyMode) {
        this.progressionId = this.keyMode === 'major' ? 'pop' : 'minor-pop';
      }
    }
    if (patch.keyRoot !== undefined) this.keyRoot = patch.keyRoot;
    if (patch.progressionId !== undefined) this.progressionId = findAnyProgression(patch.progressionId).id;
    if (patch.sevenths !== undefined) this.sevenths = patch.sevenths;
    if (patch.rounds !== undefined) this.rounds = patch.rounds;
    if (patch.rootPosition !== undefined) this.rootPosition = patch.rootPosition;
    if (patch.chordBars !== undefined) this.chordBars = patch.chordBars;
    if (patch.soundSource !== undefined) this.soundSource = patch.soundSource;
    if (patch.synthPreset !== undefined) this.synthPreset = patch.synthPreset;
    this.#save();
  }

  toggle() {
    if (this.phase === 'running') this.stop();
    else this.start();
  }

  start() {
    this.stop();
    keysLayout.cancelLearning();
    if (this.mode === 'timed-progression') {
      this.#startTimed();
      return;
    }
    if (this.mode === 'spelling' || this.mode === 'ear-training') {
      this.queue = drillChords(this.qualities, this.drillLength);
      this.roundLength = 0;
    } else {
      const pass = progressionChords(findAnyProgression(this.progressionId), this.keyRoot, this.sevenths);
      this.queue = Array.from({ length: this.rounds }, () => pass).flat();
      this.roundLength = pass.length;
    }
    this.attempts = [];
    this.summary = null;
    this.feedback = null;
    this.#held.clear();
    this.phase = 'running';
    this.#prompt(0);

    this.#unsubscribers.push(
      chords.subscribe((reading) => this.#evaluate(reading)),
      midi.subscribe((e) => {
        if (e.kind === 'noteon') this.#held.add(`${e.channel}:${e.note}`);
        if (e.kind !== 'noteoff') return;
        this.#held.delete(`${e.channel}:${e.note}`);
        // Letting go of an unfinished chord counts as a miss.
        const fb = this.feedback;
        if (this.#held.size === 0 && !this.#advancing && fb?.result.status === 'partial') {
          this.#misses++;
          this.feedback = {
            result: { status: 'incomplete', missing: fb.result.missing, extra: [], wrongBass: false },
            at: performance.now(),
          };
        }
      }),
    );
  }

  /** Ends the run early; finished attempts still show in the summary. */
  stop() {
    if (this.phase !== 'running') return;
    if (this.mode === 'timed-progression') {
      metronome.stop();
      return;
    }
    this.#finish();
  }

  /** Moves on without answering (counts as skipped). Not available in Progression (timed), which is paced by the beat. */
  skip() {
    const target = this.target;
    if (!target || this.#advancing || this.mode === 'timed-progression') return;
    this.attempts = [...this.attempts, { target, misses: this.#misses, timeMs: null }];
    this.#next();
  }

  /** Replays the current ear-training prompt. */
  replay() {
    if (this.mode !== 'ear-training' || !this.target) return;
    this.#playTarget(this.target);
  }

  reset() {
    if (this.phase === 'running') return;
    this.phase = 'idle';
    this.summary = null;
    this.timedSummary = null;
    this.timedSlots = [];
    this.attempts = [];
    this.feedback = null;
  }

  #prompt(index: number) {
    this.index = index;
    this.#misses = 0;
    this.#advancing = false;
    this.#promptAt = performance.now();
    if (this.mode === 'ear-training') this.#playTarget(this.queue[index]);
  }

  #evaluate(reading: ChordReading) {
    const target = this.target;
    if (!target || this.#advancing) return;
    const result = matchChord(target, reading.notes, this.rootPosition);
    this.feedback = { result, at: performance.now() };
    if (result.status === 'wrong') this.#misses++;
    if (result.status !== 'correct') return;
    this.attempts = [
      ...this.attempts,
      { target, misses: this.#misses, timeMs: Math.max(0, reading.time - this.#promptAt) },
    ];
    this.#advancing = true;
    this.#advanceTimer = window.setTimeout(() => this.#next(), ADVANCE_MS);
  }

  #next() {
    window.clearTimeout(this.#advanceTimer);
    if (this.index + 1 >= this.queue.length) {
      this.#finish();
      return;
    }
    this.feedback = null;
    this.#prompt(this.index + 1);
  }

  #finish() {
    for (const unsubscribe of this.#unsubscribers) unsubscribe();
    this.#unsubscribers = [];
    window.clearTimeout(this.#advanceTimer);
    this.#advancing = false;
    if (this.attempts.length === 0) {
      // Stopped before answering anything: nothing to summarise.
      this.summary = null;
      this.feedback = null;
      this.phase = 'idle';
      return;
    }
    const answered = this.attempts.filter((a) => a.timeMs !== null);
    this.summary = {
      total: this.attempts.length,
      firstTry: answered.filter((a) => a.misses === 0).length,
      misses: this.attempts.reduce((sum, a) => sum + a.misses, 0),
      skipped: this.attempts.length - answered.length,
      averageMs: answered.length ? answered.reduce((sum, a) => sum + a.timeMs!, 0) / answered.length : null,
      slowest: [...answered].sort((a, b) => b.timeMs! - a.timeMs!).slice(0, 3),
    };
    const { key, label } = this.#historyId();
    history.add({ tab: 'chord', key, label, score: Math.round((this.summary.firstTry / this.summary.total) * 100) });
    this.phase = 'done';
  }

  /** Grouping key and display label for the History tab. */
  #historyId(): { key: string; label: string } {
    if (this.mode === 'spelling') return { key: 'spelling', label: 'Chord spelling' };
    if (this.mode === 'ear-training') return { key: 'ear-training', label: 'Ear training' };
    const progression = findAnyProgression(this.progressionId);
    return { key: `progression:${progression.id}`, label: progression.name };
  }

  // ---------- Progression (timed) ----------
  // Chord changes are paced by the metronome, not by the player: each bar (or
  // every `chordBars` bars) schedules the next chord, and it's scored both for
  // correctness and for how close to that downbeat it was played. A chord
  // that's held unchanged across a slot boundary (instead of restruck) won't
  // register for the new slot, since there's no new note to judge against.

  #startTimed() {
    const pass = progressionChords(findAnyProgression(this.progressionId), this.keyRoot, this.sevenths);
    const queue = Array.from({ length: this.rounds }, () => pass).flat();
    this.queue = queue;
    this.roundLength = pass.length;
    this.index = -1;
    this.attempts = [];
    this.summary = null;
    this.timedSummary = null;
    this.timedSlots = [];
    this.feedback = null;
    this.#chordJudge = new ChordTimingJudge();
    this.phase = 'running';

    const s = metronome.settings;
    const beatsPerBar = s.beatsPerBar;
    const totalBars = this.chordBars * queue.length;
    let nextChord = 0;

    this.#unsubscribers.push(chords.subscribe((reading) => this.#evaluateTimed(reading)));

    metronome.run(
      'trainer',
      {
        bpm: s.bpm,
        beatsPerBar,
        subdivision: 1,
        countInBars: Math.max(1, s.countInBars),
        bars: totalBars,
        sound: s.sound,
        volume: s.volume,
        accent: s.accent,
      },
      {
        onStep: (step) => {
          if (step.countIn || step.beat !== 0 || step.sub !== 0 || step.bar % this.chordBars !== 0) return;
          if (nextChord >= queue.length) return;
          this.#chordJudge!.addSlot(queue[nextChord], step.perfTime);
          this.index = nextChord;
          nextChord++;
          this.#refreshSlots();
        },
        onEnd: () => this.#finishTimed(),
        onCancel: () => this.#teardownTimed('idle'),
      },
    );
  }

  #evaluateTimed(reading: ChordReading) {
    const target = this.target;
    if (!target) return;
    const result = matchChord(target, reading.notes, this.rootPosition);
    this.feedback = { result, at: performance.now() };
    if (result.status !== 'correct') return;
    this.#chordJudge?.evaluate(reading.notes, reading.time, this.rootPosition);
    this.#refreshSlots();
  }

  #finishTimed() {
    this.#chordJudge?.finish();
    this.#refreshSlots();
    const summary = this.#chordJudge?.summary() ?? null;
    this.timedSummary = summary;
    if (summary && summary.total > 0) {
      const progression = findAnyProgression(this.progressionId);
      history.add({ tab: 'chord', key: `timed:${progression.id}`, label: `${progression.name} (timed)`, score: summary.score });
    }
    this.#teardownTimed('done');
  }

  #teardownTimed(phase: 'idle' | 'done') {
    for (const unsubscribe of this.#unsubscribers) unsubscribe();
    this.#unsubscribers = [];
    this.phase = phase;
  }

  #refreshSlots() {
    this.timedSlots = this.#chordJudge
      ? this.#chordJudge.slots.map((slot) => ({ ...slot, result: slot.result && { ...slot.result } }))
      : [];
  }

  // ---------- Ear training playback ----------

  #playTarget(target: ChordTarget | undefined) {
    if (!target) return;
    const notes = voiceChord(target.chromas);
    if (this.soundSource !== 'midi') {
      const ctx = this.#ensureAudio();
      void ctx.resume();
      playChord(ctx, ctx.destination, notes, ctx.currentTime + 0.02, this.synthPreset);
    }
    if (this.soundSource !== 'synth') {
      const out = midi.output;
      if (out) sendChordOut(out, notes, performance.now(), REFERENCE_MS, REFERENCE_CHANNEL);
    }
  }

  #ensureAudio(): AudioContext {
    this.#audioCtx ??= new AudioContext({ latencyHint: 'interactive' });
    return this.#audioCtx;
  }

  #save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          mode: this.mode,
          qualities: this.qualities,
          drillLength: this.drillLength,
          keyRoot: this.keyRoot,
          keyMode: this.keyMode,
          progressionId: this.progressionId,
          sevenths: this.sevenths,
          rounds: this.rounds,
          rootPosition: this.rootPosition,
          chordBars: this.chordBars,
          soundSource: this.soundSource,
          synthPreset: this.synthPreset,
        } satisfies Prefs),
      );
    } catch {
      // Not persisted when storage is unavailable.
    }
  }
}

export const chordTrainer = new ChordTrainerStore();
