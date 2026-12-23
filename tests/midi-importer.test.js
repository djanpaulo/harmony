import { describe, it, expect } from 'vitest';
import { buildMidiFile } from '../src/domains/export/midi-exporter.js';
import { parseMidiFile } from '../src/domains/import/midi-importer.js';

describe('importador MIDI em JS puro (round-trip)', () => {
  it('importa BPM e notas da melodia geradas pelo exportador', () => {
    const exported = buildMidiFile({
      bpm: 118,
      progression: [{ root: 0, quality: 'maj', name: 'C', degree: 'I' }],
      melody: [
        { pitch: 60, bar: 0, beat: 0, duration: 1 },
        { pitch: 64, bar: 0, beat: 1, duration: 0.5 },
        { pitch: 67, bar: 1, beat: 0, duration: 2 }
      ]
    });

    const parsed = parseMidiFile(exported);

    expect(parsed.bpm).toBe(118);
    expect(parsed.melody).toHaveLength(3);
    expect(parsed.melody[0]).toMatchObject({ pitch: 60, bar: 0, beat: 0, duration: 1 });
    expect(parsed.melody[1]).toMatchObject({ pitch: 64, bar: 0, beat: 1, duration: 0.5 });
    expect(parsed.melody[2]).toMatchObject({ pitch: 67, bar: 1, beat: 0, duration: 2 });
  });
});