import { Metronome, type MetronomeRunOptions, type ScheduledStep } from '../audio/metronome';
import { sanitizeSettings, type MetronomeSettings } from '../audio/settings';
import { MidiClockSender } from '../midi/clockOut';
import { midi } from './midi.svelte';

const STORAGE_KEY = 'ep133.metronome';

export type RunOwner = 'user' | 'calibration' | 'trainer';

export interface RunHooks {
  onStep?(step: ScheduledStep): void;
  onEnd?(): void;
  /** Called when the run is stopped before it ends by itself. */
  onCancel?(): void;
}

export interface BeatPosition {
  bar: number;
  beat: number;
  sub: number;
  beatsPerBar: number;
  subdivision: number;
  countIn: boolean;
  /** True during a silent (gap) bar. */
  muted: boolean;
}

function load(): MetronomeSettings {
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return sanitizeSettings(null);
  }
}

function toRunOptions(s: MetronomeSettings): MetronomeRunOptions {
  return {
    bpm: s.bpm,
    beatsPerBar: s.beatsPerBar,
    subdivision: s.subdivision,
    countInBars: s.countInBars,
    sound: s.sound,
    volume: s.volume,
    accent: s.accent,
  };
}

class MetronomeStore {
  settings = $state<MetronomeSettings>(load());
  running = $state(false);
  owner = $state<RunOwner | null>(null);
  /** The click currently being heard. */
  position = $state<BeatPosition | null>(null);
  /** Audio latency reported by the browser, in ms. */
  latency = $state<{ base: number; output: number } | null>(null);

  #engine: Metronome | null = null;
  #clock = new MidiClockSender(() => midi.output);
  #hooks: RunHooks = {};
  #queue: ScheduledStep[] = [];
  #frame = 0;

  start() {
    this.run('user', toRunOptions(this.settings));
  }

  toggle() {
    if (this.running) this.stop();
    else this.start();
  }

  /** Starts a run, replacing any current one. Must be called from a user gesture the first time. */
  run(owner: RunOwner, options: MetronomeRunOptions, hooks: RunHooks = {}) {
    this.stop();
    const engine = this.#ensureEngine();
    void engine.ctx.resume();

    this.owner = owner;
    this.running = true;
    this.#hooks = hooks;
    engine.start(options, {
      onStep: (step) => {
        this.#queue.push(step);
        if (this.owner === 'user' && this.settings.sendClock) this.#clock.step(step, step.perfTime);
        this.#hooks.onStep?.(step);
      },
      onEnd: () => {
        const { onEnd } = this.#hooks;
        this.#reset();
        onEnd?.();
      },
    });
    this.latency = {
      base: (engine.ctx.baseLatency || 0) * 1000,
      output: (engine.ctx.outputLatency || 0) * 1000,
    };
    this.#frame = requestAnimationFrame(this.#onFrame);
  }

  stop() {
    if (!this.running) return;
    const { onCancel } = this.#hooks;
    this.#engine?.stop();
    this.#reset();
    onCancel?.();
  }

  update(patch: Partial<MetronomeSettings>) {
    const previous = this.settings;
    this.settings = sanitizeSettings({ ...previous, ...patch });
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Not persisted when storage is unavailable.
    }
    if (this.owner !== 'user') return;
    this.#engine?.update(toRunOptions(this.settings));
    if (previous.sendClock && !this.settings.sendClock) this.#clock.stop();
  }

  #ensureEngine(): Metronome {
    this.#engine ??= new Metronome(new AudioContext({ latencyHint: 'interactive' }));
    return this.#engine;
  }

  #reset() {
    this.#clock.stop();
    cancelAnimationFrame(this.#frame);
    this.#queue = [];
    this.#hooks = {};
    this.running = false;
    this.owner = null;
    this.position = null;
  }

  // Steps are scheduled ahead of time; show each one when it is actually heard.
  #onFrame = (now: number) => {
    let latest: ScheduledStep | undefined;
    while (this.#queue.length && this.#queue[0].perfTime <= now) latest = this.#queue.shift();
    if (latest) {
      const { bar, beat, sub, beatsPerBar, subdivision, countIn, muted } = latest;
      this.position = { bar, beat, sub, beatsPerBar, subdivision, countIn, muted };
    }
    if (this.running) this.#frame = requestAnimationFrame(this.#onFrame);
  };
}

export const metronome = new MetronomeStore();
