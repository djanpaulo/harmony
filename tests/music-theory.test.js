import { describe, it, expect } from 'vitest';
import { getScaleNotes, getDiatonicChords, noteName } from '../src/core/music-theory.js';
import { buildScaleShape } from '../src/core/fretboard-engine.js';

describe('music-theory', () => {
  it('gera notas corretas de C maior e respeita enarmonia', () => {
    const notes = getScaleNotes(0, 'major');
    expect(notes.map(n => noteName(n.pc))).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
    expect(noteName(1, 'flat')).toBe('D♭');
    expect(noteName(1, 'sharp')).toBe('C♯');
  });

  it('gera campo harmônico diatônico de C maior corretamente', () => {
    const chords = getDiatonicChords(0, 'major');
    expect(chords.map(c => c.name)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°']);
  });
});

describe('fretboard-engine', () => {
  it('gera shape box de 5 cordas em Dó maior sem notas inválidas', () => {
    const shape = buildScaleShape({ instrument: 'bass5', root: 0, mode: 'major', anchorString: 1, strategy: 'box' });
    expect(shape.locations.length).toBeGreaterThanOrEqual(8);
    expect(shape.locations.every(n => n.midi >= 23 && n.fret >= 0 && n.fret <= 15)).toBe(true);
  });

  it('posiciona o shape na região solicitada, mesmo quando a tônica está em outra corda', () => {
    const open = buildScaleShape({ instrument: 'bass5', root: 0, mode: 'major', anchorString: 0, position: 'auto' });
    const third = buildScaleShape({ instrument: 'bass5', root: 0, mode: 'major', anchorString: 0, position: '3' });
    const seventh = buildScaleShape({ instrument: 'bass5', root: 0, mode: 'major', anchorString: 0, position: '7' });

    expect(open.start).toBeLessThan(third.start);
    expect(third.start).toBeLessThan(seventh.start);
    expect(seventh.locations.some(note => note.stringIndex !== 0)).toBe(true);
    expect(seventh.locations.some(note => note.isRoot)).toBe(true);
  });
});