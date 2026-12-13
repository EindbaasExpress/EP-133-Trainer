import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, sanitizeSettings } from './settings';

describe('sanitizeSettings', () => {
  it('returns defaults for junk', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('x')).toEqual(DEFAULT_SETTINGS);
  });

  it('clamps and validates fields', () => {
    expect(
      sanitizeSettings({
        bpm: 999,
        beatsPerBar: 0,
        subdivision: 5,
        countInBars: 3.4,
        sound: 'cowbell',
        volume: 1.5,
        accent: 'yes',
        sendClock: true,
      }),
    ).toEqual({ ...DEFAULT_SETTINGS, bpm: 300, beatsPerBar: 1, countInBars: 2, volume: 1, sendClock: true });
  });

  it('keeps valid values', () => {
    const s = { bpm: 72, beatsPerBar: 3, subdivision: 3, countInBars: 0, sound: 'hat', volume: 0.3, accent: false, sendClock: false };
    expect(sanitizeSettings(s)).toEqual(s);
  });
});
