import { describe, it, expect } from 'vitest';
import { getHarmonicSubstitutions } from '../src/domains/composition/harmonic-substitutions.js';

describe('substituições harmônicas (8.4)', () => {
  it('gera dominantes secundários, diminutos e empréstimo modal em Dó maior', () => {
    const subs = getHarmonicSubstitutions(0, 'major', 'sharp');

    expect(subs.secondaryDominants.map(c => c.name)).toContain('A7'); // V7/ii
    expect(subs.secondaryDominants.map(c => c.name)).toContain('D7'); // V7/V
    expect(subs.passingDiminished.map(c => c.root)).toContain(1);     // C#dim
    expect(subs.modalInterchange.map(c => c.name)).toContain('Fm');   // iv
  });

  it('gera substituições adequadas para tom menor (Lá menor)', () => {
    const subs = getHarmonicSubstitutions(9, 'minor', 'sharp');

    expect(subs.secondaryDominants.map(c => c.name)).toContain('E7'); // V7/i
    expect(subs.modalInterchange.map(c => c.label || c.degree)).toContain('IV');
    expect(subs.passingDiminished).toHaveLength(0);
  });
});