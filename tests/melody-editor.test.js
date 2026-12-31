import { describe, it, expect } from 'vitest';
import {
  updateMelodyNote,
  assignHandsBySplit,
  appendToMelody,
  reorderMelody,
  removeAt,
  transposeMelody
} from '../src/domains/composition/melody-editor.js';

describe('EX-13: Edição imutável de melodia', () => {
  const base = [
    { pitch: 55, bar: 0, beat: 0, duration: 1 },
    { pitch: 64, bar: 0, beat: 1, duration: 1 }
  ];

  it('atualiza altura, duração, compasso e mão sem mutar o array original', () => {
    const updated = updateMelodyNote(base, 0, { pitch: 57, duration: 2, bar: 1, hand: 'lh' });
    expect(updated[1]).toMatchObject({ pitch: 57, duration: 2, bar: 1, hand: 'lh' });
    expect(base[0]).toMatchObject({ pitch: 55, duration: 1, bar: 0 });
  });

  it('classifica mãos automaticamente pelo ponto de corte (C4 = 60)', () => {
    const split = assignHandsBySplit(base, 60);
    expect(split[0].hand).toBe('lh');
    expect(split[1].hand).toBe('rh');
  });

  it('reordena, adiciona ao final, remove e transpõe de forma imutável', () => {
    const appended = appendToMelody(base, { pitch: 67, duration: 1 }, { bars: 4 });
    expect(appended).toHaveLength(3);
    expect(reorderMelody(appended, 2, 0)[0].pitch).toBe(67);
    expect(removeAt(appended, 1)).toHaveLength(2);
    expect(transposeMelody(base, 2).map(n => n.pitch)).toEqual([57, 66]);
  });
});