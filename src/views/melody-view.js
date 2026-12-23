import { setHarmonyContext } from '../core/state/actions.js';
import { renderChromaticPad } from '../components/chromatic-pad.js';
import { store as defaultStore } from '../core/store.js';
import { mountCompositionPlayer } from './composition-player.js';
import { noteName } from '../core/music-theory.js';
import {
  selectHarmonyContext,
  selectProgression,
  selectPreferences
} from '../core/state/selectors.js';
import {
  generateMelody,
  getHarmonicSuggestions
} from '../domains/composition/melody-generator.js';
import {
  sortMelody,
  cloneMelody,
  pushUndoSnapshot,
  appendToMelody,
  reorderMelody,
  applyPhrase,
  removeAt,
  transposeMelody
} from '../domains/composition/melody-editor.js';
import { promptMidiImport } from '../domains/import/midi-importer.js';

export function mountMelodyView(container, { store = defaultStore } = {}) {
  const $ = sel => container.querySelector(sel);

  const barsSel = $('#bars');
  const densitySel = $('#density');
  const useProgChk = $('#useProg');
  const editBarSel = $('#editBar');
  const editBeatSel = $('#editBeat');
  const editDurSel = $('#editDuration');
  const editOctSel = $('#editOctave');
  const wheelHost = $('#tonalWheelComposer');
  const manualSeqEl = $('#manualSequence');
  const recNotesEl = $('#recommendedNotes');
  const suggestionsEl = $('#phraseSuggestions');
  const vizEl = $('#melodyViz');
  const notesEl = $('#melodyNotes');
  const melodyContextEl = $('#melodyContext');

  const generateBtn = $('#generate');
  const insertRestBtn = $('#insertRest');
  const undoBtn = $('#undoMelody');
  const redoBtn = $('#redoMelody');
  const transposeDownBtn = $('#transposeDown');
  const transposeUpBtn = $('#transposeUp');
  const clearManualBtn = $('#clearManual');

  let importMidiBtn = container.querySelector('#importMidi');
  if (!importMidiBtn && clearManualBtn?.parentElement) {
    importMidiBtn = document.createElement('button');
    importMidiBtn.id = 'importMidi';
    importMidiBtn.type = 'button';
    importMidiBtn.textContent = '⬆ Importar .mid';
    clearManualBtn.insertAdjacentElement('afterend', importMidiBtn);
  }

  let melody = [];
  let manualMelody = [];
  let undoStack = [];
  let redoStack = [];
  let manualMelodyEdited = false;
  let scaleLock = false;
  let lastInsertedIndex = null;
  const initialHarmony = selectHarmonyContext(store);
  let lastHarmonyContext = { key: initialHarmony.key, mode: initialHarmony.mode };
  let compositionPlayer;

  function saveUndo() {
    const history = pushUndoSnapshot(undoStack, manualMelody);
    undoStack = history.undoStack;
    redoStack = history.redoStack;
  }

  function currentList() {
    return manualMelody.length ? manualMelody : melody;
  }

  function createMelody() {
    const { key, mode } = selectHarmonyContext(store);
    const progression = selectProgression(store);
    const generated = generateMelody({
      key,
      mode,
      progression,
      useProgression: Boolean(useProgChk?.checked),
      bars: Number(barsSel?.value) || 4,
      density: Number(densitySel?.value) || 4,
      octave: Number(editOctSel?.value) || 4
    });

    melody = generated;
    manualMelody = cloneMelody(generated);
    undoStack = [];
    redoStack = [];
    manualMelodyEdited = false;
    lastInsertedIndex = null;
    refreshAll();
  }

  function renderMelodyViz() {
    const { accidental: acc } = selectHarmonyContext(store);
    const list = sortMelody(currentList());

    if (vizEl) {
      vizEl.innerHTML = list.map((n, i) =>
        n.type === 'rest'
          ? `<div class="bar${lastInsertedIndex === i ? ' just-added' : ''}" data-i="${i}" style="height:40px;opacity:.5"><span>Ⅱ</span></div>`
          : `<div class="bar${lastInsertedIndex === i ? ' just-added' : ''}" data-i="${i}" style="height:${35 + (n.pitch % 12) * 7}px"><span>${noteName(n.pitch % 12, acc)}</span></div>`
      ).join('');
    }

    if (notesEl) {
      notesEl.innerHTML = list.map(n =>
        `<span class="pill">${n.type === 'rest' ? 'Ⅱ Pausa' : noteName(n.pitch % 12, acc)} · C${n.bar + 1} T${n.beat + 1}</span>`
      ).join('');
    }
  }

  function renderMelodyContext() {
    if (!melodyContextEl) return;
    const { key, mode, accidental } = selectHarmonyContext(store);
    const scaleLabel = document.querySelector('#scale')?.selectedOptions[0]?.textContent || mode;
    melodyContextEl.textContent = `${noteName(key, accidental)} · ${scaleLabel}`;
  }

  function renderHarmonicSuggestions() {
    const { key, mode, accidental: acc } = selectHarmonyContext(store);
    const progression = selectProgression(store);
    const bar = Number(editBarSel?.value) || 0;
    const { chordTones, recommendedPcs, phrases } = getHarmonicSuggestions({
      key,
      mode,
      progression,
      useProgression: Boolean(useProgChk?.checked),
      bar
    });

    if (recNotesEl) {
      recNotesEl.innerHTML = recommendedPcs.map(n =>
        `<span class="note" style="${chordTones.includes(n) ? 'background:#b98c2e;color:#352500;border-color:#d9ad4b' : ''}">${noteName(n, acc)}</span>`
      ).join('');
    }

    if (suggestionsEl) {
      suggestionsEl.innerHTML = phrases
        .map((ph, i) => `<button type="button" data-p="${i}">${ph.map(p => noteName(p, acc)).join(' – ')}</button>`)
        .join('');

      suggestionsEl.querySelectorAll('button').forEach((btn, i) => {
        btn.addEventListener('click', () => {
          saveUndo();
          manualMelodyEdited = true;
          manualMelody = applyPhrase(manualMelody, phrases[i], {
            bar: Number(editBarSel?.value) || 0,
            beat: Number(editBeatSel?.value) || 0,
            octave: Number(editOctSel?.value) || 4
          });
          lastInsertedIndex = manualMelody.length - 1;
          refreshAll();
        });
      });
    }
  }

  function renderWheelComposer() {
    const { key, mode, accidental } = selectHarmonyContext(store);
    const { globalVoice } = selectPreferences(store);
    const bars = Math.max(1, Number(barsSel?.value) || 4);

    if (editBarSel) {
      const oldBar = Number(editBarSel.value) || 0;
      editBarSel.innerHTML = Array.from({ length: bars }, (_, i) => `<option value="${i}">Compasso ${i + 1}</option>`).join('');
      editBarSel.value = String(Math.min(oldBar, bars - 1));
    }

    if (wheelHost) {
      wheelHost.style.display = 'flex';
      wheelHost.style.justifyContent = 'center';
      wheelHost.style.padding = '8px 0';
    }

    renderChromaticPad(wheelHost, {
      rootPc: key,
      mode,
      accidental,
      voice: globalVoice,
      octave: Number(editOctSel?.value) || 4,
      melodyMidis: currentList().filter(n => n.type !== 'rest').map(n => n.pitch),
      scaleLock,
      onToggleScaleLock: nextLock => {
        scaleLock = nextLock;
        renderWheelComposer();
      },
      onToggleAccidental: nextAcc => setHarmonyContext(store, { accidental: nextAcc }),
      onSelectNote({ midi }) {
        saveUndo();
        manualMelodyEdited = true;
        const duration = Number(editDurSel?.value) || 1;

        manualMelody = appendToMelody(manualMelody, { pitch: midi, duration }, { bars });
        lastInsertedIndex = manualMelody.length - 1;
        const last = manualMelody[lastInsertedIndex];
        if (editBarSel && last) editBarSel.value = String(last.bar);
        if (editBeatSel && last) editBeatSel.value = String(last.beat);

        refreshAll();
      }
    });

    if (manualSeqEl) {
      manualSeqEl.innerHTML = manualMelody.length
        ? manualMelody.map((n, i) => `
            <span
              class="melody-token${n.type === 'rest' ? ' rest-token' : ''}${lastInsertedIndex === i ? ' just-added' : ''}"
              data-i="${i}"
              role="button"
              tabindex="0"
              title="Arraste para reposicionar ou toque para remover"
            >
              ${n.type === 'rest' ? 'Ⅱ Pausa' : noteName(n.pitch % 12, accidental) + (Math.floor(n.pitch / 12) - 1)} · C${n.bar + 1} T${n.beat + 1}
            </span>`).join('')
        : '<span class="muted">Toque nas notas do teclado compacto para montar a melodia.</span>';

      if (lastInsertedIndex !== null) {
        const addedEl = manualSeqEl.querySelector(`.melody-token[data-i="${lastInsertedIndex}"]`);
        addedEl?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }

      manualSeqEl.querySelectorAll('.melody-token').forEach(el => {
        const index = Number(el.dataset.i);
        let startX = 0;
        let startY = 0;
        let isDragging = false;
        let activePointerId = null;
        let overIndex = null;

        const clearDragVisuals = () => {
          el.classList.remove('dragging');
          el.style.transform = '';
          manualSeqEl.querySelectorAll('.drag-over').forEach(node => node.classList.remove('drag-over'));
        };

        const finishDrag = (event, cancelled = false) => {
          if (activePointerId === null || event.pointerId !== activePointerId) return;
          el.releasePointerCapture?.(activePointerId);
          activePointerId = null;

          const didDrag = isDragging;
          const targetIdx = overIndex;
          isDragging = false;
          overIndex = null;
          clearDragVisuals();

          if (cancelled) return;

          if (didDrag && Number.isInteger(targetIdx) && targetIdx !== index) {
            saveUndo();
            manualMelodyEdited = true;
            manualMelody = reorderMelody(manualMelody, index, targetIdx);
            lastInsertedIndex = targetIdx;
            refreshAll();
          } else if (!didDrag) {
            saveUndo();
            manualMelodyEdited = true;
            manualMelody = removeAt(manualMelody, index);
            lastInsertedIndex = null;
            refreshAll();
          }
        };

        el.addEventListener('pointerdown', e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          activePointerId = e.pointerId;
          startX = e.clientX;
          startY = e.clientY;
          isDragging = false;
          overIndex = null;
          el.setPointerCapture?.(e.pointerId);
        });

        el.addEventListener('pointermove', e => {
          if (activePointerId === null || e.pointerId !== activePointerId) return;
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;

          if (!isDragging && Math.hypot(dx, dy) >= 6) {
            isDragging = true;
            el.classList.add('dragging');
          }

          if (!isDragging) return;
          e.preventDefault();
          el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;

          el.style.pointerEvents = 'none';
          const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.melody-token');
          el.style.pointerEvents = '';

          manualSeqEl.querySelectorAll('.drag-over').forEach(node => node.classList.remove('drag-over'));
          if (hit && manualSeqEl.contains(hit) && hit !== el) {
            overIndex = Number(hit.dataset.i);
            hit.classList.add('drag-over');
          } else {
            overIndex = null;
          }
        });

        el.addEventListener('pointerup', e => finishDrag(e, false));
        el.addEventListener('pointercancel', e => finishDrag(e, true));

        el.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            saveUndo();
            manualMelodyEdited = true;
            manualMelody = removeAt(manualMelody, index);
            lastInsertedIndex = null;
            refreshAll();
          }
        });
      });
    }
  }

  function highlightToken(index = null) {
    if (manualSeqEl) {
      manualSeqEl.querySelectorAll('.melody-token').forEach((el, i) => {
        el.classList.toggle('playing', index !== null && i === index);
      });
    }
    if (vizEl) {
      vizEl.querySelectorAll('.bar').forEach((el, i) => {
        el.classList.toggle('playing', index !== null && i === index);
      });
    }
  }

  function refreshAll() {
    compositionPlayer?.stopPlayback();
    renderMelodyContext();
    renderWheelComposer();
    renderMelodyViz();
    renderHarmonicSuggestions();
  }

  const handleInsertRest = () => {
    saveUndo();
    manualMelodyEdited = true;
    manualMelody = appendToMelody(
      manualMelody,
      { type: 'rest', duration: Number(editDurSel?.value) || 1 },
      { bars: Number(barsSel?.value) || 4 }
    );
    lastInsertedIndex = manualMelody.length - 1;
    refreshAll();
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    redoStack = [...redoStack, cloneMelody(manualMelody)];
    manualMelody = undoStack.pop();
    manualMelodyEdited = true;
    lastInsertedIndex = null;
    refreshAll();
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    undoStack = [...undoStack, cloneMelody(manualMelody)];
    manualMelody = redoStack.pop();
    manualMelodyEdited = true;
    lastInsertedIndex = null;
    refreshAll();
  };

  const handleTransposeDown = () => {
    const next = transposeMelody(manualMelody, -1);
    if (next === manualMelody) return;
    saveUndo();
    manualMelodyEdited = true;
    manualMelody = next;
    refreshAll();
  };

  const handleTransposeUp = () => {
    const next = transposeMelody(manualMelody, 1);
    if (next === manualMelody) return;
    saveUndo();
    manualMelodyEdited = true;
    manualMelody = next;
    refreshAll();
  };

  const handleClearManual = () => {
    saveUndo();
    manualMelodyEdited = true;
    manualMelody = [];
    lastInsertedIndex = null;
    refreshAll();
  };

  const handleImportMidi = async () => {
    try {
      const result = await promptMidiImport();
      if (!result || !result.melody.length) return;
      saveUndo();
      manualMelodyEdited = true;
      manualMelody = result.melody;
      lastInsertedIndex = manualMelody.length - 1;
      if (result.bpm) setHarmonyContext(store, { bpm: result.bpm });
      refreshAll();
    } catch (err) {
      console.error('Erro ao importar MIDI:', err);
    }
  };

  const controlEls = [editBarSel, editBeatSel, editDurSel, editOctSel, barsSel, densitySel, useProgChk];

  generateBtn?.addEventListener('click', createMelody);
  controlEls.forEach(el => el?.addEventListener('change', refreshAll));
  insertRestBtn?.addEventListener('click', handleInsertRest);
  undoBtn?.addEventListener('click', handleUndo);
  redoBtn?.addEventListener('click', handleRedo);
  transposeDownBtn?.addEventListener('click', handleTransposeDown);
  transposeUpBtn?.addEventListener('click', handleTransposeUp);
  clearManualBtn?.addEventListener('click', handleClearManual);
  importMidiBtn?.addEventListener('click', handleImportMidi);

  const unsub = store.subscribe(['key', 'mode', 'accidental', 'progression'], state => {
    const harmonyChanged = state.key !== lastHarmonyContext.key || state.mode !== lastHarmonyContext.mode;
    lastHarmonyContext = { key: state.key, mode: state.mode };
    if (harmonyChanged && !manualMelodyEdited) createMelody();
    else refreshAll();
  });

  compositionPlayer = mountCompositionPlayer(container, {
    getMelody: currentList,
    onHighlightMelody: highlightToken
  });
  createMelody();

  return {
    stopPlayback: compositionPlayer.stopPlayback,
    destroy: () => {
      compositionPlayer.destroy();
      unsub();
      generateBtn?.removeEventListener('click', createMelody);
      controlEls.forEach(el => el?.removeEventListener('change', refreshAll));
      insertRestBtn?.removeEventListener('click', handleInsertRest);
      undoBtn?.removeEventListener('click', handleUndo);
      redoBtn?.removeEventListener('click', handleRedo);
      transposeDownBtn?.removeEventListener('click', handleTransposeDown);
      transposeUpBtn?.removeEventListener('click', handleTransposeUp);
      clearManualBtn?.removeEventListener('click', handleClearManual);
      importMidiBtn?.removeEventListener('click', handleImportMidi);
    }
  };
}