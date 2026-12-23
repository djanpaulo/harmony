export const MOD_LABELS = {
  fifths_octaves: 'Quintas e Oitavas',
  triads_arpeggios: 'Tríades e Arpejos',
  chromatic: 'Movimentos Cromáticos',
  fills: 'Viradas Básicas',
  pop_rock_gospel: 'Pop, Rock e Gospel',
  funk_soul_blues: 'Funk, Soul e Blues',
  phrase_endings: 'Finais de Frases',
  custom_progression: 'Personalizado'
};

export const SUBSTYLES = {
  pop_rock_gospel: [
    { id: 'pop', label: 'Pop (bumbo + corda B)' },
    { id: 'rock', label: 'Rock (driving colcheias)' },
    { id: 'worship', label: 'Gospel Worship (pedal B)' },
    { id: 'black_gospel', label: 'Black Gospel (blue note + ghost)' }
  ],
  funk_soul_blues: [
    { id: 'funk', label: 'Funk (on the one + slap)' },
    { id: 'soul', label: 'Soul / R&B (slides + espaço)' },
    { id: 'blues', label: 'Blues (shuffle boogie)' }
  ],
  custom_progression: [
    { id: 'default', label: 'Acompanhamento da progressão' }
  ]
};

export function clampBpm(value, fallback = 90) {
  return Math.max(40, Math.min(180, Number(value) || fallback));
}

export function getModuleLabel(mod) {
  return MOD_LABELS[mod] || mod;
}

export function getSubstylesForModule(mod) {
  return SUBSTYLES[mod] || null;
}

export function computeLoopRange({
  pattern,
  loopEnabled = false,
  startMeasure = 1,
  endMeasure = null
}) {
  const measures = Math.max(1, pattern?.measures || 4);
  const tpb = pattern?.ticksPerBar || 48;
  const total = Math.max(1, measures * tpb);

  if (!loopEnabled) {
    return { start: 0, end: total - 1, total };
  }

  const startM = Math.max(1, Math.min(measures, parseInt(startMeasure, 10) || 1));
  const rawEnd = endMeasure != null ? parseInt(endMeasure, 10) : measures;
  const endM = Math.max(startM, Math.min(measures, rawEnd || measures));

  return {
    start: (startM - 1) * tpb,
    end: endM * tpb - 1,
    total
  };
}

export function getVisibleFretCount(pattern, maxFret, minFrets = 5) {
  const maxUsedFret = (pattern?.notes || []).reduce((max, note) => Math.max(max, note.fret || 0), 0);
  return Math.min(maxFret, Math.max(minFrets, maxUsedFret));
}

export function formatExerciseStatus(pattern) {
  if (!pattern) return 'Nenhum exercício gerado';
  return pattern.validation?.valid
    ? `${pattern.notes.length} notas · ${pattern.measures} compassos · OK`
    : `Padrão inválido: ${pattern.validation?.errors?.[0] || 'erro desconhecido'}`;
}

export function getNoteLabel(event, displayMode = 'notes') {
  if (event.technique === 'ghost') return 'x';
  if (displayMode === 'degrees') return event.interval;
  if (displayMode === 'none') return '';
  return event.noteName;
}