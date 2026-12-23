import { getScaleNotes, getChordPcs } from '../../core/music-theory.js';

export function getChordAtBar(progression, bar, useProgression = true) {
  if (!useProgression || !Array.isArray(progression) || !progression.length) return null;
  return progression[bar % progression.length];
}

export function generateMelody({
  key,
  mode,
  progression = [],
  useProgression = true,
  bars = 4,
  density = 4,
  octave = 4,
  rng = Math.random
}) {
  const scaleNotes = getScaleNotes(key, mode);
  if (!scaleNotes.length) return [];

  const safeBars = Math.max(1, Number(bars) || 4);
  const safeSteps = Math.max(1, Number(density) || 4);
  const safeOctave = Number(octave) || 4;
  const total = safeBars * safeSteps;
  const baseOut = [];
  let last = scaleNotes[0].pc;

  for (let i = 0; i < total; i++) {
    const bar = Math.floor(i / safeSteps);
    const ch = getChordAtBar(progression, bar, useProgression);
    let cand = scaleNotes.map(n => n.pc);

    if (ch) {
      const tones = getChordPcs(ch.root, ch.quality);
      const chordTones = cand.filter(n => tones.includes(n));
      if (chordTones.length && i % safeSteps === 0) cand = chordTones;
    }

    const near = cand.filter(n => Math.min((n - last + 12) % 12, (last - n + 12) % 12) <= 5);
    if (near.length) cand = near;

    const pick = i === 0 ? scaleNotes[0].pc : cand[Math.floor(rng() * cand.length)];
    baseOut.push({
      pitch: pick + safeOctave * 12,
      bar,
      beat: (i % safeSteps) * (4 / safeSteps),
      duration: 4 / safeSteps
    });
    last = pick;
  }

  return baseOut;
}

export function getHarmonicSuggestions({ key, mode, progression = [], useProgression = true, bar = 0 }) {
  const ch = getChordAtBar(progression, bar, useProgression) || {
    root: key,
    quality: mode === 'minor' ? 'min' : 'maj'
  };
  const chordTones = getChordPcs(ch.root, ch.quality);
  const scalePcs = getScaleNotes(key, mode).map(n => n.pc);
  const recommendedPcs = [...new Set([...chordTones, ...scalePcs])];

  const phrases = [
    [chordTones[0], chordTones[1 % chordTones.length], chordTones[2 % chordTones.length], chordTones[0]],
    [chordTones[2 % chordTones.length], chordTones[1 % chordTones.length], chordTones[0], chordTones[1 % chordTones.length]]
  ];

  return { chord: ch, chordTones, scalePcs, recommendedPcs, phrases };
}