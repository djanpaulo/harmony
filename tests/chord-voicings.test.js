import { describe, it, expect } from 'vitest';
import { getChordPcs } from '../src/core/music-theory.js';
import { INSTRUMENT_SPECS, findFretShape, getVoicingMidi } from '../src/domains/chords/voicings.js';

describe('chord-voicings', () => {
  it('retorna shape aberto tradicional de C maior no violão (x-3-2-0-1-0)', () => {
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
    expect(shape.notes.map(n => (n ? n.f : null))).toEqual([null, 3, 2, 0, 1, 0]);
  });

  it('retorna shape aberto tradicional de C maior no ukulele (0-0-0-3)', () => {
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
    expect(shape.notes.map(n => (n ? n.f : null))).toEqual([0, 0, 0, 3]);
  });

  it('gera voicing de teclado em ordem ascendente', () => {
    const voicing = getVoicingMidi(0, 'maj', 0, 'keyboard');
    expect(voicing.map(v => v.midi)).toEqual([48, 52, 55]);
  });
});