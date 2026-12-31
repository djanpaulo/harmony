import { TICKS_PER_BEAT } from '../core/audio/scheduler.js';
import {
  INSTRUMENTS,
  getBassInstrumentId,
  getStringsHighToLow
} from '../core/instruments.js';

export const BASS_STRINGS_5 = getStringsHighToLow('bass5');
export const BASS_STRINGS_4 = getStringsHighToLow('bass4');
export const BASS_STRINGS = BASS_STRINGS_5;

export function getBassStrings(stringCount = 5) {
  return getStringsHighToLow(getBassInstrumentId(stringCount));
}

export const MAX_BASS_FRET = INSTRUMENTS.bass5.maxFret;

export const BASS_REAL_SHAPES = Object.freeze([
  Object.freeze({ id: 'r_5', label: 'R + 5 (Tônica e Quinta)' }),
  Object.freeze({ id: 'r_10', label: 'R + 10 (Tônica e Décima)' }),
  Object.freeze({ id: 'r_5_10', label: 'R + 5 + 10 (Shell aberto)' }),
  Object.freeze({ id: 'r_7_10', label: 'R + 7 + 10 (Voicing Jazz/Neo-Soul)' })
]);

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const ROMAN = { I: 0, i: 0, ii: 2, II: 2, iii: 4, III: 4, iv: 5, IV: 5, v: 7, V: 7, VI: 9, vi: 9, VII: 11, vii: 11 };

const clampMidiFor = (m, minMidi = INSTRUMENTS.bass5.minMidi, maxMidi = INSTRUMENTS.bass5.maxMidi) => {
  while (m < minMidi) m += 12;
  while (m > maxMidi) m -= 12;
  return m;
};
const midiName = m => NAMES[((m % 12) + 12) % 12];
const ivLabel = (m, r) => ({
  0: '1', 1: 'b2', 2: '2', 3: 'b3', 4: '3', 5: '4',
  6: 'b5', 7: '5', 8: '#5', 9: '6', 10: 'b7', 11: '7'
})[((m - r) % 12 + 12) % 12] || '1';

function locateMidi(midi, prevPos = null, prefStr = null, strings = BASS_STRINGS_5) {
  const minMidi = strings[strings.length - 1].midi;
  const maxStr = strings.length;
  const m = clampMidiFor(midi, minMidi);
  const safePref = prefStr ? Math.min(prefStr, maxStr) : null;
  const opts = [];

  strings.forEach((s, i) => {
    const f = m - s.midi;
    if (f >= 0 && f <= MAX_BASS_FRET) opts.push({ string: i + 1, fret: f, pitchMidi: m });
  });

  if (!opts.length) return { string: maxStr, fret: 0, pitchMidi: minMidi };

  opts.sort((a, b) => {
    const sc = p =>
      p.fret * 0.25 +
      (safePref ? Math.abs(p.string - safePref) * 3 : 0) +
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

export function validateBassPattern(pattern, beatsPerBar, ticksPerBar, stringCount = pattern.stringCount || 5) {
  const strings = getBassStrings(stringCount);
  const maxStr = strings.length;
  const minMidi = strings[maxStr - 1].midi;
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
    if (!Number.isInteger(ev.string) || ev.string < 1 || ev.string > maxStr || !Number.isInteger(ev.fret) || ev.fret < 0 || ev.fret > MAX_BASS_FRET) {
      errors.push(`Posição inválida no evento ${ev.id}`);
    }
    const openMidi = strings[ev.string - 1]?.midi;
    if (ev.pitchMidi < minMidi || openMidi == null || openMidi + ev.fret !== ev.pitchMidi) {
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
  variation = 0,
  stringCount = 5
} = {}) {
  const strings = getBassStrings(stringCount);
  const effectiveStringCount = strings.length;
  const minMidi = strings[effectiveStringCount - 1].midi;
  const clampMidi = m => clampMidiFor(m, minMidi);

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
    const pos = locateMidi(cm, prev, prefStr, strings);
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
    const fifth = ch.type === 'diminished' ? 6 : 7;
    const seventh = ch.type === 'minor' || ch.type === 'dominant' ? 10 : ch.type === 'diminished' ? 9 : 11;
    const tenth = 12 + third;
    const isLast = idx === chords.length - 1;

    if (module === 'fifths_octaves') {
      if (level === 'beginner') {
        push(m, 1, 1.5, base, ch.root, 'normal', 'root', 4);
        push(m, 3, 1.5, base + 7, ch.root, 'normal', 'chord');
      } else if (level === 'intermediate') {
        push(m, 1, 1, base, ch.root, 'normal', 'root', 4);
        push(m, 2, 1, base + 7, ch.root, 'normal', 'chord');
        push(m, 3, 1, base + 12, ch.root, 'normal', 'root', 2);
        push(m, 4, 1, base - 5, ch.root, 'normal', 'chord', effectiveStringCount);
      } else {
        [0, 7, 12, 7, 0, -5, 12, 7].forEach((iv, i) =>
          push(m, 1 + i * 0.5, 0.5, base + iv, ch.root, i % 4 === 2 ? 'hammer' : 'normal', iv % 12 === 0 ? 'root' : 'chord')
        );
      }
    } else if (module === 'real_shapes') {
      // Formas reais de contrabaixo (EX-07 - ScaleSpace): R+5, R+10, R+5+10, R+7+10
      const shapeId = BASS_REAL_SHAPES.some(s => s.id === substyle) ? substyle : 'r_5';
      const intervalsByShape = {
        r_5: [0, fifth],
        r_10: [0, tenth],
        r_5_10: [0, fifth, tenth],
        r_7_10: [0, seventh, tenth]
      };
      const shape = intervalsByShape[shapeId];

      // Em baixo 4C, prefere corda E (4) quando a nota couber; em 5C, permite B (5) para fundamentais graves
      const rootStrPref = effectiveStringCount === 5 && base < 28 ? 5 : 4;
      const topStrPref = 1;

      if (level === 'beginner') {
        const step = 4 / shape.length;
        shape.forEach((iv, i) => {
          push(m, 1 + i * step, step * 0.9, base + iv, ch.root, 'normal', iv === 0 ? 'root' : 'chord', i === 0 ? rootStrPref : i === shape.length - 1 ? topStrPref : null);
        });
      } else if (level === 'intermediate') {
        if (shape.length === 2) {
          push(m, 1, 1.5, base + shape[0], ch.root, 'normal', 'root', rootStrPref);
          push(m, 2.5, 0.5, base + shape[1], ch.root, 'normal', 'chord', topStrPref);
          push(m, 3, 1, base + shape[0], ch.root, 'normal', 'root', rootStrPref);
          push(m, 4, 1, base + shape[1], ch.root, 'normal', 'chord', topStrPref);
        } else {
          push(m, 1, 1, base + shape[0], ch.root, 'normal', 'root', rootStrPref);
          push(m, 2, 1, base + shape[1], ch.root, 'normal', 'chord', 2);
          push(m, 3, 1, base + shape[2], ch.root, 'normal', 'chord', topStrPref);
          push(m, 4, 1, base + shape[1], ch.root, 'normal', 'chord', 2);
        }
      } else {
        const seq = shape.length === 2
          ? [shape[0], shape[1], shape[0], shape[1], shape[0], shape[1], shape[1], shape[0]]
          : [shape[0], shape[1], shape[2], shape[1], shape[0], shape[2], shape[1], shape[2]];
        seq.forEach((iv, i) => {
          const tech = i === 2 ? 'slide' : i === 6 ? 'hammer' : 'normal';
          push(
            m,
            1 + i * 0.5,
            0.48,
            base + iv,
            ch.root,
            tech,
            iv % 12 === 0 ? 'root' : 'chord',
            iv === 0 ? rootStrPref : iv === tenth ? topStrPref : null
          );
        });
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
        fill.forEach((iv, i) => push(m, Math.min(4.75, Math.round((start + i * 0.5) * 4) / 4), 0.45, clampMidi(base + iv), ch.root, i === 2 ? 'pull' : 'normal', iv % 12 === 0 ? 'root' : 'scale', iv === 0 ? effectiveStringCount : null));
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
        push(m, 1, 2, clampMidi(base - 12), ch.root, 'normal', 'root', effectiveStringCount);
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
        push(m, 1, 2, base, ch.root, 'normal', 'root', idx % 2 ? effectiveStringCount : 4);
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
        push(m, 3, 2, clampMidi(base - 12), ch.root, 'vibrato', 'root', effectiveStringCount);
      }
    } else if (module === 'custom_progression') {
      const approach = clampMidi(nextBase + (variation % 2 ? 1 : -1));
      push(m, 1, 1, base, ch.root, 'normal', 'root', 4);
      push(m, 2, 1, base + third, ch.root, 'normal', 'chord');
      push(m, 3, 1, base + fifth, ch.root, 'normal', 'chord');
      push(m, 4, 1, approach, ch.root, 'normal', 'chromatic');
    }
  });

  notes.forEach(ev => {
    ev.beat = 1 + (ev.beat - 1) * meterScale;
    ev.duration = Math.min(ev.duration * meterScale, Math.max(0.05, beatsPerBar + 1 - ev.beat));
    ev.tick = Math.max(0, Math.min(ticksPerBar - 1, Math.round((ev.beat - 1) * TICKS_PER_BEAT)));
  });

  notes.sort((a, b) => a.measure - b.measure || a.beat - b.beat || a.string - b.string || a.id.localeCompare(b.id));

  const pattern = {
    chords,
    notes,
    measures: chords.length,
    beatsPerBar,
    ticksPerBar,
    pulseTicks,
    stringCount: effectiveStringCount
  };
  pattern.validation = validateBassPattern(pattern, beatsPerBar, ticksPerBar, effectiveStringCount);
  return pattern;
}