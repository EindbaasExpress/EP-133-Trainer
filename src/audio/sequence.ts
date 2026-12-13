export interface MeterSettings {
  bpm: number;
  beatsPerBar: number;
  /** Clicks per beat: 1 = quarters, 2 = eighths, 3 = triplets, 4 = sixteenths. */
  subdivision: number;
}

export interface Step {
  /** Count-in bars are negative; the first real bar is 0. */
  bar: number;
  beat: number;
  sub: number;
  beatsPerBar: number;
  /** Subdivision in effect for this step; the count-in always clicks whole beats. */
  subdivision: number;
  /** AudioContext time in seconds. */
  time: number;
  /** Seconds until the next step. */
  duration: number;
  countIn: boolean;
}

export type StepLevel = 'bar' | 'beat' | 'sub';

/** Gap mode: the click plays for `on` bars, then stays silent for `off` bars, repeating. */
export interface GapSettings {
  on: number;
  off: number;
}

/** Count-in bars always click. */
export function isGapBar(bar: number, gap: GapSettings | null | undefined): boolean {
  if (!gap || gap.off <= 0 || bar < 0) return false;
  return bar % (gap.on + gap.off) >= gap.on;
}

export function stepLevel(step: Pick<Step, 'beat' | 'sub'>): StepLevel {
  if (step.sub !== 0) return 'sub';
  return step.beat === 0 ? 'bar' : 'beat';
}

/**
 * Produces metronome steps one at a time. Settings are read on every step, so
 * tempo, meter and subdivision changes take effect immediately while running.
 */
export class ClickSequence {
  #bar: number;
  #beat = 0;
  #sub = 0;
  #time: number;

  constructor(startTime: number, countInBars = 0) {
    this.#bar = 0 - Math.max(0, Math.floor(countInBars));
    this.#time = startTime;
  }

  /** Time of the next step. */
  get time(): number {
    return this.#time;
  }

  next(meter: MeterSettings): Step {
    // A shorter bar or fewer subdivisions may have been set mid-bar or mid-beat.
    if (this.#beat >= meter.beatsPerBar) this.#nextBar();
    let subdivision = this.#bar < 0 ? 1 : meter.subdivision;
    if (this.#sub >= subdivision) {
      this.#sub = 0;
      this.#nextBeat(meter.beatsPerBar);
      subdivision = this.#bar < 0 ? 1 : meter.subdivision;
    }

    const duration = 60 / meter.bpm / subdivision;
    const step: Step = {
      bar: this.#bar,
      beat: this.#beat,
      sub: this.#sub,
      beatsPerBar: meter.beatsPerBar,
      subdivision,
      time: this.#time,
      duration,
      countIn: this.#bar < 0,
    };

    this.#time += duration;
    this.#sub++;
    if (this.#sub >= subdivision) {
      this.#sub = 0;
      this.#nextBeat(meter.beatsPerBar);
    }
    return step;
  }

  #nextBeat(beatsPerBar: number) {
    this.#beat++;
    if (this.#beat >= beatsPerBar) this.#nextBar();
  }

  #nextBar() {
    this.#beat = 0;
    this.#bar++;
  }
}
