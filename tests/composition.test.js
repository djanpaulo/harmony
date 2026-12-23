import { describe, it, expect } from 'vitest';
import { generateMelody, getHarmonicSuggestions } from '../src/domains/composition/melody-generator.js';
import {
  advanceCursor,
  insertNote,
  insertRest,
  transposeMelody
} from '../src/domains/composition/melody-editor.js';

describe('composition domain', () => {
  it('gera melodia com quantidade esperada de notas e na oitava informada', () => {
    const list = generateMelody({
      key: 0,
      mode: 'major',
      bars: 2,
      density: 4,
      octave: 4,
      rng: () => 0
    });
    expect(list).toHaveLength(8);
    expect(list[0].pitch).toBe(48); // C4
    expect(list[0].bar).toBe(0);
    expect(list[4].bar).toBe(1);
  });

  it('retorna sugestões harmônicas consistentes para o compasso', () => {
    const sug = getHarmonicSuggestions({ key: 0, mode: 'major', bar: 0 });
    expect(sug.chordTones).toEqual([0, 4, 7]);
    expect(sug.phrases).toHaveLength(2);
  });

  it('avança o cursor corretamente entre tempos e compassos', () => {
    expect(advanceCursor({ bar: 0, beat: 3, duration: 1, bars: 4 })).toEqual({ bar: 1, beat: 0 });
    expect(advanceCursor({ bar: 3, beat: 3.5, duration: 1, bars: 4 })).toEqual({ bar: 0, beat: 0 });
  });

  it('insere nota, pausa e transpõe respeitando pausas e limites MIDI', () => {
    let list = insertNote([], { pitch: 60, bar: 0, beat: 0, duration: 1 });
    list = insertRest(list, { bar: 0, beat: 1, duration: 1 });
    const transposed = transposeMelody(list, 2);
    expect(transposed[0].pitch).toBe(62);
    expect(transposed[1].type).toBe('rest');
  });
});