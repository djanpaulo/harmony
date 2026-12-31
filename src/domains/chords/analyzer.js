import { CHORD_QUALITIES, noteName, pc } from '../../core/music-theory.js';

const QUALITY_SUFFIX = {
  maj: '',
  min: 'm',
  dim: '°',
  aug: '+',
  sus2: 'sus2',
  sus4: 'sus4',
  '7': '7',
  maj7: 'maj7',
  min7: 'm7',
  m7b5: 'm7♭5',
  dim7: 'dim7'
};

/**
 * Analisa uma lista de notas MIDI (ou objetos { midi, pc }) e retorna
 * candidatos de acordes ordenados por aderência (exatidão, posição fundamental
 * primeiro, notas no baixo e completude).
 */
export function analyzeChord(inputNotes = [], { accidental = 'sharp' } = {}) {
  if (!Array.isArray(inputNotes) || !inputNotes.length) return [];

  const normalized = inputNotes
    .map(n => {
      if (typeof n === 'number') return { midi: n, pc: pc(n) };
      if (n && Number.isFinite(n.midi)) return { midi: n.midi, pc: Number.isInteger(n.pc) ? pc(n.pc) : pc(n.midi) };
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => a.midi - b.midi);

  if (!normalized.length) return [];

  const bassNote = normalized[0];
  const bassPc = bassNote.pc;
  const uniquePcs = [...new Set(normalized.map(n => n.pc))];

  if (uniquePcs.length < 2) {
    return [{
      root: bassPc,
      quality: 'single',
      symbol: noteName(bassPc, accidental),
      label: 'Nota isolada',
      bassPc,
      isInversion: false,
      notes: uniquePcs.map(p => noteName(p, accidental)),
      intervals: ['1'],
      exact: false,
      score: 100
    }];
  }

  const results = [];

  for (const candidateRoot of uniquePcs) {
    const relativeSet = new Set(uniquePcs.map(p => pc(p - candidateRoot)));

    for (const [quality, info] of Object.entries(CHORD_QUALITIES)) {
      const qIntervals = info.i.map(v => ((v % 12) + 12) % 12);
      const qSet = new Set(qIntervals);

      const matched = [...relativeSet].filter(iv => qSet.has(iv)).length;
      const missing = qIntervals.filter(iv => !relativeSet.has(iv));
      const extra = [...relativeSet].filter(iv => !qSet.has(iv));

      // Ignora candidatos que não cobrem a maior parte do acorde ou têm muitas notas estranhas
      if (matched < 2) continue;
      if (extra.length > 1) continue;
      if (missing.length > 1) continue;

      const exact = missing.length === 0 && extra.length === 0;
      const isInversion = candidateRoot !== bassPc;

      const rootStr = noteName(candidateRoot, accidental);
      const suffix = QUALITY_SUFFIX[quality] ?? quality;
      const bassStr = noteName(bassPc, accidental);
      const symbol = isInversion ? `${rootStr}${suffix}/${bassStr}` : `${rootStr}${suffix}`;

      const intervals = uniquePcs.map(p => {
        const semi = pc(p - candidateRoot);
        const idx = qIntervals.indexOf(semi);
        return idx >= 0 ? (info.degrees[idx] || String(semi)) : `+${semi}`;
      });

      // Score menor = melhor candidato
      let score = 0;
      if (!exact) score += 25 + missing.length * 14 + extra.length * 18;
      if (isInversion) score += 6;
      if (qIntervals.length === 3 && uniquePcs.length === 3) score -= 2;
      if (qIntervals.length === 4 && uniquePcs.length === 4) score -= 3;

      results.push({
        root: candidateRoot,
        quality,
        symbol,
        label: info.label || quality,
        bassPc,
        isInversion,
        notes: uniquePcs.map(p => noteName(p, accidental)),
        intervals,
        exact,
        missingCount: missing.length,
        extraCount: extra.length,
        score
      });
    }
  }

  return results
    .sort((a, b) => a.score - b.score || a.symbol.localeCompare(b.symbol))
    .slice(0, 6);
}