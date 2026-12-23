import { describe, it, expect } from 'vitest';
import { getDiatonicChords } from '../src/core/music-theory.js';
import { getSuggestedNextChords } from '../src/domains/composition/chord-suggestions.js';

describe('sugestão de próximo acorde (8.1)', () => {
  it('sugere a tônica quando a progressão está vazia', () => {
    const diatonic = getDiatonicChords(0, 'major', 'sharp');
    const suggestions = getSuggestedNextChords([], diatonic, 'major');

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].degreeIndex).toBe(0);
    expect(suggestions[0].chord.name).toBe('C');
  });

  it('sugere resolução e cadência de engano após o V grau em tom maior', () => {
    const diatonic = getDiatonicChords(0, 'major', 'sharp');
    const prog = [{ ...diatonic[4], degreeIndex: 4 }]; // G (V)
    const suggestions = getSuggestedNextChords(prog, diatonic, 'major');

    const degrees = suggestions.map(s => s.degreeIndex);
    expect(degrees).toContain(0); // I (C)
    expect(degrees).toContain(5); // vi (Am)
  });

  it('respeita regras de transição em tom menor', () => {
    const diatonic = getDiatonicChords(9, 'minor', 'sharp');
    const prog = [{ ...diatonic[0], degreeIndex: 0 }]; // Am (i)
    const suggestions = getSuggestedNextChords(prog, diatonic, 'minor');

    const degrees = suggestions.map(s => s.degreeIndex);
    expect(degrees).toContain(5); // VI (F)
    expect(degrees).toContain(6); // VII (G)
  });
});