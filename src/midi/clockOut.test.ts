import { describe, expect, it } from 'vitest';
import { clockTickTimes, MidiClockSender } from './clockOut';

describe('clockTickTimes', () => {
  it('spreads 24 PPQN over each step', () => {
    expect(clockTickTimes(0, 500, 1)).toHaveLength(24);
    const eighths = clockTickTimes(100, 240, 2);
    expect(eighths).toHaveLength(12);
    expect(eighths[1]).toBe(120);
    expect(clockTickTimes(0, 100, 3)).toHaveLength(8);
    expect(clockTickTimes(0, 100, 4)).toHaveLength(6);
  });

  it('rejects subdivisions that do not divide 24', () => {
    expect(() => clockTickTimes(0, 100, 5)).toThrow();
  });
});

describe('MidiClockSender', () => {
  it('sends ticks during count-in, Start on bar 1 and Stop after the last tick', () => {
    const sent: [number[], number | undefined][] = [];
    const sender = new MidiClockSender(() => ({ send: (d, t) => sent.push([d, t]) }));
    sender.step({ bar: -1, duration: 0.5, subdivision: 1 }, 1000);
    expect(sent.filter(([d]) => d[0] === 0xfa)).toHaveLength(0);
    sender.step({ bar: 0, duration: 0.5, subdivision: 1 }, 1500);
    const start = sent.findIndex(([d]) => d[0] === 0xfa);
    expect(sent[start][1]).toBe(1500);
    expect(sent[start + 1]).toEqual([[0xf8], 1500]);
    sender.step({ bar: 0, duration: 0.5, subdivision: 1 }, 2000);
    expect(sent.filter(([d]) => d[0] === 0xfa)).toHaveLength(1);
    expect(sent.filter(([d]) => d[0] === 0xf8)).toHaveLength(72);

    sender.stop(0);
    const [stop, at] = sent[sent.length - 1];
    expect(stop).toEqual([0xfc]);
    expect(at).toBeGreaterThan(2000 + (23 * 500) / 24);
  });

  it('does nothing without an output', () => {
    const sender = new MidiClockSender(() => null);
    expect(() => {
      sender.step({ bar: 0, duration: 0.5, subdivision: 1 }, 0);
      sender.stop();
    }).not.toThrow();
  });
});
