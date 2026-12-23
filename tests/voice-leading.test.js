import { describe, it, expect } from 'vitest';
import {
  buildChordMidi,
  pickBestVoiceLeading,
  applyVoiceLeadingToProgression
} from '../src/domains/composition/voice-leading.js';

describe('voice leading automático (8.2)', () => {
  it('mantém a posição fundamental quando não há acorde anterior', () => {
    const res = pickBestVoiceLeading([], 0, 'maj', 60);
    expect(res.inversion).toBe(0);
    expect(res.distance).toBe(0);
    expect(res.midis.length).toBeGreaterThanOrEqual(3);
  });

  it('reduz o salto entre C e G escolhendo inversão mais próxima', () => {
    const cRoot = buildChordMidi(0, 'maj', 0, 60); // C major
    const gRoot = buildChordMidi(7, 'maj', 0, 60); // G major fundamental
    const bestG = pickBestVoiceLeading(cRoot, 7, 'maj', 60);

    const naiveDistance = gRoot.reduce(
      (sum, n) => sum + Math.min(...cRoot.map(p => Math.abs(n - p))),
      0
    );

    expect(bestG.distance).toBeLessThanOrEqual(naiveDistance);
  });

  it('encadeia progressão inteira preservando os dados dos acordes', () => {
    const prog = [
      { root: 0, quality: 'maj', name: 'C', degree: 'I' },
      { root: 7, quality: 'maj', name: 'G', degree: 'V' },
      { root: 9, quality: 'min', name: 'Am', degree: 'vi' },
      { root: 5, quality: 'maj', name: 'F', degree: 'IV' }
    ];

    const voiced = applyVoiceLeadingToProgression(prog, 60);
    expect(voiced).toHaveLength(4);
    voiced.forEach((item, i) => {
      expect(item.name).toBe(prog[i].name);
      expect(Number.isInteger(item.inversion)).toBe(true);
      expect(item.midis.length).toBeGreaterThanOrEqual(3);
    });
  });
});