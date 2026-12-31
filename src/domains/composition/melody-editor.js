export function sortMelody(list) {
  return [...list].sort((a, b) => a.bar - b.bar || a.beat - b.beat);
}

export function cloneMelody(list) {
  return list.map(n => ({ ...n }));
}

export function pushUndoSnapshot(undoStack, currentList, maxHistory = 40) {
  const next = [...undoStack, cloneMelody(currentList)];
  if (next.length > maxHistory) next.shift();
  return { undoStack: next, redoStack: [] };
}

export function advanceCursor({ bar, beat, duration, bars }) {
  let nextBeat = beat + duration;
  let nextBar = bar;
  if (nextBeat >= 4) {
    nextBeat = 0;
    nextBar = (bar + 1) % Math.max(1, bars);
  }
  return { bar: nextBar, beat: nextBeat };
}

export function insertNote(list, { pitch, bar, beat, duration }) {
  return sortMelody([...list, { pitch, bar, beat, duration }]);
}

export function insertRest(list, { bar, beat, duration }) {
  const filtered = list.filter(n => !(n.bar === bar && Math.abs(n.beat - beat) < 0.001));
  return sortMelody([...filtered, { type: 'rest', pitch: null, bar, beat, duration }]);
}

export function applyPhrase(list, phrasePcs, { bar, beat, octave = 4, step = 0.5 }) {
  let next = [...list];
  phrasePcs.forEach((p, idx) => {
    const at = beat + idx * step;
    next = next.filter(n => !(n.bar === bar && Math.abs(n.beat - at) < 0.001));
    next.push({ pitch: p + octave * 12, bar, beat: at, duration: step });
  });
  return sortMelody(next);
}

export function removeAt(list, index) {
  return list.filter((_, i) => i !== index);
}

export function transposeMelody(list, semitones) {
  const notes = list.filter(n => n.type !== 'rest');
  if (!notes.length) return list;
  const min = Math.min(...notes.map(n => n.pitch));
  const max = Math.max(...notes.map(n => n.pitch));
  if (min + semitones < 0 || max + semitones > 127) return list;

  return list.map(n => (n.type === 'rest' ? { ...n } : { ...n, pitch: n.pitch + semitones }));
}
const BEATS_PER_BAR = 4;

/**
 * Calcula o próximo slot livre (compasso e tempo) logo após o último evento da melodia.
 */
export function getNextEndCursor(melody = [], maxBars = 4) {
  if (!Array.isArray(melody) || !melody.length) {
    return { bar: 0, beat: 0 };
  }

  let endBeat = 0;
  for (const n of melody) {
    const start = (Math.max(0, Number(n.bar) || 0) * BEATS_PER_BAR) + Math.max(0, Number(n.beat) || 0);
    const dur = Math.max(0.125, Number(n.duration) || 1);
    endBeat = Math.max(endBeat, start + dur);
  }

  const bar = Math.floor(endBeat / BEATS_PER_BAR);
  const beat = Number((endBeat % BEATS_PER_BAR).toFixed(2));
  return { bar: Math.min(Math.max(0, bar), Math.max(0, maxBars - 1)), beat };
}

/**
 * Adiciona uma nova nota ou pausa sempre ao final da sequência.
 */
export function appendToMelody(melody = [], item, { bars = 4 } = {}) {
  const list = Array.isArray(melody) ? [...melody] : [];
  const duration = Math.max(0.125, Number(item.duration) || 1);
  const cursor = getNextEndCursor(list, bars);

  list.push({
    ...item,
    bar: cursor.bar,
    beat: cursor.beat,
    duration
  });
  return list;
}

/**
 * Move um item de `fromIndex` para `toIndex` e recalcula os tempos (bar/beat)
 * em sequência para manter áudio e visualização sincronizados.
 */
export function reorderMelody(melody = [], fromIndex, toIndex) {
  if (
    !Array.isArray(melody) ||
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= melody.length ||
    toIndex >= melody.length
  ) {
    return melody;
  }

  const list = melody.map(item => ({ ...item }));
  const [moved] = list.splice(fromIndex, 1);
  list.splice(toIndex, 0, moved);

  let currentBeat = 0;
  return list.map(item => {
    const dur = Math.max(0.125, Number(item.duration) || 1);
    const bar = Math.floor(currentBeat / BEATS_PER_BAR);
    const beat = Number((currentBeat % BEATS_PER_BAR).toFixed(2));
    currentBeat += dur;
    return { ...item, bar, beat };
  });
}
/**
 * Atualiza de forma imutável uma nota/pausa existente (altura, duração, compasso, tempo ou mão).
 * @param {Array} list
 * @param {number} index
 * @param {object} patch - { pitch?, duration?, bar?, beat?, hand?, type? }
 */
export function updateMelodyNote(list = [], index, patch = {}) {
  if (!Array.isArray(list) || index < 0 || index >= list.length) return list;

  const current = list[index];
  const next = { ...current };

  if (patch.type === 'rest') {
    next.type = 'rest';
    next.pitch = null;
  } else if (patch.type === 'note' || patch.pitch !== undefined) {
    if (next.type === 'rest' && patch.type === 'note') delete next.type;
    if (Number.isFinite(Number(patch.pitch))) {
      next.pitch = Math.max(0, Math.min(127, Math.round(Number(patch.pitch))));
      if (next.type === 'rest') delete next.type;
    }
  }

  if (patch.duration !== undefined) {
    next.duration = Math.max(0.125, Number(patch.duration) || next.duration || 1);
  }
  if (patch.bar !== undefined) {
    next.bar = Math.max(0, Math.floor(Number(patch.bar) || 0));
  }
  if (patch.beat !== undefined) {
    next.beat = Math.max(0, Math.min(3.875, Number(patch.beat) || 0));
  }
  if (patch.hand === 'rh' || patch.hand === 'lh') {
    next.hand = patch.hand;
  }

  const updated = list.map((item, i) => (i === index ? next : { ...item }));
  return sortMelody(updated);
}

/**
 * Classifica automaticamente as mãos (esquerda/direita) com base em uma nota de corte (padrão C4 = 60).
 */
export function assignHandsBySplit(list = [], splitMidi = 60) {
  if (!Array.isArray(list)) return [];
  return list.map(item => {
    if (item.type === 'rest') return { ...item };
    const hand = Number(item.pitch) < splitMidi ? 'lh' : 'rh';
    return { ...item, hand };
  });
}