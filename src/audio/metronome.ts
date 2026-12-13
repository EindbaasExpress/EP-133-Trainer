import { playClick, type ClickSound } from './clicks';
import { ClickSequence, isGapBar, stepLevel, type GapSettings, type MeterSettings, type Step } from './sequence';
import { TimeBase } from './timeBase';

export interface MetronomeRunOptions extends MeterSettings {
  countInBars: number;
  sound: ClickSound;
  volume: number;
  /** When false, every beat sounds like a normal beat (no bar accent). */
  accent: boolean;
  /** Stop automatically after this many bars (count-in excluded). */
  bars?: number;
  /** When false, only beats click; subdivision steps are still reported. Default true. */
  subClicks?: boolean;
  gap?: GapSettings | null;
}

export interface ScheduledStep extends Step {
  /** performance.now() time (ms) at which the click is heard. */
  perfTime: number;
  /** True when the click was muted (gap mode). */
  muted: boolean;
}

export interface MetronomeHooks {
  onStep?(step: ScheduledStep): void;
  /** Called when a run with `bars` set has finished playing. */
  onEnd?(): void;
}

const LOOKAHEAD_S = 0.12;
const TIMER_MS = 25;
const START_DELAY_S = 0.1;

/**
 * Lookahead metronome: a timer wakes up every 25 ms and schedules all clicks
 * due within the next 120 ms on the audio clock, so timer jitter never reaches
 * the audio.
 */
export class Metronome {
  readonly ctx: AudioContext;
  #out: GainNode;
  #timeBase = new TimeBase();
  #options!: MetronomeRunOptions;
  #hooks: MetronomeHooks = {};
  #sequence: ClickSequence | null = null;
  #active = false;
  #startedAt = 0;
  #timer = 0;
  #endTimer = 0;
  #pending = new Set<AudioScheduledSourceNode>();

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.#out = ctx.createGain();
    this.#out.connect(ctx.destination);
  }

  get running(): boolean {
    return this.#active;
  }

  start(options: MetronomeRunOptions, hooks: MetronomeHooks = {}) {
    this.stop();
    this.#options = { ...options };
    this.#hooks = hooks;
    this.#timeBase = new TimeBase();
    this.#out.gain.setValueAtTime(options.volume, this.ctx.currentTime);
    this.#active = true;
    this.#startedAt = performance.now();
    this.#tick();
    this.#timer = window.setInterval(this.#tick, TIMER_MS);
  }

  /** Live changes; tempo and meter apply from the next unscheduled click. */
  update(patch: Partial<MetronomeRunOptions>) {
    if (!this.#active) return;
    Object.assign(this.#options, patch);
    if (patch.volume !== undefined) this.#out.gain.setTargetAtTime(patch.volume, this.ctx.currentTime, 0.01);
  }

  stop() {
    window.clearInterval(this.#timer);
    window.clearTimeout(this.#endTimer);
    this.#timer = 0;
    this.#active = false;
    this.#sequence = null;
    // Silence clicks already queued inside the lookahead window.
    for (const node of this.#pending) node.stop();
    this.#pending.clear();
  }

  /** Converts AudioContext time to the performance.now() time it will be heard. */
  perfTimeOf(audioTime: number): number {
    return this.#timeBase.audioToPerf(audioTime, this.#fallbackOffset());
  }

  #fallbackOffset(): number {
    const latency = (this.ctx.outputLatency || this.ctx.baseLatency || 0) * 1000;
    return performance.now() - this.ctx.currentTime * 1000 + latency;
  }

  #tick = () => {
    if (!this.#active) return;
    // A new context can take a moment to start its clock; place the first click
    // once it runs and has reported an output timestamp, so every click is mapped the same way.
    if (!this.#sequence) {
      if (this.ctx.state !== 'running' || this.ctx.currentTime === 0) return;
      this.#timeBase.update(this.ctx.getOutputTimestamp());
      if (!this.#timeBase.ready && performance.now() - this.#startedAt < 300) return;
      this.#sequence = new ClickSequence(this.ctx.currentTime + START_DELAY_S, this.#options.countInBars);
    }
    const sequence = this.#sequence;
    this.#timeBase.update(this.ctx.getOutputTimestamp());
    const until = this.ctx.currentTime + LOOKAHEAD_S;

    while (sequence.time < until) {
      const step = sequence.next(this.#options);
      if (this.#options.bars !== undefined && step.bar >= this.#options.bars) {
        this.#finishAt(step.time);
        return;
      }
      const level = stepLevel(step);
      const muted = isGapBar(step.bar, this.#options.gap);
      if (!muted && (level !== 'sub' || this.#options.subClicks !== false)) {
        const node = playClick(
          this.ctx,
          this.#out,
          step.time,
          this.#options.sound,
          this.#options.accent || level === 'sub' ? level : 'beat',
        );
        this.#pending.add(node);
        node.addEventListener('ended', () => this.#pending.delete(node));
      }
      this.#hooks.onStep?.({ ...step, muted, perfTime: this.perfTimeOf(step.time) });
    }
  };

  /** Ends the run once the step after the last click would have been heard. */
  #finishAt(audioTime: number) {
    window.clearInterval(this.#timer);
    this.#timer = 0;
    const wait = this.perfTimeOf(audioTime) - performance.now();
    this.#endTimer = window.setTimeout(() => {
      this.#active = false;
      this.#sequence = null;
      this.#hooks.onEnd?.();
    }, Math.max(0, wait));
  }
}
