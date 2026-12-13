import { noteName } from './music';

/** Channel numbers are 1–16, as shown on the EP-133. */
export type ChannelEvent =
  | { kind: 'noteon'; channel: number; note: number; velocity: number }
  | { kind: 'noteoff'; channel: number; note: number; velocity: number }
  | { kind: 'polypressure'; channel: number; note: number; pressure: number }
  | { kind: 'cc'; channel: number; controller: number; value: number }
  | { kind: 'program'; channel: number; program: number }
  | { kind: 'channelpressure'; channel: number; pressure: number }
  | { kind: 'pitchbend'; channel: number; value: number };

export type SystemEvent =
  | { kind: 'clock' }
  | { kind: 'start' }
  | { kind: 'continue' }
  | { kind: 'stop' }
  /** Position in MIDI beats (16th notes). */
  | { kind: 'songposition'; beats: number }
  | { kind: 'activesensing' }
  | { kind: 'reset' }
  | { kind: 'sysex' }
  | { kind: 'other' };

/** `time` is MIDIMessageEvent.timeStamp (same clock as performance.now()). */
export type MidiEvent = (ChannelEvent | SystemEvent) & { time: number; raw: number[] };

export type MidiEventKind = MidiEvent['kind'];

export const REALTIME_KINDS: ReadonlySet<MidiEventKind> = new Set([
  'clock',
  'activesensing',
]);

export function parseMidiMessage(data: ArrayLike<number>, time: number): MidiEvent | null {
  if (!data || data.length === 0) return null;
  const raw = Array.from(data);
  const status = raw[0];

  if (status >= 0xf0) {
    switch (status) {
      case 0xf8:
        return { kind: 'clock', time, raw };
      case 0xfa:
        return { kind: 'start', time, raw };
      case 0xfb:
        return { kind: 'continue', time, raw };
      case 0xfc:
        return { kind: 'stop', time, raw };
      case 0xfe:
        return { kind: 'activesensing', time, raw };
      case 0xff:
        return { kind: 'reset', time, raw };
      case 0xf0:
        return { kind: 'sysex', time, raw };
      case 0xf2:
        if (raw.length < 3) return null;
        return { kind: 'songposition', beats: raw[1] | (raw[2] << 7), time, raw };
      default:
        return { kind: 'other', time, raw };
    }
  }

  // Web MIDI always delivers full messages, so a data byte here is malformed.
  if (status < 0x80) return null;

  const type = status & 0xf0;
  const channel = (status & 0x0f) + 1;
  const needs = type === 0xc0 || type === 0xd0 ? 2 : 3;
  if (raw.length < needs) return null;
  const [, d1, d2] = raw;

  switch (type) {
    case 0x90:
      // Note-on with velocity 0 is a note-off by MIDI convention.
      return d2 === 0
        ? { kind: 'noteoff', channel, note: d1, velocity: 0, time, raw }
        : { kind: 'noteon', channel, note: d1, velocity: d2, time, raw };
    case 0x80:
      return { kind: 'noteoff', channel, note: d1, velocity: d2, time, raw };
    case 0xa0:
      return { kind: 'polypressure', channel, note: d1, pressure: d2, time, raw };
    case 0xb0:
      return { kind: 'cc', channel, controller: d1, value: d2, time, raw };
    case 0xc0:
      return { kind: 'program', channel, program: d1, time, raw };
    case 0xd0:
      return { kind: 'channelpressure', channel, pressure: d1, time, raw };
    case 0xe0:
      return { kind: 'pitchbend', channel, value: (d1 | (d2 << 7)) - 8192, time, raw };
    default:
      return null;
  }
}

export function describeEvent(e: MidiEvent): string {
  switch (e.kind) {
    case 'noteon':
    case 'noteoff':
      return `${noteName(e.note)} (${e.note})  vel ${e.velocity}`;
    case 'polypressure':
      return `${noteName(e.note)} (${e.note})  pressure ${e.pressure}`;
    case 'cc':
      return `CC ${e.controller} = ${e.value}`;
    case 'program':
      return `Program ${e.program}`;
    case 'channelpressure':
      return `Pressure ${e.pressure}`;
    case 'pitchbend':
      return `Bend ${e.value}`;
    case 'songposition':
      return `Position ${e.beats} (16ths)`;
    case 'sysex':
      return `${e.raw.length} bytes`;
    default:
      return '';
  }
}

export function toHex(raw: number[]): string {
  return raw.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
}
