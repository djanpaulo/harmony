import { getScaleNotes, pc } from './music-theory.js';

export const INSTRUMENT_SPECS = {
  bass4: {
    id: 'bass4',
    name: 'Baixo 4 cordas',
    kind: 'fretboard',
    tuning: [28, 33, 38, 43],
    labels: ['E', 'A', 'D', 'G'],
    maxFret: 15,
    modes: ['consult', 'train']
  },
  bass5: {
    id: 'bass5',
    name: 'Baixo 5 cordas',
    kind: 'fretboard',
    tuning: [23, 28, 33, 38, 43],
    labels: ['B', 'E', 'A', 'D', 'G'],
    maxFret: 15,
    modes: ['consult', 'train']
  },
  guitar: {
    id: 'guitar',
    name: 'Violão / guitarra',
    kind: 'fretboard',
    tuning: [40, 45, 50, 55, 59, 64],
    labels: ['E', 'A', 'D', 'G', 'B', 'E'],
    maxFret: 15,
    modes: ['consult', 'train']
  },
  ukulele: {
    id: 'ukulele',
    name: 'Ukulele',
    kind: 'fretboard',
    tuning: [67, 60, 64, 69],
    labels: ['G', 'C', 'E', 'A'],
    maxFret: 15,
    modes: ['consult']
  }
};

/**
 * Contrato unificado INSTRUMENTS (TO-BE v1.1).
 * Mantém INSTRUMENT_SPECS como alias retrocompatível.
 */
export const INSTRUMENTS = INSTRUMENT_SPECS;

/**
 * Retorna os instrumentos permitidos para o modo informado ('consult' | 'train').
 */
export function getInstrumentsForMode(mode = 'consult') {
  return Object.values(INSTRUMENTS).filter(spec => spec.modes.includes(mode));
}

/**
 * Encontra a tônica mais adequada à corda âncora e à região preferida.
 */
function findAnchorRoot(spec, rootPc, anchorStringIdx, preferredFret = 4, preferAnchorString = false) {
  const candidates = [];
  spec.tuning.forEach((openMidi, stringIndex) => {
    for (let fret = 0; fret <= spec.maxFret - 3; fret++) {
      if ((openMidi + fret) % 12 === rootPc) {
        candidates.push({ stringIndex, fret, midi: openMidi + fret });
      }
    }
  });
  candidates.sort((a, b) => {
    const fretDistance = Math.abs(a.fret - preferredFret) - Math.abs(b.fret - preferredFret);
    if (preferAnchorString) {
      return (a.stringIndex === anchorStringIdx ? 0 : 1) - (b.stringIndex === anchorStringIdx ? 0 : 1)
        || fretDistance
        || a.fret - b.fret;
    }

    return fretDistance
      || (a.fret < preferredFret ? 1 : 0) - (b.fret < preferredFret ? 1 : 0)
      || (a.stringIndex === anchorStringIdx ? 0 : 1) - (b.stringIndex === anchorStringIdx ? 0 : 1)
      || a.fret - b.fret;
  });
  return candidates[0] || null;
}

/**
 * Gera um shape pedagógico de escala.
 * @param {Object} opts
 * @param {'bass4'|'bass5'|'guitar'|'ukulele'} opts.instrument
 * @param {number} opts.root - Pitch class 0..11
 * @param {string} opts.mode - Chave de SCALES
 * @param {number} opts.anchorString - Índice da corda âncora (0 = mais grave)
 * @param {number|'auto'} opts.position - Região preferida ou 'auto'
 * @param {'box'|'3nps'|'two_octaves'} opts.strategy - Estratégia pedagógica
 */
export function buildScaleShape({
  instrument = 'bass5',
  root = 0,
  mode = 'major',
  anchorString = 0,
  position = 'auto',
  strategy = 'box'
} = {}) {
  const spec = INSTRUMENT_SPECS[instrument] || INSTRUMENT_SPECS.bass5;
  const scaleNotes = getScaleNotes(root, mode);
  const scaleMap = new Map(scaleNotes.map(n => [n.pc, n]));
  const safeAnchor = Math.min(Math.max(0, anchorString), spec.tuning.length - 1);
  const prefFret = position === 'auto' ? 3 : Math.max(0, Math.min(12, Number(position) || 0));

  const anchor = findAnchorRoot(spec, root, safeAnchor, prefFret, position === 'auto');
  if (!anchor) {
    return { strategy, start: 0, end: 0, locations: [], missingDegrees: scaleNotes.map(n => n.degree) };
  }

  let locations = [];

  if (strategy === '3nps' && scaleNotes.length >= 6) {
    // 3 notas por corda (ideal para escalas diatônicas e modos)
    let degreeIdx = 0;

    for (let s = anchor.stringIndex; s < spec.tuning.length; s++) {
      const open = spec.tuning[s];
      let pickedOnString = 0;

      while (pickedOnString < 3) {
        const semi = scaleNotes[degreeIdx % scaleNotes.length].semi;
        const octOffset = Math.floor(degreeIdx / scaleNotes.length) * 12;
        const targetMidi = anchor.midi + semi + octOffset;
        const fret = targetMidi - open;

        if (fret >= 0 && fret <= spec.maxFret) {
          const noteInfo = scaleMap.get(pc(targetMidi, 0));
          locations.push({
            stringIndex: s,
            fret,
            midi: targetMidi,
            pc: pc(targetMidi, 0),
            degree: noteInfo.degree,
            degreeLabel: noteInfo.degreeLabel,
            isRoot: pc(targetMidi, 0) === root
          });
          pickedOnString++;
          degreeIdx++;
        } else {
          break;
        }
      }
      if (s < spec.tuning.length - 1 && pickedOnString === 0) continue;
    }
  } else {
    // 'box' (1 oitava compacta) ou 'two_octaves' (2 oitavas no braço)
    const octaves = strategy === 'two_octaves' ? 2 : 1;
    const minFret = Math.max(0, anchor.fret - (strategy === 'box' ? 1 : 2));
    const maxFret = Math.min(spec.maxFret, anchor.fret + (strategy === 'box' ? 4 : 6));
    const maxMidi = anchor.midi + octaves * 12;

    const visitedMidi = new Set();
    let handBase = Math.max(0, minFret);

    for (let s = anchor.stringIndex; s < spec.tuning.length; s++) {
      const open = spec.tuning[s];
      for (let f = minFret; f <= maxFret; f++) {
        const midi = open + f;
        if (midi < anchor.midi || midi > maxMidi || visitedMidi.has(midi)) continue;
        const p = pc(midi, 0);
        if (!scaleMap.has(p)) continue;

        const info = scaleMap.get(p);
        visitedMidi.add(midi);
        locations.push({
          stringIndex: s,
          fret: f,
          midi,
          pc: p,
          degree: info.degree,
          degreeLabel: info.degreeLabel,
          isRoot: p === root
        });
      }
    }

    locations.sort((a, b) => a.midi - b.midi || a.stringIndex - b.stringIndex);

    // Atribuição ergonômica de dedilhado (1–4)
    locations = locations.map((n, idx) => {
      if (n.fret > handBase + 3 || n.fret < handBase) {
        handBase = Math.max(0, Math.min(spec.maxFret - 3, n.fret - 1));
      }
      return {
        ...n,
        finger: n.fret === 0 ? 0 : Math.max(1, Math.min(4, n.fret - handBase + 1)),
        handPosition: handBase,
        pathOrder: idx
      };
    });
  }

  // Reatribui ordem sequencial para 3nps
  if (strategy === '3nps') {
    const minF = locations.length ? Math.min(...locations.map(n => n.fret)) : 0;
    locations = locations.map((n, idx) => ({
      ...n,
      finger: n.fret === 0 ? 0 : Math.max(1, Math.min(4, n.fret - minF + 1)),
      handPosition: minF,
      pathOrder: idx
    }));
  }

  const frets = locations.map(n => n.fret);
  return {
    strategy,
    start: frets.length ? Math.min(...frets) : 0,
    end: frets.length ? Math.max(...frets) : 0,
    locations,
    firstRoot: locations[0] || null,
    lastRoot: locations[locations.length - 1] || null,
    missingDegrees: []
  };
}