export type MidiAvailability = 'ok' | 'unsupported' | 'insecure';

export function midiAvailability(): MidiAvailability {
  if (typeof window === 'undefined' || !window.isSecureContext) return 'insecure';
  if (typeof navigator.requestMIDIAccess !== 'function') return 'unsupported';
  return 'ok';
}

export interface PortInfo {
  id: string;
  name: string;
  manufacturer: string;
  connected: boolean;
}

export function listPorts(ports: Iterable<MIDIPort>): PortInfo[] {
  return Array.from(ports, (p) => ({
    id: p.id,
    name: p.name ?? p.id,
    manufacturer: p.manufacturer ?? '',
    connected: p.state === 'connected',
  }));
}

export function isEp133(name: string): boolean {
  return /ep-?133|k\.?o\.?\s*ii/i.test(name);
}

/** Prefers the last-used port, then an EP-133, then any connected port. */
export function pickPreferredPort(ports: PortInfo[], rememberedName: string | null): PortInfo | null {
  const connected = ports.filter((p) => p.connected);
  return (
    (rememberedName && connected.find((p) => p.name === rememberedName)) ||
    connected.find((p) => isEp133(p.name)) ||
    connected[0] ||
    null
  );
}
