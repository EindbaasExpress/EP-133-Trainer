import type { Step } from '../audio/sequence';

export const CLOCK_PPQN = 24;

const CLOCK = 0xf8;
const START = 0xfa;
const STOP = 0xfc;

/** Timestamps (ms) of the 24-PPQN clock ticks that fall within one metronome step. */
export function clockTickTimes(startMs: number, durationMs: number, subdivision: number): number[] {
  const count = CLOCK_PPQN / subdivision;
  if (!Number.isInteger(count)) throw new Error(`Subdivision ${subdivision} doesn't divide ${CLOCK_PPQN} PPQN`);
  return Array.from({ length: count }, (_, i) => startMs + (i * durationMs) / count);
}

interface ClockOutput {
  send(data: number[], timestamp?: number): void;
}

/**
 * Sends MIDI clock that follows the metronome. Start is sent on the first beat
 * after the count-in, so a receiving EP-133 starts on bar 1 at the same tempo.
 */
export class MidiClockSender {
  #getOutput: () => ClockOutput | null;
  #started = false;
  #lastSent = -Infinity;

  constructor(getOutput: () => ClockOutput | null) {
    this.#getOutput = getOutput;
  }

  /** `perfTime` is when the step is heard, in performance.now() ms. */
  step(step: Pick<Step, 'bar' | 'duration' | 'subdivision'>, perfTime: number) {
    const out = this.#getOutput();
    if (!out) return;
    if (!this.#started && step.bar >= 0) {
      out.send([START], perfTime);
      this.#started = true;
    }
    for (const t of clockTickTimes(perfTime, step.duration * 1000, step.subdivision)) {
      out.send([CLOCK], t);
      this.#lastSent = t;
    }
  }

  stop(now = performance.now()) {
    const out = this.#getOutput();
    // Ticks already queued for the near future can't be recalled, so stop after them.
    if (out && this.#lastSent > -Infinity) out.send([STOP], Math.max(now, this.#lastSent + 1));
    this.#started = false;
    this.#lastSent = -Infinity;
  }
}
