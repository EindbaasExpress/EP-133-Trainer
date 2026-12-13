import { CLOCK_PPQN } from './clockOut';

const MIN_SAMPLES = 8;

/**
 * Follows incoming MIDI clock (24 PPQN). Tick 0 is the first clock after a
 * Start message, i.e. the first downbeat. Future tick times are predicted
 * from a least-squares line through the most recent ticks, which smooths out
 * USB/OS timestamp jitter and follows tempo changes within a couple of beats.
 */
export class ClockFollower {
  #window: number;
  #started = false;
  #next = 0;
  #indices: number[] = [];
  #times: number[] = [];
  #fit: { intercept: number; slope: number } | null = null;

  constructor(window = 2 * CLOCK_PPQN) {
    this.#window = window;
  }

  get started(): boolean {
    return this.#started;
  }

  /** Number of ticks received since Start. */
  get ticks(): number {
    return this.#next;
  }

  /** Milliseconds per tick, once enough ticks have arrived. */
  get tickMs(): number | null {
    return this.#fit?.slope ?? null;
  }

  get bpm(): number | null {
    const ms = this.tickMs;
    return ms ? 60000 / (ms * CLOCK_PPQN) : null;
  }

  start() {
    this.#started = true;
    this.#next = 0;
    this.#indices = [];
    this.#times = [];
    this.#fit = null;
  }

  stop() {
    this.#started = false;
  }

  /** Registers a tick and returns its index since Start, or null when not started. */
  tick(time: number): number | null {
    if (!this.#started) return null;
    const index = this.#next++;
    this.#indices.push(index);
    this.#times.push(time);
    if (this.#indices.length > this.#window) {
      this.#indices.shift();
      this.#times.shift();
    }
    this.#fit = this.#indices.length >= MIN_SAMPLES ? fitLine(this.#indices, this.#times) : null;
    return index;
  }

  /** Predicted timestamp of tick `index`, or null until enough ticks have arrived. */
  predict(index: number): number | null {
    return this.#fit ? this.#fit.intercept + this.#fit.slope * index : null;
  }
}

function fitLine(xs: number[], ys: number[]): { intercept: number; slope: number } {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  const slope = num / den;
  return { intercept: my - slope * mx, slope };
}
