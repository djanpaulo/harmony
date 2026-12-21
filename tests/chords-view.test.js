import { describe, expect, it } from 'vitest';
import { getChordPcs, pc } from '../src/core/music-theory.js';
import { findFretShape, INSTRUMENT_SPECS } from '../src/views/chords-view.js';

describe('chord fret shapes', () => {
  it('uses the conventional open C-major guitar shape', () => {
    const shape = findFretShape(
      INSTRUMENT_SPECS.guitar,
      new Set(getChordPcs(0, 'maj')),
      0,
      'traditional',
      'guitar',
      0,
      'maj'
    );

    expect(shape.complete).toBe(true);
    expect(shape.notes.map(note => note?.f ?? null)).toEqual([null, 3, 2, 0, 1, 0]);
    expect(Math.min(...shape.notes.filter(Boolean).map(note => note.pitch)) % 12).toBe(0);
  });

  it('validates ukulele C major by pitch height, not string order', () => {
    const shape = findFretShape(
      INSTRUMENT_SPECS.ukulele,
      new Set(getChordPcs(0, 'maj')),
      0,
      'traditional',
      'ukulele',
      0,
      'maj'
    );

    expect(shape.complete).toBe(true);
    expect(shape.notes.map(note => note?.f ?? null)).toEqual([0, 0, 0, 3]);
    expect(Math.min(...shape.notes.filter(Boolean).map(note => note.pitch)) % 12).toBe(0);
  });

  it('keeps inversion bass notes correct when an open template does not match', () => {
    const inversionBass = pc(0, 4);
    const shape = findFretShape(
      INSTRUMENT_SPECS.guitar,
      new Set(getChordPcs(0, 'maj')),
      inversionBass,
      'traditional',
      'guitar',
      0,
      'maj'
    );
    const sounding = shape.notes.filter(Boolean);
    const lowest = sounding.reduce((a, b) => a.pitch < b.pitch ? a : b);

    expect(shape.complete).toBe(true);
    expect(lowest.pc).toBe(inversionBass);
    expect(new Set(sounding.map(note => note.pc))).toEqual(new Set(getChordPcs(0, 'maj')));
  });
});
