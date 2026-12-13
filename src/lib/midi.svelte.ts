import { SvelteMap } from 'svelte/reactivity';
import { listPorts, midiAvailability, pickPreferredPort, type MidiAvailability, type PortInfo } from '../midi/access';
import { parseMidiMessage, REALTIME_KINDS, type MidiEvent } from '../midi/parser';

export type ConnectionStatus = 'idle' | 'requesting' | 'ready' | 'denied' | 'unavailable';

export interface HeldNote {
  channel: number;
  note: number;
  velocity: number;
  time: number;
}

export interface LogEntry {
  id: number;
  event: MidiEvent;
}

type Listener = (event: MidiEvent) => void;

const LOG_LIMIT = 300;
const INPUT_KEY = 'ep133.inputName';
const OUTPUT_KEY = 'ep133.outputName';

export const heldKey = (channel: number, note: number) => `${channel}:${note}`;

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode); preferences just won't persist.
  }
}

class MidiStore {
  readonly availability: MidiAvailability = midiAvailability();
  status = $state<ConnectionStatus>(this.availability === 'ok' ? 'idle' : 'unavailable');
  error = $state<string | null>(null);
  inputs = $state<PortInfo[]>([]);
  outputs = $state<PortInfo[]>([]);
  inputId = $state<string | null>(null);
  outputId = $state<string | null>(null);

  readonly held = new SvelteMap<string, HeldNote>();
  log = $state.raw<LogEntry[]>([]);
  logPaused = $state(false);
  showRealtime = $state(false);

  /** Timestamp of the latest channel message per channel (index 0 = channel 1). */
  channelLastSeen = $state<number[]>(new Array(16).fill(-Infinity));
  clockTicks = $state(0);
  transport = $state<'stopped' | 'playing'>('stopped');

  #access: MIDIAccess | null = null;
  #attached: MIDIInput | null = null;
  #listeners = new Set<Listener>();
  #nextLogId = 1;

  /** Connects without a prompt when the browser has already granted MIDI access. */
  async autoConnect() {
    if (this.availability !== 'ok') return;
    try {
      const perm = await navigator.permissions.query({ name: 'midi' as PermissionName });
      if (perm.state === 'granted') await this.connect();
    } catch {
      // Permissions API may not know "midi"; wait for the user to click Connect.
    }
  }

  async connect() {
    if (this.availability !== 'ok' || this.status === 'requesting') return;
    this.status = 'requesting';
    this.error = null;
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      this.#access = access;
      access.onstatechange = () => this.#refreshPorts();
      this.status = 'ready';
      this.#refreshPorts();
    } catch (err) {
      this.status = 'denied';
      this.error = err instanceof Error ? err.message : String(err);
    }
  }

  selectInput(id: string | null) {
    const port = id ? this.inputs.find((p) => p.id === id) : null;
    if (port) storageSet(INPUT_KEY, port.name);
    this.#attachInput(id);
  }

  selectOutput(id: string | null) {
    const port = id ? this.outputs.find((p) => p.id === id) : null;
    if (port) storageSet(OUTPUT_KEY, port.name);
    this.outputId = id;
  }

  get output(): MIDIOutput | null {
    return (this.outputId && this.#access?.outputs.get(this.outputId)) || null;
  }

  /** Sends a short note to the selected output; `channel` is 1–16. */
  sendTestNote(note = 36, channel = 1, velocity = 100, lengthMs = 250) {
    const out = this.output;
    if (!out) return;
    const status = channel - 1;
    const now = performance.now();
    out.send([0x90 | status, note, velocity], now);
    out.send([0x80 | status, note, 0], now + lengthMs);
  }

  /** Clears stuck notes, e.g. after a lost note-off. */
  releaseAll() {
    this.held.clear();
  }

  clearLog() {
    this.log = [];
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Processes one parsed event; exposed so it can be fed directly (e.g. tests, simulators). */
  ingest(event: MidiEvent) {
    switch (event.kind) {
      case 'noteon':
        this.held.set(heldKey(event.channel, event.note), {
          channel: event.channel,
          note: event.note,
          velocity: event.velocity,
          time: event.time,
        });
        break;
      case 'noteoff':
        this.held.delete(heldKey(event.channel, event.note));
        break;
      case 'clock':
        this.clockTicks++;
        break;
      case 'start':
        this.clockTicks = 0;
        this.transport = 'playing';
        break;
      case 'continue':
        this.transport = 'playing';
        break;
      case 'stop':
        this.transport = 'stopped';
        break;
    }

    if ('channel' in event) this.channelLastSeen[event.channel - 1] = event.time;

    if (!this.logPaused && (this.showRealtime || !REALTIME_KINDS.has(event.kind))) {
      const next = [{ id: this.#nextLogId++, event }, ...this.log];
      if (next.length > LOG_LIMIT) next.length = LOG_LIMIT;
      this.log = next;
    }

    for (const listener of this.#listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error('MIDI listener failed', err);
      }
    }
  }

  #onMessage = (e: MIDIMessageEvent) => {
    if (!e.data) return;
    const event = parseMidiMessage(e.data, e.timeStamp);
    if (event) this.ingest(event);
  };

  #refreshPorts() {
    const access = this.#access;
    if (!access) return;
    this.inputs = listPorts(access.inputs.values());
    this.outputs = listPorts(access.outputs.values());

    const stillThere = (ports: PortInfo[], id: string | null) =>
      id !== null && ports.some((p) => p.id === id && p.connected);

    const inputId = stillThere(this.inputs, this.inputId)
      ? this.inputId
      : (pickPreferredPort(this.inputs, storageGet(INPUT_KEY))?.id ?? null);
    this.#attachInput(inputId);

    if (!stillThere(this.outputs, this.outputId)) {
      this.outputId = pickPreferredPort(this.outputs, storageGet(OUTPUT_KEY))?.id ?? null;
    }
  }

  #attachInput(id: string | null) {
    const next = (id && this.#access?.inputs.get(id)) || null;
    if (next !== this.#attached) {
      if (this.#attached) {
        this.#attached.onmidimessage = null;
        void this.#attached.close();
      }
      // Notes held on the old port will never get their note-off.
      this.releaseAll();
    }
    // Re-assigning is harmless and re-opens a port that was unplugged and reconnected.
    if (next) next.onmidimessage = this.#onMessage;
    this.#attached = next;
    this.inputId = next ? id : null;
  }
}

export const midi = new MidiStore();
