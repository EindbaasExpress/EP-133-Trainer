import { matchTaps, summarizeOffsets, type OffsetSummary } from '../engine/calibration';
import { metronome } from './metronome.svelte';
import { midi } from './midi.svelte';

const STORAGE_KEY = 'ep133.latencyOffsetMs';
export const CALIBRATION_BPM = 90;
export const CALIBRATION_BARS = 4;
export const CALIBRATION_CLICKS = CALIBRATION_BARS * 4;
export const OFFSET_MIN = -150;
export const OFFSET_MAX = 250;
/** Offsets smaller than this are within normal human timing and are better left uncorrected. */
export const DEVICE_DELAY_THRESHOLD_MS = 30;
const MIN_TAPS = 8;

function clampOffset(ms: number): number {
  return Math.round(Math.min(OFFSET_MAX, Math.max(OFFSET_MIN, ms)));
}

function loadOffset(): number {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(value) ? clampOffset(value) : 0;
  } catch {
    return 0;
  }
}

class CalibrationStore {
  /** Subtracted from MIDI hit times before scoring. Defaults to 0: browser-reported audio latency is already compensated. */
  offsetMs = $state(loadOffset());
  phase = $state<'idle' | 'running' | 'done'>('idle');
  tapCount = $state(0);
  offsets = $state.raw<number[]>([]);
  summary = $state<OffsetSummary | null>(null);
  error = $state<string | null>(null);

  #clicks: number[] = [];
  #taps: number[] = [];
  #unsubscribe: (() => void) | null = null;

  start() {
    // End any current run first: its cancel handler would otherwise detach the new tap listener.
    metronome.stop();
    this.#detach();
    this.#clicks = [];
    this.#taps = [];
    this.tapCount = 0;
    this.offsets = [];
    this.summary = null;
    this.error = null;
    this.phase = 'running';

    this.#unsubscribe = midi.subscribe((e) => {
      if (e.kind !== 'noteon') return;
      this.#taps.push(e.time);
      this.tapCount++;
    });

    metronome.run(
      'calibration',
      {
        bpm: CALIBRATION_BPM,
        beatsPerBar: 4,
        subdivision: 1,
        countInBars: 1,
        bars: CALIBRATION_BARS,
        accent: true,
        sound: metronome.settings.sound,
        volume: metronome.settings.volume,
      },
      {
        onStep: (step) => {
          if (!step.countIn) this.#clicks.push(step.perfTime);
        },
        onEnd: () => this.#finish(),
        onCancel: () => {
          this.#detach();
          this.phase = 'idle';
        },
      },
    );
  }

  cancel() {
    metronome.stop();
  }

  apply() {
    if (this.summary) this.setOffset(this.summary.median);
  }

  setOffset(ms: number) {
    this.offsetMs = clampOffset(ms);
    try {
      localStorage.setItem(STORAGE_KEY, String(this.offsetMs));
    } catch {
      // Not persisted when storage is unavailable.
    }
  }

  #finish() {
    this.#detach();
    const beatMs = 60000 / CALIBRATION_BPM;
    this.offsets = matchTaps(this.#taps, this.#clicks, beatMs / 2);
    const summary = summarizeOffsets(this.offsets);
    if (!summary || summary.count < MIN_TAPS) {
      this.error = `Only ${summary?.count ?? 0} taps lined up with the clicks; at least ${MIN_TAPS} are needed. Try again.`;
      this.phase = 'idle';
      return;
    }
    this.summary = summary;
    this.phase = 'done';
  }

  #detach() {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
  }
}

export const calibration = new CalibrationStore();
