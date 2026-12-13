import { describe, expect, it } from 'vitest';
import { describeEvent, parseMidiMessage, toHex } from './parser';

describe('parseMidiMessage', () => {
  it('parses note-on with 1-based channel and keeps the timestamp', () => {
    expect(parseMidiMessage([0x91, 36, 100], 12.5)).toEqual({
      kind: 'noteon',
      channel: 2,
      note: 36,
      velocity: 100,
      time: 12.5,
      raw: [0x91, 36, 100],
    });
  });

  it('treats note-on with velocity 0 as note-off', () => {
    expect(parseMidiMessage([0x90, 40, 0], 0)).toMatchObject({ kind: 'noteoff', channel: 1, note: 40 });
  });

  it('parses note-off on channel 16', () => {
    expect(parseMidiMessage([0x8f, 83, 64], 0)).toMatchObject({ kind: 'noteoff', channel: 16, velocity: 64 });
  });

  it('parses CC, program change and pitch bend', () => {
    expect(parseMidiMessage([0xb0, 7, 90], 0)).toMatchObject({ kind: 'cc', controller: 7, value: 90 });
    expect(parseMidiMessage([0xc3, 5], 0)).toMatchObject({ kind: 'program', channel: 4, program: 5 });
    expect(parseMidiMessage([0xe0, 0x00, 0x40], 0)).toMatchObject({ kind: 'pitchbend', value: 0 });
    expect(parseMidiMessage([0xe0, 0x7f, 0x7f], 0)).toMatchObject({ kind: 'pitchbend', value: 8191 });
  });

  it('parses realtime and song position messages', () => {
    expect(parseMidiMessage([0xf8], 0)?.kind).toBe('clock');
    expect(parseMidiMessage([0xfa], 0)?.kind).toBe('start');
    expect(parseMidiMessage([0xfb], 0)?.kind).toBe('continue');
    expect(parseMidiMessage([0xfc], 0)?.kind).toBe('stop');
    expect(parseMidiMessage([0xf2, 0x10, 0x01], 0)).toMatchObject({ kind: 'songposition', beats: 144 });
  });

  it('rejects empty, truncated and data-only messages', () => {
    expect(parseMidiMessage([], 0)).toBeNull();
    expect(parseMidiMessage([0x90, 36], 0)).toBeNull();
    expect(parseMidiMessage([0x24, 0x40], 0)).toBeNull();
    expect(parseMidiMessage([0xf2, 0x10], 0)).toBeNull();
  });

  it('accepts Uint8Array input', () => {
    expect(parseMidiMessage(new Uint8Array([0x90, 60, 1]), 0)).toMatchObject({ kind: 'noteon', note: 60 });
  });
});

describe('describeEvent / toHex', () => {
  it('formats notes with EP-133 octave naming', () => {
    const e = parseMidiMessage([0x90, 36, 100], 0)!;
    expect(describeEvent(e)).toContain('C2 (36)');
    expect(toHex(e.raw)).toBe('90 24 64');
  });
});
