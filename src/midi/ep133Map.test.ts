import { describe, expect, it } from 'vitest';
import {
  assignNote,
  createDefaultMap,
  defaultNoteForPad,
  exportNoteMap,
  isDefaultMap,
  lookupPad,
  notesForPad,
  PAD_LABELS,
  PAD_ROWS,
  parseNoteMap,
} from './ep133Map';

describe('default EP-133 map', () => {
  const map = createDefaultMap();

  it('covers notes 36–83 across groups A–D', () => {
    expect(Object.keys(map)).toHaveLength(48);
    expect(lookupPad(map, 35)).toBeNull();
    expect(lookupPad(map, 84)).toBeNull();
    expect(lookupPad(map, 48)).toEqual({ group: 'B', index: 0 });
    expect(lookupPad(map, 83)).toEqual({ group: 'D', index: 11 });
  });

  it('runs from the bottom-left "." pad to the top-right "9" pad', () => {
    expect(PAD_LABELS[lookupPad(map, 36)!.index]).toBe('.');
    expect(PAD_LABELS[lookupPad(map, 38)!.index]).toBe('ENTER');
    expect(PAD_LABELS[lookupPad(map, 47)!.index]).toBe('9');
    expect(PAD_ROWS[0].map((i) => PAD_LABELS[i])).toEqual(['7', '8', '9']);
    expect(PAD_ROWS[3].map((i) => PAD_LABELS[i])).toEqual(['.', '0', 'ENTER']);
  });

  it('round-trips pad ↔ note', () => {
    for (const [note, pad] of Object.entries(map)) expect(defaultNoteForPad(pad)).toBe(Number(note));
    expect(isDefaultMap(map)).toBe(true);
  });
});

describe('assignNote', () => {
  it('moves a pad to a new note and drops its old note', () => {
    const pad = { group: 'A', index: 0 } as const;
    const next = assignNote(createDefaultMap(), 100, pad);
    expect(lookupPad(next, 100)).toEqual(pad);
    expect(lookupPad(next, 36)).toBeNull();
    expect(notesForPad(next, pad)).toEqual([100]);
    expect(isDefaultMap(next)).toBe(false);
  });

  it('steals a note already used by another pad', () => {
    const next = assignNote(createDefaultMap(), 37, { group: 'A', index: 0 });
    expect(lookupPad(next, 37)).toEqual({ group: 'A', index: 0 });
    expect(notesForPad(next, { group: 'A', index: 1 })).toEqual([]);
  });
});

describe('parseNoteMap', () => {
  it('round-trips a saved map', () => {
    const map = assignNote(createDefaultMap(), 12, { group: 'C', index: 4 });
    expect(parseNoteMap(JSON.stringify(map))).toEqual(map);
  });

  it('round-trips an exported backup file', () => {
    const map = assignNote(createDefaultMap(), 12, { group: 'C', index: 4 });
    const file = exportNoteMap(map);
    expect(JSON.parse(file)).toMatchObject({ format: 'ep133-trainer/note-map', version: 1 });
    expect(parseNoteMap(file)).toEqual(map);
  });

  it('rejects a backup file with an invalid map', () => {
    expect(parseNoteMap('{"format":"ep133-trainer/note-map","version":1,"map":{"36":{"group":"Z","index":0}}}')).toBeNull();
  });

  it('rejects invalid data', () => {
    expect(parseNoteMap(null)).toBeNull();
    expect(parseNoteMap('not json')).toBeNull();
    expect(parseNoteMap('[]')).toBeNull();
    expect(parseNoteMap('{"200":{"group":"A","index":0}}')).toBeNull();
    expect(parseNoteMap('{"36":{"group":"E","index":0}}')).toBeNull();
    expect(parseNoteMap('{"36":{"group":"A","index":12}}')).toBeNull();
  });
});
