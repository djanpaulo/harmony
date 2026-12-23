import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import { getScaleNotes, noteName } from '../core/music-theory.js';

// Layout de 2 linhas estilo teclado em pílulas:
// Linha superior: 5 acidentes (com espaçador entre Eb e Gb)
// Linha inferior: 7 notas naturais
const ACCIDENTAL_ROW = [1, 3, null, 6, 8, 10];
const NATURAL_ROW = [0, 2, 4, 5, 7, 9, 11];

export function renderChromaticPad(container, {
  rootPc,
  mode,
  accidental = 'sharp',
  voice,
  octave = 4,
  melodyMidis = [],
  scaleLock = false,
  onSelectNote,
  onToggleAccidental,
  onToggleScaleLock
} = {}) {
  if (!container) return;

  const root = ((Number(rootPc) % 12) + 12) % 12;
  const scalePcs = new Set(getScaleNotes(root, mode).map(note => note.pc));
  const melodyPcs = new Set(melodyMidis.map(midi => ((midi % 12) + 12) % 12));

  const wrapper = document.createElement('div');
  wrapper.className = 'chromatic-pad';
  wrapper.setAttribute('role', 'group');
  wrapper.setAttribute('aria-label', `Teclado compacto de ${noteName(root, accidental)} ${mode}`);

  // Cabeçalho enxuto com contexto e botões de ação
  const header = document.createElement('div');
  header.className = 'chromatic-pad-header';

  const title = document.createElement('span');
  title.className = 'chromatic-pad-title';
  title.textContent = `${noteName(root, accidental)} · ${mode}`;
  header.append(title);

  const actions = document.createElement('div');
  actions.className = 'chromatic-pad-actions';

  if (onToggleScaleLock) {
    const lockBtn = document.createElement('button');
    lockBtn.type = 'button';
    lockBtn.className = `chromatic-pad-action-btn${scaleLock ? ' active' : ''}`;
    lockBtn.setAttribute('aria-pressed', String(scaleLock));
    lockBtn.setAttribute(
      'aria-label',
      scaleLock ? 'Desativar bloqueio na escala' : 'Ativar bloqueio na escala'
    );
    lockBtn.textContent = scaleLock ? '🔒 Escala' : '🔓 Livre';
    lockBtn.addEventListener('click', () => {
      onToggleScaleLock(!scaleLock);
    });
    actions.append(lockBtn);
  }

  if (onToggleAccidental) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'chromatic-pad-action-btn chromatic-pad-acc-btn';
    toggle.setAttribute(
      'aria-label',
      `Trocar notação de acidentes (atual: ${accidental === 'flat' ? 'bemol' : 'sustenido'})`
    );
    toggle.textContent = accidental === 'flat' ? '♭ → ♯' : '♯ → ♭';
    toggle.addEventListener('click', () => {
      onToggleAccidental(accidental === 'flat' ? 'sharp' : 'flat');
    });
    actions.append(toggle);
  }

  header.append(actions);
  wrapper.append(header);

  const createNoteButton = pitch => {
    const inScale = scalePcs.has(pitch);
    const isRoot = pitch === root;
    const inMelody = melodyPcs.has(pitch);
    const disabled = scaleLock && !inScale;
    const label = noteName(pitch, accidental);
    const midi = Number(octave) * 12 + pitch;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = [
      'chromatic-pad-key',
      inScale ? 'in-scale' : 'out-scale',
      isRoot ? 'root' : '',
      inMelody ? 'in-melody' : ''
    ].filter(Boolean).join(' ');
    btn.dataset.pc = String(pitch);
    btn.disabled = disabled;
    btn.textContent = label;
    btn.setAttribute(
      'aria-label',
      `${label}${inScale ? ', nota da escala' : ', nota cromática'}${disabled ? ' (bloqueada)' : ''}`
    );

    btn.addEventListener('click', async () => {
      await audioEngine.ensure();
      playKeyboardNote(midi, { duration: 0.55, voice });
      onSelectNote?.({ midi, pitchClass: pitch });
    });

    return btn;
  };

  // Linha de acidentes (deslocada sobre as naturais)
  const topRow = document.createElement('div');
  topRow.className = 'chromatic-pad-row chromatic-pad-row-top';
  ACCIDENTAL_ROW.forEach(pitch => {
    if (pitch === null) {
      const spacer = document.createElement('span');
      spacer.className = 'chromatic-pad-spacer';
      spacer.setAttribute('aria-hidden', 'true');
      topRow.append(spacer);
      return;
    }
    topRow.append(createNoteButton(pitch));
  });

  // Linha de naturais
  const bottomRow = document.createElement('div');
  bottomRow.className = 'chromatic-pad-row chromatic-pad-row-bottom';
  NATURAL_ROW.forEach(pitch => bottomRow.append(createNoteButton(pitch)));

  wrapper.append(topRow, bottomRow);
  container.replaceChildren(wrapper);
}