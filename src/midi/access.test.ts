import { describe, expect, it } from 'vitest';
import { isEp133, pickPreferredPort, type PortInfo } from './access';

const port = (id: string, name: string, connected = true): PortInfo => ({ id, name, manufacturer: '', connected });

describe('isEp133', () => {
  it('recognises common EP-133 port names', () => {
    expect(isEp133('EP-133')).toBe(true);
    expect(isEp133('EP133 MIDI')).toBe(true);
    expect(isEp133('K.O. II')).toBe(true);
    expect(isEp133('IAC Driver Bus 1')).toBe(false);
  });
});

describe('pickPreferredPort', () => {
  const ports = [port('1', 'IAC Driver'), port('2', 'EP-133'), port('3', 'Old synth', false)];

  it('prefers the remembered port when connected', () => {
    expect(pickPreferredPort(ports, 'IAC Driver')?.id).toBe('1');
  });

  it('falls back to the EP-133, then any connected port', () => {
    expect(pickPreferredPort(ports, 'Old synth')?.id).toBe('2');
    expect(pickPreferredPort([port('1', 'IAC Driver')], null)?.id).toBe('1');
  });

  it('returns null when nothing is connected', () => {
    expect(pickPreferredPort([port('3', 'Old synth', false)], null)).toBeNull();
  });
});
