import { describe, it, expect } from 'vitest';
import { generateBassPattern } from '../src/generators/bass-gen.js';
import { TECH_LABEL } from '../src/components/bass-highway.js';

const MODULES = [
  'fifths_octaves', 'triads_arpeggios', 'chromatic',
  'fills', 'pop_rock_gospel', 'funk_soul_blues', 'phrase_endings',
  'custom_progression'
];

describe('bass-gen', () => {
  it.each(MODULES)('gera padrão válido no módulo %s em 4/4, 6/8 e 12/8', module => {
    for (const timeSignature of ['4/4', '6/8', '12/8']) {
      const pattern = generateBassPattern({ module, key: 0, quality: 'major', timeSignature });
      expect(pattern.notes.length).toBeGreaterThan(0);
      expect(pattern.validation.valid).toBe(true);
      expect(pattern.validation.errors).toEqual([]);
      expect(pattern.notes.every(n => n.pitchMidi >= 23)).toBe(true);
    }
  });

  it('aceita progressão customizada vinda da aba Progressões', () => {
    const customChords = [
      { root: 2, quality: 'min', degree: 'ii', name: 'Dm' },
      { root: 7, quality: '7', degree: 'V', name: 'G7' },
      { root: 0, quality: 'maj', degree: 'I', name: 'C' }
    ];
    const pattern = generateBassPattern({ module: 'custom_progression', customChords });
    expect(pattern.measures).toBe(3);
    expect(pattern.chords.map(c => c.symbol)).toEqual(['Dm', 'G7', 'C']);
    expect(pattern.validation.valid).toBe(true);
  });

  it('gera e nomeia todos os símbolos de técnica exibidos na tablatura', () => {
    const patterns = [
      generateBassPattern({ module: 'fifths_octaves', level: 'advanced' }),
      generateBassPattern({ module: 'triads_arpeggios', level: 'advanced' }),
      generateBassPattern({ module: 'fills', level: 'advanced' }),
      generateBassPattern({ module: 'funk_soul_blues', substyle: 'funk' }),
      generateBassPattern({ module: 'phrase_endings' })
    ];
    const generatedTechniques = new Set(patterns.flatMap(pattern => pattern.notes.map(note => note.technique)));
    const expectedSymbols = {
      ghost: 'x',
      hammer: 'h',
      pull: 'p',
      slide: '/',
      slap: 'T',
      pop: 'P',
      vibrato: '~'
    };

    expect(TECH_LABEL).toMatchObject(expectedSymbols);
    expect(generatedTechniques).toEqual(new Set([...Object.keys(expectedSymbols), 'normal']));
  });

  it('transpõe notas e cifras um semitom, inclusive progressões personalizadas', () => {
    const regular = generateBassPattern({ key: 0, progressionId: 'I-V-vi-IV' });
    const raised = generateBassPattern({ key: 0, progressionId: 'I-V-vi-IV', transpose: 1 });
    expect(raised.chords.map(chord => chord.root)).toEqual(regular.chords.map(chord => (chord.root + 1) % 12));
    expect(raised.chords[0].symbol).toBe('C♯');
    expect(raised.validation.valid).toBe(true);

    const custom = generateBassPattern({
      module: 'custom_progression',
      customChords: [{ root: 2, quality: 'min', name: 'Dm' }],
      transpose: 1
    });
    expect(custom.chords[0].root).toBe(3);
    expect(custom.chords[0].symbol).toBe('D♯m');
    expect(custom.validation.valid).toBe(true);
  });

  it('uses the 15th fret only when a generated voicing actually needs it', () => {
    const usual = generateBassPattern();
    const highPosition = generateBassPattern({
      module: 'triads_arpeggios',
      quality: 'major',
      level: 'intermediate',
      timeSignature: '4/4',
      progressionId: 'I-vi-ii-V',
      key: 0,
      transpose: 7
    });
    const maxFret = pattern => Math.max(...pattern.notes.map(note => note.fret));

    expect(maxFret(usual)).toBe(8);
    expect(maxFret(highPosition)).toBe(15);
  });
});