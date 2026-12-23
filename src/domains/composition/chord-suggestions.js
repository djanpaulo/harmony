/**
 * Sugere próximos acordes diatônicos com base no último acorde da progressão,
 * seguindo funções harmônicas (Tônica, Subdominante, Dominante) e cadências comuns.
 */

const MAJOR_TRANSITIONS = {
  0: [
    { degreeIndex: 3, label: 'Subdominante' },   // I -> IV
    { degreeIndex: 4, label: 'Dominante' },      // I -> V
    { degreeIndex: 5, label: 'Relativa' },       // I -> vi
    { degreeIndex: 1, label: 'Preparação ii' }   // I -> ii
  ],
  1: [
    { degreeIndex: 4, label: 'Cadência ii–V' },  // ii -> V
    { degreeIndex: 6, label: 'Tensão vii°' },    // ii -> vii°
    { degreeIndex: 3, label: 'Subdominante' }    // ii -> IV
  ],
  2: [
    { degreeIndex: 5, label: 'Queda de 5ª' },    // iii -> vi
    { degreeIndex: 3, label: 'Subdominante' },   // iii -> IV
    { degreeIndex: 1, label: 'Passagem ii' }     // iii -> ii
  ],
  3: [
    { degreeIndex: 4, label: 'Dominante' },      // IV -> V
    { degreeIndex: 0, label: 'Plagal' },         // IV -> I
    { degreeIndex: 1, label: 'Preparação ii' },  // IV -> ii
    { degreeIndex: 5, label: 'Relativa' }        // IV -> vi
  ],
  4: [
    { degreeIndex: 0, label: 'Resolução' },      // V -> I
    { degreeIndex: 5, label: 'Cad. de engano' }, // V -> vi
    { degreeIndex: 3, label: 'Retorno IV' }      // V -> IV
  ],
  5: [
    { degreeIndex: 3, label: 'Pop / Worship' },  // vi -> IV
    { degreeIndex: 1, label: 'Preparação ii' },  // vi -> ii
    { degreeIndex: 4, label: 'Dominante' },      // vi -> V
    { degreeIndex: 2, label: 'Relativa iii' }    // vi -> iii
  ],
  6: [
    { degreeIndex: 0, label: 'Resolução' },      // vii° -> I
    { degreeIndex: 2, label: 'Queda de 5ª' },    // vii° -> iii
    { degreeIndex: 5, label: 'Engano vi' }       // vii° -> vi
  ]
};

const MINOR_TRANSITIONS = {
  0: [
    { degreeIndex: 5, label: 'Subdominante' },   // i -> VI
    { degreeIndex: 3, label: 'Menor iv' },       // i -> iv
    { degreeIndex: 6, label: 'Subtônica VII' },  // i -> VII
    { degreeIndex: 4, label: 'Dominante' }       // i -> v/V
  ],
  1: [
    { degreeIndex: 4, label: 'Dominante' },      // ii° -> v/V
    { degreeIndex: 6, label: 'Passagem VII' },   // ii° -> VII
    { degreeIndex: 3, label: 'Menor iv' }        // ii° -> iv
  ],
  2: [
    { degreeIndex: 5, label: 'Queda de 5ª' },    // III -> VI
    { degreeIndex: 3, label: 'Menor iv' },       // III -> iv
    { degreeIndex: 6, label: 'Subtônica VII' }   // III -> VII
  ],
  3: [
    { degreeIndex: 4, label: 'Dominante' },      // iv -> v/V
    { degreeIndex: 6, label: 'Subtônica VII' },  // iv -> VII
    { degreeIndex: 0, label: 'Resolução i' },    // iv -> i
    { degreeIndex: 5, label: 'Relativa VI' }     // iv -> VI
  ],
  4: [
    { degreeIndex: 0, label: 'Resolução i' },    // v/V -> i
    { degreeIndex: 5, label: 'Cad. de engano' }, // v/V -> VI
    { degreeIndex: 3, label: 'Retorno iv' }      // v/V -> iv
  ],
  5: [
    { degreeIndex: 2, label: 'Relativa III' },   // VI -> III
    { degreeIndex: 6, label: 'Subtônica VII' },  // VI -> VII
    { degreeIndex: 3, label: 'Menor iv' },       // VI -> iv
    { degreeIndex: 1, label: 'Preparação ii°' }  // VI -> ii°
  ],
  6: [
    { degreeIndex: 0, label: 'Resolução i' },    // VII -> i
    { degreeIndex: 2, label: 'Relativa III' },   // VII -> III
    { degreeIndex: 5, label: 'Queda VI' }        // VII -> VI
  ]
};

const MINOR_MODES = new Set(['minor', 'harmonic', 'melodic', 'dorian', 'pentMinor', 'blues']);

export function getSuggestedNextChords(progression = [], diatonicChords = [], mode = 'major') {
  if (!Array.isArray(diatonicChords) || !diatonicChords.length) return [];

  // Se a progressão estiver vazia, sugere começar pela Tônica (I / i)
  if (!Array.isArray(progression) || !progression.length) {
    return [{ degreeIndex: 0, label: 'Tônica (início)', chord: diatonicChords[0] }];
  }

  const last = progression[progression.length - 1];
  const lastIndex = Number.isInteger(last.degreeIndex)
    ? last.degreeIndex
    : diatonicChords.findIndex(c => c.root === last.root && c.quality === last.quality);

  if (lastIndex < 0) return [];

  const table = MINOR_MODES.has(mode) ? MINOR_TRANSITIONS : MAJOR_TRANSITIONS;
  const rules = table[lastIndex % 7] || [];

  return rules
    .filter(rule => rule.degreeIndex < diatonicChords.length)
    .map(rule => ({
      degreeIndex: rule.degreeIndex,
      label: rule.label,
      chord: diatonicChords[rule.degreeIndex]
    }));
}