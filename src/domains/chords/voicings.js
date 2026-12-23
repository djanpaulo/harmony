import {
  CHORD_QUALITIES,
  getChordVoicingOffsets,
  pc
} from '../../core/music-theory.js';

export const INSTRUMENT_SPECS = {
  guitar:  { name: 'Violão · 6 cordas',  tuning: [40, 45, 50, 55, 59, 64], labels: ['E', 'A', 'D', 'G', 'B', 'E'], maxFret: 12 },
  ukulele: { name: 'Ukulele · 4 cordas', tuning: [67, 60, 64, 69],         labels: ['G', 'C', 'E', 'A'],           maxFret: 12 },
  bass5:   { name: 'Baixo 5 cordas',     tuning: [23, 28, 33, 38, 43],     labels: ['B', 'E', 'A', 'D', 'G'],      maxFret: 12 }
};

export const GUITAR_OPEN_SHAPES = {
  '0:maj':  [null, 3, 2, 0, 1, 0],
  '2:maj':  [null, null, 0, 2, 3, 2],
  '4:maj':  [0, 2, 2, 1, 0, 0],
  '5:maj':  [1, 3, 3, 2, 1, 1],
  '7:maj':  [3, 2, 0, 0, 0, 3],
  '9:maj':  [null, 0, 2, 2, 2, 0],
  '9:min':  [null, 0, 2, 2, 1, 0],
  '4:min':  [0, 2, 2, 0, 0, 0],
  '2:min':  [null, null, 0, 2, 3, 1],
  '0:7':    [null, 3, 2, 3, 1, 0],
  '2:7':    [null, null, 0, 2, 1, 2],
  '4:7':    [0, 2, 0, 1, 0, 0],
  '7:7':    [3, 2, 0, 0, 0, 1],
  '9:7':    [null, 0, 2, 0, 2, 0],
  '11:7':   [null, 2, 1, 2, 0, 2],
  '0:maj7': [null, 3, 2, 0, 0, 0],
  '5:maj7': [null, null, 3, 2, 1, 0],
  '9:min7': [null, 0, 2, 0, 1, 0],
  '4:min7': [0, 2, 0, 0, 0, 0],
  '2:min7': [null, null, 0, 2, 1, 1]
};

export const UKULELE_OPEN_SHAPES = {
  '0:maj':  [0, 0, 0, 3],
  '2:maj':  [2, 2, 2, 0],
  '5:maj':  [2, 0, 1, 0],
  '7:maj':  [0, 2, 3, 2],
  '9:maj':  [2, 1, 0, 0],
  '9:min':  [2, 0, 0, 0],
  '4:min':  [0, 4, 3, 2],
  '2:min':  [2, 2, 1, 0],
  '0:7':    [0, 0, 0, 1],
  '7:7':    [0, 2, 1, 2],
  '9:7':    [0, 1, 0, 0]
};

function buildFromTemplate(spec, frets) {
  if (
    !Array.isArray(frets)
    || frets.length !== spec.tuning.length
    || frets.some(fret => fret !== null && (!Number.isInteger(fret) || fret < 0 || fret > spec.maxFret))
  ) return null;

  const notes = frets.map((fret, index) => {
    if (fret === null) return null;
    const midi = spec.tuning[index] + fret;
    return { f: fret, pitch: midi, pc: pc(midi), open: fret === 0 };
  });
  const fretted = notes.filter(note => note && note.f > 0).map(note => note.f);
  return {
    notes,
    fretMin: fretted.length ? Math.min(...fretted) : 0,
    fretMax: fretted.length ? Math.max(...fretted) : 0,
    complete: true
  };
}

export function getVoicingMidi(root, quality, inversion, instrument) {
  const offsets = getChordVoicingOffsets(quality, inversion);
  const oct = { bass5: 2, guitar: 3, ukulele: 4, keyboard: 4 }[instrument] ?? 3;
  const rootMidi = oct * 12 + root;
  const degrees = CHORD_QUALITIES[quality]?.degrees || [];

  return offsets.map(offset => {
    const semi = offset % 12;
    const degIdx = CHORD_QUALITIES[quality]?.i.indexOf(semi) ?? 0;
    return {
      midi: rootMidi + offset,
      pc: pc(root, offset),
      interval: degrees[degIdx] || '—'
    };
  });
}

export function findFretShape(spec, tones, bassPc, profile = 'traditional', inst = 'guitar', root = null, quality = null) {
  const maxFret = profile === 'advanced' ? 15 : 12;
  const maxSpan = profile === 'traditional' ? 4 : profile === 'alternative' ? 5 : 7;
  const minVoices = inst === 'guitar' ? 4 : 3;
  const maxVoices = inst === 'bass5' ? 4 : spec.tuning.length;

  if (profile === 'traditional' && root !== null && quality !== null) {
    const templates = inst === 'guitar'
      ? GUITAR_OPEN_SHAPES
      : inst === 'ukulele'
        ? UKULELE_OPEN_SHAPES
        : null;
    const frets = templates?.[`${root}:${quality}`];
    const candidate = frets ? buildFromTemplate(spec, frets) : null;
    if (candidate) {
      const sounding = candidate.notes.filter(Boolean);
      const ordered = [...sounding].sort((a, b) => a.pitch - b.pitch);
      const candidatePcs = new Set(sounding.map(note => note.pc));
      const span = candidate.fretMax - candidate.fretMin;
      const valid = sounding.length >= minVoices
        && sounding.length <= maxVoices
        && ordered[0]?.pc === bassPc
        && [...tones].every(tone => candidatePcs.has(tone))
        && span <= maxSpan;
      if (valid) return candidate;
    }
  }

  const opts = spec.tuning.map(open => {
    const a = [null];
    for (let f = 0; f <= maxFret; f++) {
      const midi = open + f;
      const p = ((midi % 12) + 12) % 12;
      if (tones.has(p)) a.push({ f, pitch: midi, pc: p, open: f === 0 });
    }
    return a;
  });

  let best = null;
  let bestScore = Infinity;

  function walk(i, chosen) {
    if (i === opts.length) {
      const sounding = chosen.filter(Boolean);
      if (sounding.length < minVoices || sounding.length > maxVoices) return;

      const activeIdx = chosen.map((note, idx) => (note ? idx : -1)).filter(idx => idx >= 0);
      const firstIdx = activeIdx[0];
      const lastIdx = activeIdx[activeIdx.length - 1];
      if (inst === 'bass5' && lastIdx - firstIdx > 3) return;

      let innerMuted = 0;
      for (let index = firstIdx; index <= lastIdx; index++) {
        if (!chosen[index]) innerMuted++;
      }

      const pcs = new Set(sounding.map(n => n.pc));
      if ([...tones].some(t => !pcs.has(t))) return;

      const ordered = sounding.slice().sort((a, b) => a.pitch - b.pitch);
      if (ordered[0].pc !== bassPc) return;

      const fretted = sounding.filter(n => n.f > 0).map(n => n.f);
      const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
      if (span > maxSpan) return;

      const openCount = sounding.filter(n => n.open).length;
      const minFret = fretted.length ? Math.min(...fretted) : 0;
      const avgFret = fretted.length ? fretted.reduce((sum, fret) => sum + fret, 0) / fretted.length : 0;
      const outerMuted = chosen.length - sounding.length - innerMuted;
      const score =
        innerMuted * 40 +
        minFret * 6 +
        avgFret * 3 +
        span * 8 +
        outerMuted * 3 -
        (inst !== 'bass5' && profile === 'traditional' ? openCount * 4 : 0) -
        (inst === 'guitar' ? sounding.length * 2 : 0);

      if (score < bestScore) {
        bestScore = score;
        best = {
          notes: chosen.map(n => (n ? { ...n } : null)),
          fretMin: fretted.length ? Math.min(...fretted) : 0,
          fretMax: fretted.length ? Math.max(...fretted) : 0,
          complete: true
        };
      }
      return;
    }
    for (const opt of opts[i]) walk(i + 1, [...chosen, opt]);
  }

  walk(0, []);
  return best || { notes: [], complete: false, reason: 'Não há shape completo dentro dos limites desta família.' };
}