/** The minimal `MIDIOutput` surface this module needs; makes it easy to test with a fake. */
export interface MidiSendable {
  send(data: number[] | Uint8Array, timestamp?: number): void;
}

/**
 * Sends a chord as Note On/Off pairs on `output`. `atTime` and `durationMs`
 * are in the `performance.now()` clock, matching `MIDIOutput.send`'s timestamp.
 */
export function sendChordOut(
  output: MidiSendable,
  notes: readonly number[],
  atTime: number,
  durationMs: number,
  channel = 1,
  velocity = 100,
): void {
  const status = (channel - 1) & 0x0f;
  for (const note of notes) {
    const n = note & 0x7f;
    output.send([0x90 | status, n, velocity], atTime);
    output.send([0x80 | status, n, 0], atTime + durationMs);
  }
}
