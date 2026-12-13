export interface OutputTimestampSample {
  contextTime?: number;
  performanceTime?: number;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Maps AudioContext time (seconds) to performance.now() time (ms) at the moment
 * a sound is actually heard, based on AudioContext.getOutputTimestamp().
 * MIDIMessageEvent.timeStamp uses the same clock as performance.now(), so pad
 * hits can be compared directly with the result.
 */
export class TimeBase {
  #offsets: number[] = [];
  #offset = NaN;
  readonly #size: number;

  constructor(size = 32) {
    this.#size = size;
  }

  get ready(): boolean {
    return this.#offsets.length > 0;
  }

  /** Samples taken before audio output starts (zeros) are ignored. */
  update(sample: OutputTimestampSample) {
    const { contextTime, performanceTime } = sample;
    if (!contextTime || !performanceTime) return;
    this.#offsets.push(performanceTime - contextTime * 1000);
    if (this.#offsets.length > this.#size) this.#offsets.shift();
    // The median rejects occasional late callbacks.
    this.#offset = median(this.#offsets);
  }

  /** `fallbackOffsetMs` is used until the first valid sample arrives. */
  audioToPerf(audioTime: number, fallbackOffsetMs: number): number {
    return audioTime * 1000 + (this.ready ? this.#offset : fallbackOffsetMs);
  }

  perfToAudio(perfTime: number, fallbackOffsetMs: number): number {
    return (perfTime - (this.ready ? this.#offset : fallbackOffsetMs)) / 1000;
  }
}
