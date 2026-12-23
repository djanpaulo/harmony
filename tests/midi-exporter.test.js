import { describe, it, expect } from 'vitest';
import { encodeVLQ, buildMidiFile } from '../src/domains/export/midi-exporter.js';

describe('exportador MIDI em JS puro (9.1)', () => {
  it('codifica VLQ corretamente', () => {
    expect(encodeVLQ(0)).toEqual([0x00]);
    expect(encodeVLQ(127)).toEqual([0x7f]);
    expect(encodeVLQ(128)).toEqual([0x81, 0x00]);
    expect(encodeVLQ(480)).toEqual([0x83, 0x60]);
  });

  it('gera cabeçalho MThd válido (SMF Format 1) com tracks de harmonia e melodia', () => {
    const bytes = buildMidiFile({
      bpm: 120,
      progression: [
        { root: 0, quality: 'maj', name: 'C', degree: 'I' },
        { root: 7, quality: 'maj', name: 'G', degree: 'V' }
      ],
      melody: [
        { pitch: 60, bar: 0, beat: 0, duration: 1 },
        { pitch: 64, bar: 0, beat: 1, duration: 1 }
      ]
    });

    // Magic header "MThd"
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd');
    // Format 1
    expect(bytes[9]).toBe(1);
    // 3 tracks: tempo + harmonia + melodia
    expect(bytes[11]).toBe(3);
    // Primeira track começa com "MTrk"
    expect(String.fromCharCode(...bytes.slice(14, 18))).toBe('MTrk');
  });
});