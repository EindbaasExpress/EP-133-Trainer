/**
 * A small polyphonic Web Audio synth for reference chords (ear training,
 * progressions). Every preset is built from oscillators, gain envelopes and
 * filters, so no sample files are needed.
 */
export type SynthPreset = 'keys' | 'organ' | 'epiano' | 'pad' | 'pluck';

export const SYNTH_PRESETS: readonly { id: SynthPreset; label: string }[] = [
  { id: 'keys', label: 'Clean Keys' },
  { id: 'organ', label: 'Organ' },
  { id: 'epiano', label: 'E-Piano' },
  { id: 'pad', label: 'Warm Pad' },
  { id: 'pluck', label: 'Pluck' },
];

/** How long a sustaining preset (keys, organ, pad) holds before it releases. */
const HOLD_S = 1.1;
const PEAK = 0.22;

function freq(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/** Schedules one chord (all `notes` struck together) at `time` (AudioContext seconds). */
export function playChord(
  ctx: BaseAudioContext,
  destination: AudioNode,
  notes: readonly number[],
  time: number,
  preset: SynthPreset,
): void {
  for (const note of notes) playNote(ctx, destination, freq(note), time, preset);
}

function playNote(ctx: BaseAudioContext, destination: AudioNode, f: number, time: number, preset: SynthPreset): void {
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, time);
  amp.connect(destination);
  const cleanup = (...nodes: AudioNode[]) => {
    window.setTimeout(
      () => {
        amp.disconnect();
        for (const n of nodes) n.disconnect();
      },
      5000,
    );
  };

  switch (preset) {
    case 'keys': {
      // Sine plus a quiet triangle an octave up, through a 4 kHz low-pass.
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, time);
      const octave = ctx.createOscillator();
      octave.type = 'triangle';
      octave.frequency.setValueAtTime(f * 2, time);
      const octaveGain = ctx.createGain();
      octaveGain.gain.value = 0.25;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 4000;
      osc.connect(filter);
      octave.connect(octaveGain).connect(filter);
      filter.connect(amp);

      const attack = 0.005;
      const decay = 0.3;
      const sustain = PEAK * 0.6;
      const releaseStart = Math.max(time + attack + decay, time + HOLD_S);
      const end = releaseStart + 0.4;
      amp.gain.linearRampToValueAtTime(PEAK, time + attack);
      amp.gain.linearRampToValueAtTime(sustain, time + attack + decay);
      amp.gain.setValueAtTime(sustain, releaseStart);
      amp.gain.linearRampToValueAtTime(0.0001, end);
      osc.start(time);
      osc.stop(end);
      octave.start(time);
      octave.stop(end);
      cleanup(filter, octaveGain, octave);
      break;
    }
    case 'organ': {
      // Sine waves stacked at harmonics 1, 2, 3, 4, 8; flat sustain while held.
      const harmonics: readonly [multiple: number, gain: number][] = [
        [1, 1],
        [2, 0.5],
        [3, 0.33],
        [4, 0.25],
        [8, 0.15],
      ];
      const end = time + HOLD_S + 0.01;
      for (const [multiple, gain] of harmonics) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f * multiple, time);
        const g = ctx.createGain();
        g.gain.value = gain;
        osc.connect(g).connect(amp);
        osc.start(time);
        osc.stop(end);
        cleanup(g, osc);
      }
      amp.gain.linearRampToValueAtTime(PEAK, time + 0.01);
      amp.gain.setValueAtTime(PEAK, time + HOLD_S);
      amp.gain.linearRampToValueAtTime(0.0001, end);
      break;
    }
    case 'epiano': {
      // FM: a sine modulator at a 1:1 ratio brightens the attack, then fades,
      // so the tone dulls over the first ~200 ms. The note dies away on its own.
      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(f, time);
      const modulator = ctx.createOscillator();
      modulator.type = 'sine';
      modulator.frequency.setValueAtTime(f, time);
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(f * 2, time);
      modGain.gain.exponentialRampToValueAtTime(Math.max(f * 0.1, 1), time + 0.2);
      modulator.connect(modGain).connect(carrier.frequency);
      carrier.connect(amp);

      const end = time + 1.5;
      amp.gain.linearRampToValueAtTime(PEAK, time + 0.004);
      amp.gain.exponentialRampToValueAtTime(0.0001, end);
      carrier.start(time);
      carrier.stop(end);
      modulator.start(time);
      modulator.stop(end);
      cleanup(modGain, modulator);
      break;
    }
    case 'pad': {
      // Two detuned saws through a 1.2 kHz low-pass; slow attack and release.
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      filter.connect(amp);
      const detunes = [-7, 7];
      const oscs = detunes.map((cents) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, time);
        osc.detune.setValueAtTime(cents, time);
        osc.connect(filter);
        return osc;
      });

      const attack = 0.3;
      const release = 1;
      const releaseStart = time + Math.max(attack, HOLD_S);
      const end = releaseStart + release;
      amp.gain.linearRampToValueAtTime(PEAK, time + attack);
      amp.gain.setValueAtTime(PEAK, releaseStart);
      amp.gain.linearRampToValueAtTime(0.0001, end);
      for (const osc of oscs) {
        osc.start(time);
        osc.stop(end);
      }
      cleanup(filter, ...oscs);
      break;
    }
    case 'pluck': {
      // Saw through a filter that sweeps down; the note dies away on its own.
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, time);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(5000, time);
      filter.frequency.exponentialRampToValueAtTime(400, time + 0.15);
      osc.connect(filter).connect(amp);

      const end = time + 0.25;
      amp.gain.linearRampToValueAtTime(PEAK, time + 0.003);
      amp.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.start(time);
      osc.stop(end);
      cleanup(filter, osc);
      break;
    }
  }
}
