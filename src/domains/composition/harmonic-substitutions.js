import { chordName, pc } from '../../core/music-theory.js';

const SECONDARY_DOMINANTS_MAJOR = [
  { semi: 9, targetDegree: 'ii',  label: 'V7/ii',  hint: 'Prepara ii' },
  { semi: 11, targetDegree: 'iii', label: 'V7/iii', hint: 'Prepara iii' },
  { semi: 0, targetDegree: 'IV',  label: 'V7/IV',  hint: 'Prepara IV' },
  { semi: 2, targetDegree: 'V',   label: 'V7/V',   hint: 'Prepara V' },
  { semi: 4, targetDegree: 'vi',  label: 'V7/vi',  hint: 'Prepara vi' }
];

const PASSING_DIMINISHED_MAJOR = [
  { semi: 1, label: '♯I°',  hint: 'Passagem → ii' },
  { semi: 3, label: '♯II°', hint: 'Passagem → iii' },
  { semi: 6, label: '♯IV°', hint: 'Passagem → V' },
  { semi: 8, label: '♯V°',  hint: 'Passagem → vi' }
];

const MODAL_INTERCHANGE_MAJOR = [
  { semi: 5,  quality: 'min', label: 'iv',  hint: 'Empréstimo menor' },
  { semi: 8,  quality: 'maj', label: '♭VI', hint: 'Empréstimo menor' },
  { semi: 10, quality: 'maj', label: '♭VII', hint: 'Empréstimo menor' },
  { semi: 3,  quality: 'maj', label: '♭III', hint: 'Empréstimo menor' }
];

const SECONDARY_DOMINANTS_MINOR = [
  { semi: 10, targetDegree: 'III', label: 'V7/III', hint: 'Prepara III' },
  { semi: 0,  targetDegree: 'iv',  label: 'V7/iv',  hint: 'Prepara iv' },
  { semi: 2,  targetDegree: 'V',   label: 'V7/V',   hint: 'Prepara V' },
  { semi: 3,  targetDegree: 'VI',  label: 'V7/VI',  hint: 'Prepara VI' },
  { semi: 7,  targetDegree: 'i',   label: 'V7/i',   hint: 'Dominante harmônico' }
];

const MODAL_INTERCHANGE_MINOR = [
  { semi: 5, quality: 'maj', label: 'IV', hint: 'Dórico' },
  { semi: 0, quality: 'maj', label: 'I',  hint: 'Terça de Picardia' }
];

const MINOR_MODES = new Set(['minor', 'harmonic', 'melodic', 'dorian', 'pentMinor', 'blues']);

/**
 * Gera listas de substituições harmônicas (dominantes secundários, diminutos de passagem
 * e empréstimo modal) para a tonalidade atual.
 */
export function getHarmonicSubstitutions(key = 0, mode = 'major', accidental = 'sharp') {
  const isMinor = MINOR_MODES.has(mode);

  const secondaryDominants = (isMinor ? SECONDARY_DOMINANTS_MINOR : SECONDARY_DOMINANTS_MAJOR).map(item => {
    const root = pc(key, item.semi);
    return {
      root,
      quality: '7',
      name: chordName(root, '7', accidental),
      degree: item.label,
      category: 'Dominante secundário',
      hint: item.hint,
      isSubstitution: true
    };
  });

  const passingDiminished = (isMinor ? [] : PASSING_DIMINISHED_MAJOR).map(item => {
    const root = pc(key, item.semi);
    return {
      root,
      quality: 'dim',
      name: chordName(root, 'dim', accidental),
      degree: item.label,
      category: 'Diminuto de passagem',
      hint: item.hint,
      isSubstitution: true
    };
  });

  const modalInterchange = (isMinor ? MODAL_INTERCHANGE_MINOR : MODAL_INTERCHANGE_MAJOR).map(item => {
    const root = pc(key, item.semi);
    return {
      root,
      quality: item.quality,
      name: chordName(root, item.quality, accidental),
      degree: item.label,
      category: 'Empréstimo modal',
      hint: item.hint,
      isSubstitution: true
    };
  });

  return {
    secondaryDominants,
    passingDiminished,
    modalInterchange,
    all: [...secondaryDominants, ...passingDiminished, ...modalInterchange]
  };
}