import { describe, it, expect } from 'vitest';
import {
  getDiatonicChords,
  classifyHarmonicFunction,
  detectCadences
} from '../src/core/music-theory.js';

describe('EX-11: Funções tonais e cadências', () => {
  const cMajor = getDiatonicChords(0, 'major', 'sharp').map((c, i) => ({ ...c, degreeIndex: i }));

  it('classifica funções T, S e D em Dó maior', () => {
    expect(classifyHarmonicFunction(cMajor[0], 0, 'major').code).toBe('T'); // C
    expect(classifyHarmonicFunction(cMajor[1], 0, 'major').code).toBe('S'); // Dm
    expect(classifyHarmonicFunction(cMajor[2], 0, 'major').code).toBe('T'); // Em
    expect(classifyHarmonicFunction(cMajor[3], 0, 'major').code).toBe('S'); // F
    expect(classifyHarmonicFunction(cMajor[4], 0, 'major').code).toBe('D'); // G
    expect(classifyHarmonicFunction(cMajor[5], 0, 'major').code).toBe('T'); // Am
    expect(classifyHarmonicFunction(cMajor[6], 0, 'major').code).toBe('D'); // B°
  });

  it('detecta cadência autêntica (V-I)', () => {
    const cadences = detectCadences([cMajor[4], cMajor[0]], 0, 'major');
    expect(cadences.some(c => c.type === 'authentic')).toBe(true);
  });

  it('detecta cadência II-V-I', () => {
    const cadences = detectCadences([cMajor[1], cMajor[4], cMajor[0]], 0, 'major');
    expect(cadences.some(c => c.type === 'ii-V-I')).toBe(true);
  });

  it('detecta cadência plagal (IV-I)', () => {
    const cadences = detectCadences([cMajor[3], cMajor[0]], 0, 'major');
    expect(cadences.some(c => c.type === 'plagal')).toBe(true);
  });

  it('detecta cadência deceptiva (V-vi)', () => {
    const cadences = detectCadences([cMajor[4], cMajor[5]], 0, 'major');
    expect(cadences.some(c => c.type === 'deceptive')).toBe(true);
  });
});