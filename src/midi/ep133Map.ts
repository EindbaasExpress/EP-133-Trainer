export const GROUPS = ['A', 'B', 'C', 'D'] as const;
export type Group = (typeof GROUPS)[number];

/** Labels indexed by note offset within a group (offset 0 = bottom-left pad). */
export const PAD_LABELS = ['.', '0', 'ENTER', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

/** Pad indices as they sit on the device, top row first. */
export const PAD_ROWS: readonly (readonly number[])[] = [
  [9, 10, 11],
  [6, 7, 8],
  [3, 4, 5],
  [0, 1, 2],
];

export const FIRST_NOTE = 36;
export const PADS_PER_GROUP = 12;

export interface PadRef {
  group: Group;
  /** 0–11, the note offset of the pad in the default layout. */
  index: number;
}

export type NoteMap = Readonly<Record<number, PadRef>>;

export function samePad(a: PadRef | null | undefined, b: PadRef | null | undefined): boolean {
  return !!a && !!b && a.group === b.group && a.index === b.index;
}

export function padKey(pad: PadRef): string {
  return `${pad.group}${pad.index}`;
}

export function padLabel(pad: PadRef): string {
  return `${pad.group} ${PAD_LABELS[pad.index]}`;
}

export function defaultNoteForPad(pad: PadRef): number {
  return FIRST_NOTE + GROUPS.indexOf(pad.group) * PADS_PER_GROUP + pad.index;
}

export function createDefaultMap(): NoteMap {
  const map: Record<number, PadRef> = {};
  for (const group of GROUPS) {
    for (let index = 0; index < PADS_PER_GROUP; index++) {
      const pad = { group, index };
      map[defaultNoteForPad(pad)] = pad;
    }
  }
  return map;
}

export function lookupPad(map: NoteMap, note: number): PadRef | null {
  return map[note] ?? null;
}

export function notesForPad(map: NoteMap, pad: PadRef): number[] {
  return Object.entries(map)
    .filter(([, p]) => samePad(p, pad))
    .map(([n]) => Number(n))
    .sort((a, b) => a - b);
}

/** Maps `note` to `pad`, removing any previous note for that pad so each pad has one note. */
export function assignNote(map: NoteMap, note: number, pad: PadRef): NoteMap {
  const next: Record<number, PadRef> = {};
  for (const [n, p] of Object.entries(map)) {
    if (Number(n) !== note && !samePad(p, pad)) next[Number(n)] = p;
  }
  next[note] = { group: pad.group, index: pad.index };
  return next;
}

export function isDefaultMap(map: NoteMap): boolean {
  const def = createDefaultMap();
  const keys = Object.keys(map);
  return keys.length === Object.keys(def).length && keys.every((n) => samePad(map[Number(n)], def[Number(n)]));
}

function isPadRef(value: unknown): value is PadRef {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    GROUPS.includes(v.group as Group) &&
    Number.isInteger(v.index) &&
    (v.index as number) >= 0 &&
    (v.index as number) < PADS_PER_GROUP
  );
}

export const NOTE_MAP_FORMAT = 'ep133-trainer/note-map';

/** JSON for a backup file; `parseNoteMap` reads it back. */
export function exportNoteMap(map: NoteMap): string {
  return JSON.stringify({ format: NOTE_MAP_FORMAT, version: 1, map }, null, 2);
}

/**
 * Reads a saved map: either the plain object kept in localStorage or an
 * exported backup file. Returns null for anything that isn't a valid map.
 */
export function parseNoteMap(json: string | null): NoteMap | null {
  if (!json) return null;
  try {
    let data: unknown = JSON.parse(json);
    if (typeof data === 'object' && data !== null && (data as Record<string, unknown>).format === NOTE_MAP_FORMAT) {
      data = (data as Record<string, unknown>).map;
    }
    if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
    const map: Record<number, PadRef> = {};
    for (const [n, p] of Object.entries(data)) {
      const note = Number(n);
      if (!Number.isInteger(note) || note < 0 || note > 127 || !isPadRef(p)) return null;
      map[note] = { group: p.group, index: p.index };
    }
    return map;
  } catch {
    return null;
  }
}
