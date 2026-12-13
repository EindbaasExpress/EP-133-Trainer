import { describe, expect, it } from 'vitest';
import { sendChordOut } from './chordOut';

class FakeOutput {
  sent: { data: number[]; timestamp?: number }[] = [];
  send(data: number[], timestamp?: number) {
    this.sent.push({ data: [...data], timestamp });
  }
}

describe('sendChordOut', () => {
  it('sends a note on and a note off per note, on the given channel', () => {
    const out = new FakeOutput();
    sendChordOut(out, [60, 64, 67], 1000, 500, 2, 90);
    expect(out.sent).toEqual([
      { data: [0x91, 60, 90], timestamp: 1000 },
      { data: [0x81, 60, 0], timestamp: 1500 },
      { data: [0x91, 64, 90], timestamp: 1000 },
      { data: [0x81, 64, 0], timestamp: 1500 },
      { data: [0x91, 67, 90], timestamp: 1000 },
      { data: [0x81, 67, 0], timestamp: 1500 },
    ]);
  });

  it('defaults to channel 1 and velocity 100', () => {
    const out = new FakeOutput();
    sendChordOut(out, [60], 0, 100);
    expect(out.sent).toEqual([
      { data: [0x90, 60, 100], timestamp: 0 },
      { data: [0x80, 60, 0], timestamp: 100 },
    ]);
  });

  it('clamps channel and note to valid ranges', () => {
    const out = new FakeOutput();
    sendChordOut(out, [200], 0, 10, 17);
    expect(out.sent[0].data).toEqual([0x90, 200 & 0x7f, 100]);
  });
});
