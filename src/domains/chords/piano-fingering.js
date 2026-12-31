/**
 * Sugere dedilhado de piano para acordes em posição fundamental e inversões.
 * @param {number} noteCount - Quantidade de notas do acorde/voicing.
 * @param {object} [options]
 * @param {number} [options.inversion=0] - 0 = fundamental, 1 = 1ª, 2 = 2ª, 3 = 3ª.
 * @param {'rh'|'lh'|'both'} [options.hand='rh'] - rh (mão direita), lh (mão esquerda), both (ambas).
 * @returns {{ hand: string, inversion: number, fingers: number[], rh?: number[], lh?: number[], label: string }}
 */
export function suggestPianoFingering(noteCount, { inversion = 0, hand = 'rh' } = {}) {
  const count = Math.max(0, Number(noteCount) || 0);
  if (!count) {
    return { hand, inversion: 0, fingers: [], label: '—' };
  }

  const safeInv = count > 0 ? ((Number(inversion) || 0) % count + count) % count : 0;

  // Tríades (3 notas)
  const TRIAD_RH = [
    [1, 3, 5], // Fundamental
    [1, 2, 5], // 1ª inversão
    [1, 3, 5]  // 2ª inversão
  ];
  const TRIAD_LH = [
    [5, 3, 1], // Fundamental
    [5, 3, 1], // 1ª inversão
    [5, 2, 1]  // 2ª inversão
  ];

  // Tétrades (4 notas)
  const TETRAD_RH = [
    [1, 2, 3, 5], // Fundamental
    [1, 2, 4, 5], // 1ª inversão
    [1, 2, 3, 5], // 2ª inversão
    [1, 2, 3, 5]  // 3ª inversão
  ];
  const TETRAD_LH = [
    [5, 3, 2, 1], // Fundamental
    [5, 3, 2, 1], // 1ª inversão
    [5, 3, 2, 1], // 2ª inversão
    [5, 4, 2, 1]  // 3ª inversão
  ];

  const fallbackRh = n => {
    if (n === 1) return [1];
    if (n === 2) return [1, 3];
    if (n === 3) return TRIAD_RH[safeInv] || [1, 3, 5];
    if (n === 4) return TETRAD_RH[safeInv] || [1, 2, 3, 5];
    return [1, 2, 3, 4, 5].slice(0, n).concat(Array(Math.max(0, n - 5)).fill(5));
  };

  const fallbackLh = n => {
    if (n === 1) return [5];
    if (n === 2) return [5, 3];
    if (n === 3) return TRIAD_LH[safeInv] || [5, 3, 1];
    if (n === 4) return TETRAD_LH[safeInv] || [5, 3, 2, 1];
    return [5, 4, 3, 2, 1].slice(0, n).concat(Array(Math.max(0, n - 5)).fill(1));
  };

  if (hand === 'both') {
    // ME toca o baixo (1–2 notas) e MD o restante do acorde
    const lh = count >= 2 ? [5, 1] : [5];
    const rh = fallbackRh(count);
    const invNames = ['fundamental', '1ª inversão', '2ª inversão', '3ª inversão'];
    return {
      hand: 'both',
      inversion: safeInv,
      fingers: rh,
      lh,
      rh,
      label: `ME: ${lh.join('–')} (R/5) · MD (${invNames[safeInv] || `${safeInv}ª inv.`}): ${rh.join('–')}`
    };
  }

  const isLh = hand === 'lh';
  const fingers = isLh ? fallbackLh(count) : fallbackRh(count);
  const invNames = ['fundamental', '1ª inversão', '2ª inversão', '3ª inversão'];
  const handName = isLh ? 'ME' : 'MD';

  return {
    hand: isLh ? 'lh' : 'rh',
    inversion: safeInv,
    fingers,
    label: `${handName} · ${invNames[safeInv] || `${safeInv}ª inv.`}: ${fingers.join(' – ')}`
  };
}