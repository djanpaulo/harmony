import { CHORD_QUALITIES, getChordVoicingOffsets, pc } from '../../core/music-theory.js';

/**
 * Converte fundamental, qualidade e inversão em uma lista ordenada de notas MIDI
 * centrada próximo a `centerOctave` (padrão: C4 = 60).
 */
export function buildChordMidi(root, quality = 'maj', inversion = 0, centerMidi = 60) {
  const offsets = getChordVoicingOffsets(quality, inversion);
  const raw = offsets.map(semi => {
    const pitchClass = pc(root, semi);
    return Math.floor(centerMidi / 12) * 12 + pitchClass;
  });

  // Mantém as notas em ordem ascendente e próximas do centro
  const voicing = [];
  for (let i = 0; i < raw.length; i++) {
    let m = raw[i];
    if (i > 0) {
      while (m <= voicing[i - 1]) m += 12;
    }
    voicing.push(m);
  }

  // Reajusta a oitava inteira para ficar o mais perto possível de centerMidi
  const avg = voicing.reduce((sum, n) => sum + n, 0) / voicing.length;
  const shift = Math.round((centerMidi - avg) / 12) * 12;
  return voicing.map(n => n + shift);
}

/**
 * Calcula a menor distância em semitons entre dois voicings (voice leading cost).
 */
export function voiceLeadingDistance(prevMidis = [], nextMidis = []) {
  if (!prevMidis.length || !nextMidis.length) return 0;

  let total = 0;
  for (const n of nextMidis) {
    let best = Infinity;
    for (const p of prevMidis) {
      const d = Math.abs(n - p);
      if (d < best) best = d;
    }
    total += best;
  }
  return total;
}

/**
 * Escolhe a inversão e oitava que minimizam o salto em semitons em relação ao acorde anterior.
 */
export function pickBestVoiceLeading(prevMidis, root, quality = 'maj', centerMidi = 60) {
  const qInfo = CHORD_QUALITIES[quality] || CHORD_QUALITIES.maj;
  const maxInversions = qInfo.i ? qInfo.i.length : 3;

  if (!Array.isArray(prevMidis) || !prevMidis.length) {
    const midis = buildChordMidi(root, quality, 0, centerMidi);
    return { inversion: 0, midis, distance: 0 };
  }

  let best = null;
  for (let inv = 0; inv < maxInversions; inv++) {
    const midis = buildChordMidi(root, quality, inv, centerMidi);
    const distance = voiceLeadingDistance(prevMidis, midis);
    if (!best || distance < best.distance) {
      best = { inversion: inv, midis, distance };
    }
  }
  return best;
}

/**
 * Aplica voice leading sequencial em toda uma progressão.
 * Retorna array de { root, quality, name, degree, inversion, midis, distance }.
 */
export function applyVoiceLeadingToProgression(progression = [], centerMidi = 60) {
  const result = [];
  let prevMidis = [];

  for (const chord of progression) {
    const best = pickBestVoiceLeading(prevMidis, chord.root, chord.quality, centerMidi);
    result.push({
      ...chord,
      inversion: best.inversion,
      midis: best.midis,
      distance: best.distance
    });
    prevMidis = best.midis;
  }
  return result;
}