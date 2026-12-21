import { TICKS_PER_BEAT } from '../core/audio/scheduler.js';

export const BASS_STRINGS = [
  { name: 'G', midi: 43, thick: 1.4 },
  { name: 'D', midi: 38, thick: 1.9 },
  { name: 'A', midi: 33, thick: 2.4 },
  { name: 'E', midi: 28, thick: 3.0 },
  { name: 'B', midi: 23, thick: 3.7 }
];

export const MAX_BASS_FRET = 15;

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const ROMAN = { I: 0, i: 0, ii: 2, II: 2, iii: 4, III: 4, iv: 5, IV: 5, v: 7, V: 7, VI: 9, vi: 9, VII: 11, vii: 11 };

const clampMidi = m => { while (m < 23) m += 12; while (m > 58) m -= 12; return m; };
const midiName = m => NAMES[((m % 12) + 12) % 12];
const ivLabel = (m, r) => ({
  0: '1', 1: 'b2', 2: '2', 3: 'b3', 4: '3', 5: '4',
  6: 'b5', 7: '5', 8: '#5', 9: '6', 10: 'b7', 11: '7'
})[((m - r) % 12 + 12) % 12] || '1';

function locateMidi(midi, prevPos = null, prefStr = null) {
  const m = clampMidi(midi);
  const opts = [];
  BASS_STRINGS.forEach((s, i) => {
    const f = m - s.midi;
    if (f >= 0 && f <= MAX_BASS_FRET) opts.push({ string: i + 1, fret: f, pitchMidi: m });
  });
  if (!opts.length) return { string: 4, fret: 0, pitchMidi: 28 };
  opts.sort((a, b) => {
    const sc = p =>
      p.fret * 0.25 +
      (prefStr ? Math.abs(p.string - prefStr) * 3 : 0) +
      (prevPos ? Math.abs(p.fret - prevPos.fret) * 1.4 + Math.abs(p.string - prevPos.string) * 1.8 : 0);
    return sc(a) - sc(b);
  });
  return opts[0];
}

export function buildProgression({ key = 0, quality = 'major', progressionId = 'I-V-vi-IV', customChords = null }) {
  if (Array.isArray(customChords) && customChords.length) {
    return customChords.map((c, i) => ({
      measure: i + 1,
      beat: 1,
      root: c.root,
      type: c.quality === 'min' ? 'minor' : c.quality === 'dim' ? 'diminished' : c.quality === '7' ? 'dominant' : 'major',
      symbol: c.name || NAMES[c.root],
      roman: c.degree || String(i + 1)
    }));
  }

  return progressionId.split('-').map((roman, i) => {
    const degree = ROMAN[roman] ?? 0;
    const cRoot = (key + degree) % 12;
    let type = 'major';
    if (quality === 'dominant') type = 'dominant';
    else if (quality === 'minor') type = ({ 0: 'minor', 2: 'diminished', 4: 'major', 5: 'minor', 7: 'minor', 9: 'major', 11: 'major' })[degree] || 'minor';
    else type = ({ 0: 'major', 2: 'minor', 4: 'minor', 5: 'major', 7: 'dominant', 9: 'minor', 11: 'diminished' })[degree] || 'major';

    const symbol = NAMES[cRoot] + ({ major: '', minor: 'm', dominant: '7', diminished: '°' }[type] || '');
    return { measure: i + 1, beat: 1, root: cRoot, type, symbol, degree, roman };
  });
}

export function validateBassPattern(pattern, beatsPerBar, ticksPerBar) {
  const ids = new Set();
  const errors = [];

  for (const ev of pattern.notes) {
    if (ids.has(ev.id)) errors.push(`ID duplicado: ${ev.id}`);
    ids.add(ev.id);

    if (!Number.isInteger(ev.measure) || ev.measure < 1 || ev.measure > pattern.measures) {
      errors.push(`Compasso inválido no evento ${ev.id}`);
    }
    if (!Number.isFinite(ev.beat) || ev.beat < 1 || ev.beat >= beatsPerBar + 1 - 0.001) {
      errors.push(`Tempo fora do compasso no evento ${ev.id}`);
    }
    if (!Number.isInteger(ev.tick) || ev.tick < 0 || ev.tick >= ticksPerBar) {
      errors.push(`Tick inválido no evento ${ev.id}`);
    }
    if (!Number.isInteger(ev.string) || ev.string < 1 || ev.string > 5 || !Number.isInteger(ev.fret) || ev.fret < 0 || ev.fret > MAX_BASS_FRET) {
      errors.push(`Posição inválida no evento ${ev.id}`);
    }
    const openMidi = BASS_STRINGS[ev.string - 1]?.midi;
    if (ev.pitchMidi < 23 || openMidi == null || openMidi + ev.fret !== ev.pitchMidi) {
      errors.push(`Pitch/corda/casa inconsistentes no evento ${ev.id}`);
    }
    if (!Number.isFinite(ev.duration) || ev.duration <= 0 || ev.beat + ev.duration > beatsPerBar + 1 + 0.001) {
      errors.push(`Duração ultrapassa o compasso no evento ${ev.id}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

export function generateBassPattern({
  module = 'fifths_octaves',
  key = 0,
  quality = 'major',
  progressionId = 'I-V-vi-IV',
  customChords = null,
  substyle = 'default',
  level = 'intermediate',
  timeSignature = '4/4',
  transpose = 0,
  variation = 0
} = {}) {
  const beatsPerBar = timeSignature === '6/8' ? 3 : timeSignature === '12/8' ? 6 : 4;
  const ticksPerBar = TICKS_PER_BEAT * beatsPerBar;
  const pulseTicks = timeSignature === '4/4' ? TICKS_PER_BEAT : TICKS_PER_BEAT * 1.5;
  const meterScale = beatsPerBar / 4;

  const transposeBy = ((Math.trunc(Number(transpose) || 0) % 12) + 12) % 12;
  const chords = buildProgression({ key, quality, progressionId, customChords }).map(chord => {
    if (!transposeBy) return chord;
    const root = (chord.root + transposeBy) % 12;
    const suffix = { major: '', minor: 'm', dominant: '7', diminished: '°' }[chord.type] || '';
    return { ...chord, root, symbol: `${NAMES[root]}${suffix}` };
  });
  const notes = [];
  let prev = null;
  let idSeq = 1;

  const push = (m, b, dur, midi, cRoot, tech = 'normal', role = null, prefStr = null) => {
    if (m < 1 || m > chords.length) return;
    const cm = clampMidi(midi);
    const iv = ((cm - cRoot) % 12 + 12) % 12;
    const pos = locateMidi(cm, prev, prefStr);
    const ev = {
      id: `b-${idSeq++}-${variation}`,
      measure: m,
      beat: b,
      duration: dur,
      tick: 0,
      string: pos.string,
      fret: pos.fret,
      pitchMidi: pos.pitchMidi,
      noteName: midiName(pos.pitchMidi),
      interval: tech === 'ghost' ? 'x' : ivLabel(pos.pitchMidi, cRoot),
      technique: tech,
      role: role || (tech === 'ghost' ? 'ghost' : iv === 0 ? 'root' : 'chord'),
      finger: tech === 'ghost' || pos.fret === 0 ? 0 : Math.max(1, Math.min(4, pos.fret - (prev ? Math.max(0, prev.fret - 1) : 0) + 1))
    };
    notes.push(ev);
    if (tech !== 'ghost') prev = ev;
  };

  chords.forEach((ch, idx) => {
    const m = ch.measure;
    const nextCh = chords[(idx + 1) % chords.length];
    const base = 24 + ch.root;
    const nextBase = 24 + nextCh.root;
    const third = ch.type === 'minor' || ch.type === 'diminished' ? 3 : 4;
    const isLast = idx === chords.length - 1;

    if (module === 'fifths_octaves') {
      if (level === 'beginner') {
        push(m, 1, 1.5, base, ch.root, 'normal', 'root', 4);
        push(m, 3, 1.5, base + 7, ch.root, 'normal', 'chord');
      } else if (level === 'intermediate') {
        push(m, 1, 1, base, ch.root, 'normal', 'root', 4);
        push(m, 2, 1, base + 7, ch.root, 'normal', 'chord');
        push(m, 3, 1, base + 12, ch.root, 'normal', 'root', 2);
        push(m, 4, 1, base - 5, ch.root, 'normal', 'chord', 5);
      } else {
        [0, 7, 12, 7, 0, -5, 12, 7].forEach((iv, i) =>
          push(m, 1 + i * 0.5, 0.5, base + iv, ch.root, i % 4 === 2 ? 'hammer' : 'normal', iv % 12 === 0 ? 'root' : 'chord')
        );
      }
    } else if (module === 'triads_arpeggios') {
      const arp = ch.type === 'minor' ? [0, 3, 7, 10] : ch.type === 'diminished' ? [0, 3, 6, 9] : ch.type === 'dominant' ? [0, 4, 7, 10] : [0, 4, 7, 11];
      if (level === 'beginner') [0, third, 7, third].forEach((iv, i) => push(m, 1 + i, 0.9, base + iv, ch.root, 'normal', iv === 0 ? 'root' : 'chord', 4));
      else if (level === 'intermediate') (variation % 2 ? arp : [arp[0], arp[2], arp[1], arp[3]]).forEach((iv, i) => push(m, 1 + i, 0.9, base + iv, ch.root, 'normal', iv === 0 ? 'root' : 'chord'));
      else [arp[0], arp[1], arp[2], arp[3], 12, arp[2], arp[1], arp[0]].forEach((iv, i) => push(m, 1 + i * 0.5, 0.5, base + iv, ch.root, i === 4 ? 'slide' : 'normal', iv % 12 === 0 ? 'root' : 'chord'));
    } else if (module === 'chromatic') {
      push(m, 1, 1.5, base, ch.root, 'normal', 'root', 4);
      push(m, 2.5, 0.5, base + 7, ch.root, 'normal', 'chord');
      const dir = (idx + variation) % 2 ? -1 : 1;
      if (level === 'beginner') push(m, 4, 0.9, clampMidi(nextBase + dir), ch.root, 'normal', 'chromatic');
      else {
        push(m, 3, 0.5, base + third, ch.root, 'normal', 'chord');
        push(m, 3.5, 0.5, base + 7, ch.root, 'normal', 'chord');
        push(m, 4, 0.5, clampMidi(nextBase + dir * 2), ch.root, 'normal', 'chromatic');
        push(m, 4.5, 0.5, clampMidi(nextBase + dir), ch.root, 'hammer', 'chromatic');
      }
    } else if (module === 'fills') {
      push(m, 1, 1.5, base, ch.root, 'normal', 'root', 4);
      push(m, 2.5, 0.5, base + 7, ch.root, 'normal', 'chord');
      if (isLast || level === 'advanced') {
        const pent = ch.type === 'minor' ? [12, 10, 7, 5, 3, 0] : [12, 9, 7, 4, 2, 0];
        const fill = level === 'beginner' ? [7, 4, 2, 0] : pent;
        const start = level === 'beginner' ? 3 : 2.5;
        fill.forEach((iv, i) => push(m, Math.min(4.75, Math.round((start + i * 0.5) * 4) / 4), 0.45, clampMidi(base + iv), ch.root, i === 2 ? 'pull' : 'normal', iv % 12 === 0 ? 'root' : 'scale', iv === 0 ? 5 : null));
      } else {
        push(m, 3, 1, base + 12, ch.root, 'normal', 'root');
        push(m, 4, 1, base + 7, ch.root, 'normal', 'chord');
      }
    } else if (module === 'pop_rock_gospel') {
      if (substyle === 'rock') {
        const st = level === 'beginner' ? 4 : 8;
        const inc = 4 / st;
        for (let i = 0; i < st; i++) push(m, 1 + i * inc, inc * 0.9, i === st - 1 ? base + 7 : base, ch.root, 'normal', i === st - 1 ? 'chord' : 'root', 4);
      } else if (substyle === 'worship') {
        push(m, 1, 2, clampMidi(base - 12), ch.root, 'normal', 'root', 5);
        push(m, 3, 1, base, ch.root, 'normal', 'root', 4);
        push(m, 4, 1, base + 7, ch.root, 'normal', 'chord');
      } else if (substyle === 'black_gospel') {
        push(m, 1, 0.5, base, ch.root, 'normal', 'root', 4);
        push(m, 1.5, 0.25, base, ch.root, 'ghost', 'ghost');
        push(m, 2, 0.5, base + 3, ch.root, 'hammer', 'scale');
        push(m, 2.5, 0.5, base + 5, ch.root, 'normal', 'scale');
        push(m, 3, 0.5, base + 6, ch.root, 'slide', 'chromatic');
        push(m, 3.5, 0.5, base + 7, ch.root, 'normal', 'chord');
        push(m, 4, 0.5, base + 10, ch.root, 'normal', 'chord');
        push(m, 4.5, 0.5, base + 12, ch.root, 'normal', 'root');
      } else {
        push(m, 1, 2, base, ch.root, 'normal', 'root', idx % 2 ? 5 : 4);
        push(m, 3, 1, base + 7, ch.root, 'normal', 'chord');
        push(m, 4.5, 0.5, base, ch.root, 'normal', 'root');
      }
    } else if (module === 'funk_soul_blues') {
      if (substyle === 'soul') {
        push(m, 1, 1.25, base, ch.root, 'normal', 'root', 4);
        push(m, 2.5, 0.5, base + 9, ch.root, 'slide', 'scale');
        push(m, 3, 1, base + 10, ch.root, 'normal', 'chord');
        push(m, 4.25, 0.5, base + 7, ch.root, 'pull', 'chord');
      } else if (substyle === 'blues') {
        [0, 4, 7, 9, 10, 9, 7, 4].forEach((iv, i) => push(m, 1 + Math.floor(i / 2) + (i % 2) * (2 / 3), 0.58, base + iv, ch.root, 'normal', iv === 0 ? 'root' : 'chord', 4));
      } else {
        push(m, 1, 0.5, base, ch.root, 'slap', 'root', 4);
        push(m, 1.5, 0.25, base, ch.root, 'ghost', 'ghost');
        push(m, 2, 0.5, base + 12, ch.root, 'pop', 'root');
        push(m, 2.5, 0.25, base, ch.root, 'ghost', 'ghost');
        push(m, 3, 0.5, base + 10, ch.root, 'slap', 'chord');
        push(m, 3.75, 0.25, base, ch.root, 'ghost', 'ghost');
        push(m, 4, 0.5, base + 12, ch.root, 'pop', 'root');
        push(m, 4.5, 0.5, clampMidi(base - 2), ch.root, 'hammer', 'scale');
      }
    } else if (module === 'phrase_endings') {
      if (!isLast) {
        push(m, 1, 1.5, base, ch.root, 'normal', 'root', 4);
        push(m, 3, 1, base + 7, ch.root, 'normal', 'chord');
        push(m, 4, 1, base + third, ch.root, 'normal', 'chord');
      } else {
        push(m, 1, 0.5, base + 7, ch.root, 'normal', 'chord');
        push(m, 1.5, 0.5, base + 5, ch.root, 'normal', 'scale');
        push(m, 2, 0.5, base + third, ch.root, 'normal', 'chord');
        push(m, 2.5, 0.5, base + 2, ch.root, 'normal', 'scale');
        push(m, 3, 2, clampMidi(base - 12), ch.root, 'vibrato', 'root', 5);
      }
    } else if (module === 'custom_progression') {
      const fifth = ch.type === 'diminished' ? 6 : 7;
      const approach = clampMidi(nextBase + (variation % 2 ? 1 : -1));
      push(m, 1, 1, base, ch.root, 'normal', 'root', 4);
      push(m, 2, 1, base + third, ch.root, 'normal', 'chord');
      push(m, 3, 1, base + fifth, ch.root, 'normal', 'chord');
      push(m, 4, 1, approach, ch.root, 'normal', 'chromatic');
    }
  });

  // Escalonamento para o compasso selecionado + cálculo de tick canônico
  notes.forEach(ev => {
    ev.beat = 1 + (ev.beat - 1) * meterScale;
    ev.duration = Math.min(ev.duration * meterScale, Math.max(0.05, beatsPerBar + 1 - ev.beat));
    ev.tick = Math.max(0, Math.min(ticksPerBar - 1, Math.round((ev.beat - 1) * TICKS_PER_BEAT)));
  });

  notes.sort((a, b) => a.measure - b.measure || a.beat - b.beat || a.string - b.string || a.id.localeCompare(b.id));

  const pattern = { chords, notes, measures: chords.length, beatsPerBar, ticksPerBar, pulseTicks };
  pattern.validation = validateBassPattern(pattern, beatsPerBar, ticksPerBar);
  return pattern;
}