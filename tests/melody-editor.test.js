import { describe, it, expect } from 'vitest';
import {
  appendToMelody,
  reorderMelody,
  applyPhrase,
  removeAt,
  transposeMelody
} from '../src/domains/composition/melody-editor.js';

describe('editor de melodias (melody-editor)', () => {
  it('appendToMelody adiciona notas em sequência respeitando duração e compasso', () => {
    let list = [];
    list = appendToMelody(list, { pitch: 60, duration: 1 }, { bars: 4 });
    list = appendToMelody(list, { pitch: 64, duration: 2 }, { bars: 4 });
    list = appendToMelody(list, { type: 'rest', duration: 1 }, { bars: 4 });

    expect(list).toHaveLength(3);
    expect(list[0]).toMatchObject({ pitch: 60, bar: 0, beat: 0, duration: 1 });
    expect(list[1]).toMatchObject({ pitch: 64, bar: 0, beat: 1, duration: 2 });
    expect(list[2]).toMatchObject({ type: 'rest', bar: 0, beat: 3, duration: 1 });
  });

  it('appendToMelody avança para o próximo compasso quando o tempo anterior completa 4 tempos', () => {
    const start = [{ pitch: 60, bar: 0, beat: 0, duration: 4 }];
    const next = appendToMelody(start, { pitch: 67, duration: 1 }, { bars: 4 });

    expect(next).toHaveLength(2);
    expect(next[1].bar).toBe(1);
    expect(next[1].beat).toBe(0);
    // Garante imutabilidade
    expect(start).toHaveLength(1);
  });

  it('reorderMelody move um elemento para a nova posição preservando os demais', () => {
    const original = [
      { pitch: 60, bar: 0, beat: 0, duration: 1 },
      { pitch: 62, bar: 0, beat: 1, duration: 1 },
      { pitch: 64, bar: 0, beat: 2, duration: 1 }
    ];

    const reordered = reorderMelody(original, 2, 0);

    expect(reordered.map(n => n.pitch)).toEqual([64, 60, 62]);
    // Garante imutabilidade
    expect(original.map(n => n.pitch)).toEqual([60, 62, 64]);
  });

  it('applyPhrase insere uma frase sequencial a partir do compasso/tempo informado', () => {
    const result = applyPhrase([], [0, 4, 7], { bar: 1, beat: 0, octave: 4 });

    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({ pitch: 48, bar: 1 });
    expect(result[1].pitch).toBe(52);
    expect(result[2].pitch).toBe(55);
  });

  it('removeAt remove apenas o índice especificado sem mutar a lista original', () => {
    const original = [
      { pitch: 60, bar: 0, beat: 0, duration: 1 },
      { pitch: 64, bar: 0, beat: 1, duration: 1 }
    ];

    const updated = removeAt(original, 0);

    expect(updated).toHaveLength(1);
    expect(updated[0].pitch).toBe(64);
    expect(original).toHaveLength(2);
  });

  it('transposeMelody transpõe apenas notas e preserva pausas', () => {
    const original = [
      { pitch: 60, bar: 0, beat: 0, duration: 1 },
      { type: 'rest', bar: 0, beat: 1, duration: 1 },
      { pitch: 67, bar: 0, beat: 2, duration: 1 }
    ];

    const up = transposeMelody(original, 2);
    const down = transposeMelody(original, -1);

    expect(up[0].pitch).toBe(62);
    expect(up[1].type).toBe('rest');
    expect(up[2].pitch).toBe(69);

    expect(down[0].pitch).toBe(59);
    expect(down[2].pitch).toBe(66);
  });
});