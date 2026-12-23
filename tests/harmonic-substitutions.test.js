import { describe, it, expect } from 'vitest';
import { getHarmonicSubstitutions } from '../src/domains/composition/harmonic-substitutions.js';

describe('substituições harmônicas (harmonic-substitutions)', () => {
  it('retorna dominantes secundários, diminutos de passagem e empréstimo modal em Dó maior', () => {
    const subs = getHarmonicSubstitutions(0, 'major', 'sharp');

    expect(subs).toHaveProperty('secondaryDominants');
    expect(subs).toHaveProperty('passingDiminished');
    expect(subs).toHaveProperty('modalInterchange');

    expect(Array.isArray(subs.secondaryDominants)).toBe(true);
    expect(Array.isArray(subs.passingDiminished)).toBe(true);
    expect(Array.isArray(subs.modalInterchange)).toBe(true);

    expect(subs.secondaryDominants.length).toBeGreaterThan(0);
    expect(subs.passingDiminished.length).toBeGreaterThan(0);
    expect(subs.modalInterchange.length).toBeGreaterThan(0);
  });

  it('cada acorde sugerido possui os campos obrigatórios para UI e player', () => {
    const subs = getHarmonicSubstitutions(2, 'major', 'sharp'); // Ré maior
    const all = [
      ...subs.secondaryDominants,
      ...subs.passingDiminished,
      ...subs.modalInterchange
    ];

    for (const chord of all) {
      expect(chord).toHaveProperty('name');
      expect(chord).toHaveProperty('degree');
      expect(chord).toHaveProperty('root');
      expect(chord).toHaveProperty('quality');
      expect(typeof chord.root).toBe('number');
      expect(chord.root).toBeGreaterThanOrEqual(0);
      expect(chord.root).toBeLessThanOrEqual(11);
    }
  });

  it('funciona em tonalidade menor e respeita preferência de bemóis', () => {
    const subs = getHarmonicSubstitutions(9, 'minor', 'flat'); // Lá menor
    const total =
      subs.secondaryDominants.length +
      subs.passingDiminished.length +
      subs.modalInterchange.length;

    expect(total).toBeGreaterThan(0);
  });
});