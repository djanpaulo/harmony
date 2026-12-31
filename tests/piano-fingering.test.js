import { describe, it, expect } from 'vitest';
import { suggestPianoFingering } from '../src/domains/chords/piano-fingering.js';

describe('EX-12: Dedilhado de piano e inversões', () => {
  it('sugere dedilhado para tríades na mão direita (MD)', () => {
    expect(suggestPianoFingering(3, { inversion: 0, hand: 'rh' }).fingers).toEqual([1, 3, 5]);
    expect(suggestPianoFingering(3, { inversion: 1, hand: 'rh' }).fingers).toEqual([1, 2, 5]);
    expect(suggestPianoFingering(3, { inversion: 2, hand: 'rh' }).fingers).toEqual([1, 3, 5]);
  });

  it('sugere dedilhado para tríades na mão esquerda (ME)', () => {
    expect(suggestPianoFingering(3, { inversion: 0, hand: 'lh' }).fingers).toEqual([5, 3, 1]);
    expect(suggestPianoFingering(3, { inversion: 1, hand: 'lh' }).fingers).toEqual([5, 3, 1]);
    expect(suggestPianoFingering(3, { inversion: 2, hand: 'lh' }).fingers).toEqual([5, 2, 1]);
  });

  it('sugere dedilhado para tétrades (incluindo 3ª inversão)', () => {
    expect(suggestPianoFingering(4, { inversion: 0, hand: 'rh' }).fingers).toEqual([1, 2, 3, 5]);
    expect(suggestPianoFingering(4, { inversion: 1, hand: 'rh' }).fingers).toEqual([1, 2, 4, 5]);
    expect(suggestPianoFingering(4, { inversion: 3, hand: 'lh' }).fingers).toEqual([5, 4, 2, 1]);
  });

  it('retorna indicação para ambas as mãos (ME: R/5 · MD)', () => {
    const res = suggestPianoFingering(3, { inversion: 1, hand: 'both' });
    expect(res.lh).toEqual([5, 1]);
    expect(res.rh).toEqual([1, 2, 5]);
    expect(res.label).toContain('ME:');
    expect(res.label).toContain('MD');
  });
});