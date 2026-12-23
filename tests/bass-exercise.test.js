import { describe, it, expect } from 'vitest';
import {
  clampBpm,
  computeLoopRange,
  getVisibleFretCount,
  formatExerciseStatus,
  getNoteLabel
} from '../src/domains/bass/bass-exercise.js';

describe('bass-exercise domain', () => {
  it('limita BPM entre 40 e 180', () => {
    expect(clampBpm(20)).toBe(40);
    expect(clampBpm(250)).toBe(180);
    expect(clampBpm('abc', 95)).toBe(95);
  });

  it('calcula intervalo de loop com e sem loop ativado', () => {
    const pattern = { measures: 4, ticksPerBar: 48 };
    expect(computeLoopRange({ pattern, loopEnabled: false })).toEqual({ start: 0, end: 191, total: 192 });
    expect(computeLoopRange({ pattern, loopEnabled: true, startMeasure: 2, endMeasure: 3 })).toEqual({
      start: 48,
      end: 143,
      total: 192
    });
  });

  it('calcula quantidade visível de casas e rótulos de nota', () => {
    expect(getVisibleFretCount({ notes: [{ fret: 3 }] }, 15, 5)).toBe(5);
    expect(getVisibleFretCount({ notes: [{ fret: 12 }] }, 15, 5)).toBe(12);
    expect(getNoteLabel({ technique: 'ghost', noteName: 'E', interval: 'R' }, 'notes')).toBe('x');
    expect(getNoteLabel({ technique: 'normal', noteName: 'G', interval: '5' }, 'degrees')).toBe('5');
  });

  it('formata status do exercício corretamente', () => {
    expect(formatExerciseStatus({ notes: [1, 2], measures: 4, validation: { valid: true } }))
      .toBe('2 notas · 4 compassos · OK');
    expect(formatExerciseStatus({ notes: [], measures: 4, validation: { valid: false, errors: ['Falha'] } }))
      .toBe('Padrão inválido: Falha');
  });
});