import { describe, expect, it } from 'vitest';
import { ClockFollower } from './clockFollower';

const TICK_120 = 500 / 24;

describe('ClockFollower', () => {
  it('ignores ticks before Start', () => {
    const f = new ClockFollower();
    expect(f.tick(0)).toBeNull();
    expect(f.started).toBe(false);
  });

  it('numbers ticks from Start and predicts once enough have arrived', () => {
    const f = new ClockFollower();
    f.start();
    for (let i = 0; i < 7; i++) expect(f.tick(1000 + i * TICK_120)).toBe(i);
    expect(f.predict(24)).toBeNull();
    f.tick(1000 + 7 * TICK_120);
    expect(f.predict(24)).toBeCloseTo(1500, 6);
    expect(f.bpm).toBeCloseTo(120, 6);
    expect(f.ticks).toBe(8);
  });

  it('averages out timestamp jitter', () => {
    const f = new ClockFollower();
    f.start();
    const jitter = [1.5, -1.2, 0.8, -1.8, 1.1, -0.4, 1.9, -1.6];
    for (let i = 0; i < 48; i++) f.tick(i * TICK_120 + jitter[i % jitter.length]);
    expect(Math.abs(f.predict(96)! - 2000)).toBeLessThan(1);
    expect(f.bpm!).toBeGreaterThan(119.5);
    expect(f.bpm!).toBeLessThan(120.5);
  });

  it('follows a tempo change within the window', () => {
    const f = new ClockFollower(24);
    f.start();
    let t = 0;
    for (let i = 0; i < 48; i++) f.tick((t += TICK_120));
    const tick100 = 600 / 24;
    for (let i = 0; i < 24; i++) f.tick((t += tick100));
    expect(f.bpm).toBeCloseTo(100, 6);
  });

  it('restarts numbering on a new Start', () => {
    const f = new ClockFollower();
    f.start();
    for (let i = 0; i < 10; i++) f.tick(i);
    f.start();
    expect(f.tick(100)).toBe(0);
    expect(f.predict(1)).toBeNull();
  });
});
