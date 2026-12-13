import type { StepLevel } from './sequence';

export type ClickSound = 'woodblock' | 'hat' | 'beep';

export const CLICK_SOUNDS: readonly { id: ClickSound; label: string }[] = [
  { id: 'woodblock', label: 'Woodblock' },
  { id: 'hat', label: 'Hat tick' },
  { id: 'beep', label: 'Beep' },
];

const LEVEL_GAIN: Record<StepLevel, number> = { bar: 1, beat: 0.75, sub: 0.4 };

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.1), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

/**
 * Schedules one click at `time` (AudioContext seconds). All sounds have an
 * attack under 2 ms so the onset is easy to lock onto.
 */
export function playClick(
  ctx: BaseAudioContext,
  destination: AudioNode,
  time: number,
  sound: ClickSound,
  level: StepLevel,
): AudioScheduledSourceNode {
  const peak = LEVEL_GAIN[level];
  const amp = ctx.createGain();
  amp.connect(destination);
  amp.gain.setValueAtTime(0, time);

  let source: AudioScheduledSourceNode;
  let end: number;

  switch (sound) {
    case 'woodblock': {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(level === 'bar' ? 1800 : 1200, time);
      osc.connect(amp);
      amp.gain.linearRampToValueAtTime(peak, time + 0.001);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);
      source = osc;
      end = time + 0.04;
      break;
    }
    case 'hat': {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer(ctx);
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = level === 'bar' ? 5000 : 7000;
      noise.connect(highpass).connect(amp);
      const decay = level === 'bar' ? 0.035 : 0.02;
      amp.gain.linearRampToValueAtTime(peak, time + 0.001);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + decay);
      source = noise;
      end = time + decay + 0.01;
      break;
    }
    case 'beep': {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(level === 'bar' ? 1500 : 1000, time);
      osc.connect(amp);
      // Square waves are loud; scale down to sit level with the other sounds.
      const gain = peak * 0.25;
      amp.gain.linearRampToValueAtTime(gain, time + 0.001);
      amp.gain.setValueAtTime(gain, time + 0.015);
      amp.gain.linearRampToValueAtTime(0, time + 0.018);
      source = osc;
      end = time + 0.02;
      break;
    }
  }

  source.onended = () => amp.disconnect();
  source.start(time);
  source.stop(end);
  return source;
}
