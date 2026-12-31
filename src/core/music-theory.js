export const NOTES_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const NOTES_FLAT  = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

export const CIRCLE_OF_FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
export const RELATIVE_MINORS  = [9, 4, 11, 6, 1, 8, 3, 10, 5, 0, 7, 2];

export const SCALES = {
  major:      [0, 2, 4, 5, 7, 9, 11],
  minor:      [0, 2, 3, 5, 7, 8, 10],
  harmonic:   [0, 2, 3, 5, 7, 8, 11],
  melodic:    [0, 2, 3, 5, 7, 9, 11],
  dorian:     [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  pentMajor:  [0, 2, 4, 7, 9],
  pentMinor:  [0, 3, 5, 7, 10],
  blues:      [0, 3, 5, 6, 7, 10]
};

export const SCALE_FORMULAS = {
  major:      ['1', '2', '3', '4', '5', '6', '7'],
  minor:      ['1', '2', '♭3', '4', '5', '♭6', '♭7'],
  harmonic:   ['1', '2', '♭3', '4', '5', '♭6', '7'],
  melodic:    ['1', '2', '♭3', '4', '5', '6', '7'],
  dorian:     ['1', '2', '♭3', '4', '5', '6', '♭7'],
  mixolydian: ['1', '2', '3', '4', '5', '6', '♭7'],
  pentMajor:  ['1', '2', '3', '5', '6'],
  pentMinor:  ['1', '♭3', '4', '5', '♭7'],
  blues:      ['1', '♭3', '4', '♭5', '5', '♭7']
};

export const CHORD_QUALITIES = {
  maj:   { i: [0, 4, 7],     s: '',     label: 'Maior',           degrees: ['1', '3', '5'] },
  min:   { i: [0, 3, 7],     s: 'm',    label: 'Menor',           degrees: ['1', '♭3', '5'] },
  dim:   { i: [0, 3, 6],     s: '°',    label: 'Diminuto',        degrees: ['1', '♭3', '♭5'] },
  aug:   { i: [0, 4, 8],     s: '+',    label: 'Aumentado',       degrees: ['1', '3', '#5'] },
  sus2:  { i: [0, 2, 7],     s: 'sus2', label: 'Sus2',            degrees: ['1', '2', '5'] },
  sus4:  { i: [0, 5, 7],     s: 'sus4', label: 'Sus4',            degrees: ['1', '4', '5'] },
  7:     { i: [0, 4, 7, 10], s: '7',    label: 'Dominante 7',     degrees: ['1', '3', '5', '♭7'] },
  maj7:  { i: [0, 4, 7, 11], s: 'maj7', label: 'Maior 7',         degrees: ['1', '3', '5', '7'] },
  min7:  { i: [0, 3, 7, 10], s: 'm7',   label: 'Menor 7',         degrees: ['1', '♭3', '5', '♭7'] },
  m7b5:  { i: [0, 3, 6, 10], s: 'ø',    label: 'Meio-diminuto',   degrees: ['1', '♭3', '♭5', '♭7'] },
  dim7:  { i: [0, 3, 6, 9],  s: '°7',   label: 'Diminuto 7',      degrees: ['1', '♭3', '♭5', '♭♭7'] }
};

export const pc = (root, interval = 0) => ((root + interval) % 12 + 12) % 12;

export function noteName(pitchClass, accidental = 'sharp') {
  const table = accidental === 'flat' ? NOTES_FLAT : NOTES_SHARP;
  return table[((pitchClass % 12) + 12) % 12];
}

export function intervalLabel(semi) {
  return ({
    0: '1', 1: '♭2', 2: '2', 3: '♭3', 4: '3', 5: '4',
    6: '♭5', 7: '5', 8: '#5', 9: '6', 10: '♭7', 11: '7'
  })[((semi % 12) + 12) % 12] || '1';
}

export function getScaleNotes(root, mode = 'major') {
  const intervals = SCALES[mode] || SCALES.major;
  const formula = SCALE_FORMULAS[mode] || [];
  return intervals.map((semi, i) => ({
    pc: pc(root, semi),
    degree: i + 1,
    degreeLabel: formula[i] || String(i + 1),
    semi
  }));
}

export function getChordPcs(root, quality = 'maj') {
  return (CHORD_QUALITIES[quality]?.i || CHORD_QUALITIES.maj.i).map(v => pc(root, v));
}

export function chordName(root, quality = 'maj', accidental = 'sharp') {
  return noteName(root, accidental) + (CHORD_QUALITIES[quality]?.s || '');
}

export function getDiatonicChords(root, mode = 'major', accidental = 'sharp') {
  const ints = SCALES[mode] || SCALES.major;
  const n = ints.length;
  const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

  return ints.map((v, i) => {
    const cRoot = pc(root, v);
    let qual = 'maj';

    if (n >= 7) {
      const thirdIv = ((ints[(i + 2) % n] - v) % 12 + 12) % 12;
      const fifthIv = ((ints[(i + 4) % n] - v) % 12 + 12) % 12;
      if (thirdIv === 3 && fifthIv === 6) qual = 'dim';
      else if (thirdIv === 4 && fifthIv === 8) qual = 'aug';
      else if (thirdIv === 3) qual = 'min';
    } else {
      const scaleSet = new Set(ints.map(x => pc(root, x)));
      if (scaleSet.has(pc(cRoot, 3)) && scaleSet.has(pc(cRoot, 6))) qual = 'dim';
      else if (scaleSet.has(pc(cRoot, 3))) qual = 'min';
    }

    const baseRoman = romans[i] || String(i + 1);
    const degree = qual === 'min' ? baseRoman.toLowerCase()
      : qual === 'dim' ? `${baseRoman.toLowerCase()}°`
      : qual === 'aug' ? `${baseRoman}+`
      : baseRoman;

    return { root: cRoot, quality: qual, degree, name: chordName(cRoot, qual, accidental) };
  });
}

export function getChordVoicingOffsets(quality = 'maj', inversion = 0) {
  const intervals = CHORD_QUALITIES[quality]?.i || CHORD_QUALITIES.maj.i;
  const inv = ((inversion % intervals.length) + intervals.length) % intervals.length;
  return intervals.slice(inv).concat(intervals.slice(0, inv).map(n => n + 12));
}
const DEGREE_BY_SEMITONE_MAJOR = {
  0: 0, // I
  2: 1, // ii
  4: 2, // iii
  5: 3, // IV
  7: 4, // V
  9: 5, // vi
  11: 6 // vii°
};

const DEGREE_BY_SEMITONE_MINOR = {
  0: 0, // i
  2: 1, // ii°
  3: 2, // III
  5: 3, // iv
  7: 4, // v / V
  8: 5, // VI
  10: 6, // VII
  11: 6  // vii° (harmônica)
};

function resolveDegreeIndex(chord, key, mode = 'major') {
  if (!chord) return -1;
  if (Number.isInteger(chord.degreeIndex) && chord.degreeIndex >= 0 && chord.degreeIndex <= 6) {
    return chord.degreeIndex;
  }
  const semi = ((Number(chord.root) - Number(key)) % 12 + 12) % 12;
  const isMinorFamily = ['minor', 'harmonic', 'melodic', 'dorian', 'pentMinor', 'blues'].includes(mode);
  const table = isMinorFamily ? DEGREE_BY_SEMITONE_MINOR : DEGREE_BY_SEMITONE_MAJOR;
  return table[semi] ?? -1;
}

export function classifyHarmonicFunction(chord, key = 0, mode = 'major') {
  const degreeIndex = resolveDegreeIndex(chord, key, mode);
  if (degreeIndex < 0) {
    return { code: '—', label: 'Fora do campo', degreeIndex: -1 };
  }

  // Dominantes secundários (ex.: V/ii, V/V) continuam sendo função Dominante
  const degText = String(chord?.degree || '');
  if (degText.includes('/')) {
    return { code: 'D', label: 'Dominante secundária', degreeIndex };
  }

  const isMinorFamily = ['minor', 'harmonic', 'melodic', 'dorian', 'pentMinor', 'blues'].includes(mode);

  // I, iii/III, vi/VI -> Tônica (T)
  if (degreeIndex === 0 || degreeIndex === 2 || degreeIndex === 5) {
    // Em tom menor, o VI pode atuar como preparação subdominante em alguns contextos,
    // mas na classificação funcional padrão é agrupado como Tônica relativa (T)
    return { code: 'T', label: 'Tônica', degreeIndex };
  }

  // ii/ii°, IV/iv -> Subdominante (S)
  if (degreeIndex === 1 || degreeIndex === 3) {
    return { code: 'S', label: 'Subdominante', degreeIndex };
  }

  // V/v, vii° -> Dominante (D)
  if (degreeIndex === 4 || degreeIndex === 6) {
    const label = isMinorFamily && degreeIndex === 6 && chord?.quality === 'maj'
      ? 'Subtônica / VII'
      : 'Dominante';
    return { code: 'D', label, degreeIndex };
  }

  return { code: '—', label: 'Fora do campo', degreeIndex };
}

export function detectCadences(progression = [], key = 0, mode = 'major') {
  if (!Array.isArray(progression) || progression.length < 2) return [];

  const degs = progression.map(c => resolveDegreeIndex(c, key, mode));
  const results = [];
  const usedPairs = new Set();

  // 1. II–V–I (tríplice)
  for (let i = 0; i <= degs.length - 3; i++) {
    if (degs[i] === 1 && degs[i + 1] === 4 && degs[i + 2] === 0) {
      results.push({
        type: 'ii-V-I',
        label: 'II–V–I',
        start: i,
        end: i + 2,
        chords: progression.slice(i, i + 3).map(c => c.name).join(' → ')
      });
      usedPairs.add(`${i + 1}-${i + 2}`);
    }
  }

  // 2. Cadências de 2 acordes
  for (let i = 0; i <= degs.length - 2; i++) {
    const pairKey = `${i}-${i + 1}`;
    const a = degs[i];
    const b = degs[i + 1];

    if (a === 4 && b === 0 && !usedPairs.has(pairKey)) {
      results.push({
        type: 'authentic',
        label: 'Cadência autêntica (V–I)',
        start: i,
        end: i + 1,
        chords: `${progression[i].name} → ${progression[i + 1].name}`
      });
    } else if (a === 3 && b === 0) {
      results.push({
        type: 'plagal',
        label: 'Cadência plagal (IV–I)',
        start: i,
        end: i + 1,
        chords: `${progression[i].name} → ${progression[i + 1].name}`
      });
    } else if (a === 4 && b === 5) {
      results.push({
        type: 'deceptive',
        label: 'Cadência deceptiva (V–vi)',
        start: i,
        end: i + 1,
        chords: `${progression[i].name} → ${progression[i + 1].name}`
      });
    } else if (i === degs.length - 2 && b === 4 && a !== -1 && a !== 4) {
      results.push({
        type: 'half',
        label: 'Meia-cadência (…–V)',
        start: i,
        end: i + 1,
        chords: `${progression[i].name} → ${progression[i + 1].name}`
      });
    }
  }

  return results.sort((x, y) => x.start - y.start);
}