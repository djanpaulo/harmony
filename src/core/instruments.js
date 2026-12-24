/**
 * Contrato central de instrumentos do Harmonia Lab.
 * Fonte única da verdade para afinações, rótulos, extensões e espessuras de corda.
 */

export const INSTRUMENTS = Object.freeze({
  guitar: Object.freeze({
    id: 'guitar',
    name: 'Violão · 6 cordas',
    shortLabel: 'Violão',
    kind: 'fretted',
    stringCount: 6,
    tuning: Object.freeze([40, 45, 50, 55, 59, 64]), // Grave → Agudo (E2–A2–D3–G3–B3–E4)
    labels: Object.freeze(['E', 'A', 'D', 'G', 'B', 'E']),
    thick: Object.freeze([2.8, 2.3, 1.9, 1.5, 1.2, 1.0]),
    maxFret: 12,
    defaultOctave: 3,
    minMidi: 40,
    maxMidi: 76
  }),

  ukulele: Object.freeze({
    id: 'ukulele',
    name: 'Ukulele · 4 cordas',
    shortLabel: 'Ukulele',
    kind: 'fretted',
    stringCount: 4,
    tuning: Object.freeze([67, 60, 64, 69]), // G4–C4–E4–A4 (afinação reentrante)
    labels: Object.freeze(['G', 'C', 'E', 'A']),
    thick: Object.freeze([1.4, 1.8, 1.5, 1.2]),
    maxFret: 12,
    defaultOctave: 4,
    minMidi: 60,
    maxMidi: 81
  }),

  bass4: Object.freeze({
    id: 'bass4',
    name: 'Baixo 4 cordas',
    shortLabel: 'Baixo 4C',
    kind: 'fretted',
    stringCount: 4,
    tuning: Object.freeze([28, 33, 38, 43]), // Grave → Agudo (E1–A1–D2–G2)
    labels: Object.freeze(['E', 'A', 'D', 'G']),
    thick: Object.freeze([3.0, 2.4, 1.9, 1.4]),
    maxFret: 15,
    defaultOctave: 2,
    minMidi: 28,
    maxMidi: 58
  }),

  bass5: Object.freeze({
    id: 'bass5',
    name: 'Baixo 5 cordas',
    shortLabel: 'Baixo 5C',
    kind: 'fretted',
    stringCount: 5,
    tuning: Object.freeze([23, 28, 33, 38, 43]), // Grave → Agudo (B0–E1–A1–D2–G2)
    labels: Object.freeze(['B', 'E', 'A', 'D', 'G']),
    thick: Object.freeze([3.7, 3.0, 2.4, 1.9, 1.4]),
    maxFret: 15,
    defaultOctave: 2,
    minMidi: 23,
    maxMidi: 58
  }),

  keyboard: Object.freeze({
    id: 'keyboard',
    name: 'Teclado',
    shortLabel: 'Teclado',
    kind: 'keyboard',
    stringCount: 0,
    tuning: Object.freeze([]),
    labels: Object.freeze([]),
    thick: Object.freeze([]),
    maxFret: 0,
    defaultOctave: 4,
    minMidi: 21,
    maxMidi: 108
  })
});

export const INSTRUMENT_LIST = Object.freeze(Object.values(INSTRUMENTS));

export const FRETTED_INSTRUMENT_IDS = Object.freeze(
  INSTRUMENT_LIST.filter(inst => inst.kind === 'fretted').map(inst => inst.id)
);

/**
 * Retorna a especificação de um instrumento pelo ID (com fallback seguro).
 */
export function getInstrumentSpec(id, fallback = 'guitar') {
  return INSTRUMENTS[id] || INSTRUMENTS[fallback] || INSTRUMENTS.guitar;
}

/**
 * Retorna o array de cordas do agudo para o grave (formato usado em braço/tablatura/highway).
 * Exemplo para bass5: [{ name: 'G', midi: 43, thick: 1.4 }, ..., { name: 'B', midi: 23, thick: 3.7 }]
 */
export function getStringsHighToLow(id) {
  const spec = getInstrumentSpec(id);
  if (spec.kind !== 'fretted') return [];
  const list = [];
  for (let i = spec.tuning.length - 1; i >= 0; i--) {
    list.push({
      name: spec.labels[i],
      midi: spec.tuning[i],
      thick: spec.thick[i] ?? 1.8
    });
  }
  return list;
}

/**
 * Retorna o ID canônico do baixo a partir da quantidade de cordas (4 ou 5).
 */
export function getBassInstrumentId(stringCount = 5) {
  return Number(stringCount) === 4 ? 'bass4' : 'bass5';
}

/**
 * Retorna o mapa compatível com `INSTRUMENT_SPECS` legado (apenas instrumentos de cordas).
 */
export const INSTRUMENT_SPECS = Object.freeze({
  guitar: INSTRUMENTS.guitar,
  ukulele: INSTRUMENTS.ukulele,
  bass4: INSTRUMENTS.bass4,
  bass5: INSTRUMENTS.bass5
});