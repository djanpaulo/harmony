import {
  setHarmonyContext,
  updateManualMelody,
  restoreSnapshot,
  savePreset,
  loadPreset,
  deletePreset
} from '../core/state/actions.js';
import { renderChromaticPad } from '../components/chromatic-pad.js';
import { attachFullscreenToggle } from '../components/fullscreen-toggle.js';
import { PianoHighwayRenderer } from '../components/piano-highway.js';
import { store as defaultStore } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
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
  transposeMelody,
  updateMelodyNote,
  assignHandsBySplit
} from '../domains/composition/melody-editor.js';
import {
  promptMidiImport,
  convertTrackToMelody
} from '../domains/import/midi-importer.js';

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

  const fsWheel = attachFullscreenToggle(wheelHost, {
    label: 'Teclado de melodia em tela cheia',
    exitLabel: 'Sair da tela cheia'
  });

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

  let midiTrackSel = container.querySelector('#midiTrackSelect');
  if (!midiTrackSel && importMidiBtn?.parentElement) {
    midiTrackSel = document.createElement('select');
    midiTrackSel.id = 'midiTrackSelect';
    midiTrackSel.title = 'Escolher faixa do arquivo MIDI';
    midiTrackSel.style.display = 'none';
    importMidiBtn.insertAdjacentElement('afterend', midiTrackSel);
  }

  // Barra de presets (salvar / carregar / excluir no localStorage)
  let presetBar = container.querySelector('#melodyPresetBar');
  let presetSel = container.querySelector('#presetSelect');
  let savePresetBtn = container.querySelector('#savePresetBtn');
  let loadPresetBtn = container.querySelector('#loadPresetBtn');
  let deletePresetBtn = container.querySelector('#deletePresetBtn');

  if (!presetBar && midiTrackSel?.parentElement) {
    presetBar = document.createElement('div');
    presetBar.id = 'melodyPresetBar';
    presetBar.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;';

    savePresetBtn = document.createElement('button');
    savePresetBtn.id = 'savePresetBtn';
    savePresetBtn.type = 'button';
    savePresetBtn.textContent = '💾 Salvar preset';

    presetSel = document.createElement('select');
    presetSel.id = 'presetSelect';
    presetSel.title = 'Presets salvos localmente';
    presetSel.style.cssText = 'min-width:160px;max-width:260px;';

    loadPresetBtn = document.createElement('button');
    loadPresetBtn.id = 'loadPresetBtn';
    loadPresetBtn.type = 'button';
    loadPresetBtn.textContent = '📂 Carregar';

    deletePresetBtn = document.createElement('button');
    deletePresetBtn.id = 'deletePresetBtn';
    deletePresetBtn.type = 'button';
    deletePresetBtn.textContent = '🗑 Excluir';

    presetBar.append(savePresetBtn, presetSel, loadPresetBtn, deletePresetBtn);
    midiTrackSel.parentElement.insertAdjacentElement('afterend', presetBar);
  }

  // EX-13: Piano Roll Vertical (PianoHighwayRenderer) + controles de oitava, modo estudo e edição
  let highwayWrap = container.querySelector('#pianoHighwayWrap');
  let highwayCanvas = null;
  let hwOctStartSel = null;
  let hwOctSpanSel = null;
  let hwStudyBtn = null;
  let hwStatusEl = null;
  let hwEditorEl = null;

  if (!highwayWrap && vizEl?.parentElement) {
    highwayWrap = document.createElement('div');
    highwayWrap.id = 'pianoHighwayWrap';
    highwayWrap.style.cssText = 'margin:12px 0;padding:10px;border-radius:10px;background:rgba(15,22,35,0.65);border:1px solid rgba(255,255,255,0.08);';
    highwayWrap.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px;">
        <strong style="font-size:0.9rem;">Piano Roll Vertical <small style="opacity:0.7;">(MD ciano · ME âmbar)</small></strong>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
          <select id="hwOctaveStart" title="Oitava inicial">
            <option value="2">Início: C2</option>
            <option value="3" selected>Início: C3</option>
            <option value="4">Início: C4</option>
          </select>
          <select id="hwOctaveSpan" title="Janela de oitavas">
            <option value="2" selected>2 oitavas (mobile)</option>
            <option value="3">3 oitavas (iPad)</option>
            <option value="4">4 oitavas (PC)</option>
          </select>
          <button id="hwStudyToggle" type="button" aria-pressed="false">🎯 Modo estudo</button>
        </div>
      </div>
      <div style="width:100%;overflow:hidden;border-radius:8px;">
        <canvas id="pianoHighwayCanvas"></canvas>
      </div>
      <div id="hwStudyStatus" class="muted" style="font-size:0.82rem;margin-top:6px;">Clique nas teclas do piano roll para ouvir ou treinar no modo estudo.</div>
      <div id="hwNoteEditor" style="display:none;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);"></div>
    `;
    vizEl.insertAdjacentElement('beforebegin', highwayWrap);
  }

  if (highwayWrap) {
    highwayCanvas = highwayWrap.querySelector('#pianoHighwayCanvas');
    hwOctStartSel = highwayWrap.querySelector('#hwOctaveStart');
    hwOctSpanSel = highwayWrap.querySelector('#hwOctaveSpan');
    hwStudyBtn = highwayWrap.querySelector('#hwStudyToggle');
    hwStatusEl = highwayWrap.querySelector('#hwStudyStatus');
    hwEditorEl = highwayWrap.querySelector('#hwNoteEditor');
  }

  const persistedMelody = store.get('manualMelody');
  let melody = [];
  let manualMelody = Array.isArray(persistedMelody) ? cloneMelody(persistedMelody) : [];
  let undoStack = [];
  let redoStack = [];
  let contextUndoStack = [];
  let manualMelodyEdited = manualMelody.length > 0;
  let scaleLock = false;
  let lastInsertedIndex = null;
  let selectedNoteIndex = null;
  let importedTracks = [];
  const initialHarmony = selectHarmonyContext(store);
  let lastHarmonyContext = { key: initialHarmony.key, mode: initialHarmony.mode };
  let lastOctave = Number(editOctSel?.value) || 4;
  let compositionPlayer;

  const pianoHighway = highwayCanvas
    ? new PianoHighwayRenderer(highwayCanvas, {
        octaveStart: Number(hwOctStartSel?.value) || 3,
        octaveSpan: Number(hwOctSpanSel?.value) || 2,
        onNoteClick: async ({ midi, studyResult }) => {
          await audioEngine.ensure();
          const { globalVoice } = selectPreferences(store);
          playKeyboardNote(midi, { duration: 0.45, voice: globalVoice });
          if (hwStatusEl && pianoHighway.studyMode) {
            hwStatusEl.textContent = studyResult.finished
              ? 'Modo estudo concluído! Todas as notas foram acertadas.'
              : studyResult.matched
                ? 'Nota certa! Avançando para a próxima.'
                : 'Tente a nota destacada em amarelo.';
          }
        }
      })
    : null;

  const handleOctaveChange = () => {
    const nextOctave = Number(editOctSel?.value) || 4;
    const deltaOct = nextOctave - lastOctave;
    lastOctave = nextOctave;

    if (deltaOct !== 0 && manualMelody.length) {
      const shifted = transposeMelody(manualMelody, deltaOct * 12);
      if (shifted !== manualMelody) {
        saveUndo();
        manualMelodyEdited = true;
        manualMelody = shifted;
      }
    }

    if (pianoHighway) {
      const span = Number(hwOctSpanSel?.value) || 2;
      const start = Math.max(1, Math.min(6, nextOctave - Math.floor(span / 2)));
      pianoHighway.setWindow({ octaveStart: start, octaveSpan: span });
      if (hwOctStartSel && [...hwOctStartSel.options].some(o => Number(o.value) === start)) {
        hwOctStartSel.value = String(start);
      }
    }

    refreshAll();
  };

  function saveUndo() {
    const history = pushUndoSnapshot(undoStack, manualMelody);
    undoStack = history.undoStack;
    redoStack = history.redoStack;
  }

  function currentList() {
    return manualMelody.length ? manualMelody : melody;
  }

  function hideMidiTrackSelector() {
    importedTracks = [];
    if (midiTrackSel) {
      midiTrackSel.innerHTML = '';
      midiTrackSel.style.display = 'none';
    }
  }

  function renderPresetOptions(selectedId = '') {
    if (!presetSel) return;
    const presets = store.get('presets') || [];
    const hasPresets = presets.length > 0;

    presetSel.innerHTML = hasPresets
      ? presets.map(p => {
          const chordsCount = Array.isArray(p.progression) ? p.progression.length : 0;
          const notesCount = Array.isArray(p.melody) ? p.melody.length : 0;
          return `<option value="${p.id}">${p.name} (${chordsCount} ac · ${notesCount} n)</option>`;
        }).join('')
      : '<option value="">Nenhum preset salvo</option>';

    if (selectedId && presets.some(p => p.id === selectedId)) {
      presetSel.value = selectedId;
    }

    presetSel.disabled = !hasPresets;
    if (loadPresetBtn) loadPresetBtn.disabled = !hasPresets;
    if (deletePresetBtn) deletePresetBtn.disabled = !hasPresets;
  }

  function renderNoteEditor() {
    if (!hwEditorEl) return;
    const list = currentList();
    if (selectedNoteIndex === null || !list[selectedNoteIndex]) {
      hwEditorEl.style.display = 'none';
      hwEditorEl.innerHTML = '';
      return;
    }

    const n = list[selectedNoteIndex];
    const { accidental: acc } = selectHarmonyContext(store);
    const label = n.type === 'rest'
      ? 'Pausa'
      : `${noteName(n.pitch % 12, acc)}${Math.floor(n.pitch / 12) - 1}`;

    hwEditorEl.style.display = 'flex';
    hwEditorEl.innerHTML = `
      <span style="font-size:0.82rem;"><strong>Editando #${selectedNoteIndex + 1} (${label})</strong></span>
      ${n.type !== 'rest' ? `
        <button id="hwPitchDown" type="button">−1 st</button>
        <button id="hwPitchUp" type="button">+1 st</button>
        <select id="hwHandSel" title="Mão">
          <option value="rh" ${(n.hand || (n.pitch < 60 ? 'lh' : 'rh')) === 'rh' ? 'selected' : ''}>MD</option>
          <option value="lh" ${(n.hand || (n.pitch < 60 ? 'lh' : 'rh')) === 'lh' ? 'selected' : ''}>ME</option>
        </select>
      ` : ''}
      <select id="hwDurSel" title="Duração">
        ${[0.5, 1, 1.5, 2, 4].map(d => `<option value="${d}" ${Number(n.duration) === d ? 'selected' : ''}>${d} t</option>`).join('')}
      </select>
      <select id="hwBarSel" title="Compasso">
        ${[0, 1, 2, 3].map(b => `<option value="${b}" ${Number(n.bar) === b ? 'selected' : ''}>C${b + 1}</option>`).join('')}
      </select>
      <button id="hwCloseEditor" type="button">Fechar</button>
    `;

    const applyPatch = patch => {
      saveUndo();
      manualMelodyEdited = true;
      manualMelody = updateMelodyNote(currentList(), selectedNoteIndex, patch);
      refreshAll();
    };

    hwEditorEl.querySelector('#hwPitchDown')?.addEventListener('click', () => applyPatch({ pitch: n.pitch - 1 }));
    hwEditorEl.querySelector('#hwPitchUp')?.addEventListener('click', () => applyPatch({ pitch: n.pitch + 1 }));
    hwEditorEl.querySelector('#hwHandSel')?.addEventListener('change', e => applyPatch({ hand: e.target.value }));
    hwEditorEl.querySelector('#hwDurSel')?.addEventListener('change', e => applyPatch({ duration: Number(e.target.value) }));
    hwEditorEl.querySelector('#hwBarSel')?.addEventListener('change', e => applyPatch({ bar: Number(e.target.value) }));
    hwEditorEl.querySelector('#hwCloseEditor')?.addEventListener('click', () => {
      selectedNoteIndex = null;
      renderNoteEditor();
    });
  }

  function createMelody() {
    const { key, mode } = selectHarmonyContext(store);
    const progression = selectProgression(store);
    const generated = assignHandsBySplit(generateMelody({
      key,
      mode,
      progression,
      useProgression: Boolean(useProgChk?.checked),
      bars: Number(barsSel?.value) || 4,
      density: Number(densitySel?.value) || 4,
      octave: Number(editOctSel?.value) || 4
    }));

    melody = generated;
    manualMelody = cloneMelody(generated);
    undoStack = [];
    redoStack = [];
    manualMelodyEdited = false;
    lastInsertedIndex = null;
    selectedNoteIndex = null;
    hideMidiTrackSelector();
    refreshAll();
  }

  function renderMelodyViz() {
    const { accidental: acc } = selectHarmonyContext(store);
    const list = sortMelody(currentList());

    pianoHighway?.setData(list, { autoFit: true });

    if (vizEl) {
      vizEl.innerHTML = list.map((n, i) =>
        n.type === 'rest'
          ? `<div class="bar${lastInsertedIndex === i ? ' just-added' : ''}" data-i="${i}" style="height:40px;opacity:.5;cursor:pointer;" title="Clique para editar"><span>Ⅱ</span></div>`
          : `<div class="bar${lastInsertedIndex === i ? ' just-added' : ''}" data-i="${i}" style="height:${35 + (n.pitch % 12) * 7}px;cursor:pointer;" title="Clique para editar"><span>${noteName(n.pitch % 12, acc)}</span></div>`
      ).join('');

      vizEl.querySelectorAll('.bar').forEach(el => {
        el.addEventListener('click', () => {
          selectedNoteIndex = Number(el.dataset.i);
          renderNoteEditor();
        });
      });
    }

    if (notesEl) {
      notesEl.innerHTML = list.map((n, i) =>
        `<span class="pill" data-i="${i}" style="cursor:pointer;" title="Clique para editar">${n.type === 'rest' ? 'Ⅱ Pausa' : noteName(n.pitch % 12, acc)} · C${n.bar + 1} T${n.beat + 1}</span>`
      ).join('');

      notesEl.querySelectorAll('.pill').forEach(el => {
        el.addEventListener('click', () => {
          selectedNoteIndex = Number(el.dataset.i);
          renderNoteEditor();
        });
      });
    }

    renderNoteEditor();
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
            selectedNoteIndex = null;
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
            selectedNoteIndex = null;
            refreshAll();
          }
        });
      });
    }
  }

  function highlightToken(index = null) {
    pianoHighway?.setData(sortMelody(currentList()), { activeIndex: index, autoFit: true });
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
    updateManualMelody(store, manualMelody);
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
    if (contextUndoStack.length) {
      const snap = contextUndoStack.pop();
      redoStack = [...redoStack, cloneMelody(manualMelody)];
      manualMelody = cloneMelody(snap.manualMelody || []);
      restoreSnapshot(store, snap);
      manualMelodyEdited = true;
      lastInsertedIndex = null;
      selectedNoteIndex = null;
      refreshAll();
      return;
    }
    if (!undoStack.length) return;
    redoStack = [...redoStack, cloneMelody(manualMelody)];
    manualMelody = undoStack.pop();
    manualMelodyEdited = true;
    lastInsertedIndex = null;
    selectedNoteIndex = null;
    refreshAll();
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    undoStack = [...undoStack, cloneMelody(manualMelody)];
    manualMelody = redoStack.pop();
    manualMelodyEdited = true;
    lastInsertedIndex = null;
    selectedNoteIndex = null;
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
    selectedNoteIndex = null;
    hideMidiTrackSelector();
    refreshAll();
  };

  const handleSelectMidiTrack = () => {
    const idx = Number(midiTrackSel?.value);
    const chosen = importedTracks.find(t => t.originalIndex === idx);
    if (!chosen) return;
    saveUndo();
    manualMelodyEdited = true;
    manualMelody = assignHandsBySplit(convertTrackToMelody(chosen.notes));
    lastInsertedIndex = manualMelody.length ? manualMelody.length - 1 : null;
    selectedNoteIndex = null;
    refreshAll();
  };

  const handleImportMidi = async () => {
    try {
      const result = await promptMidiImport();
      if (!result || !result.melody.length) return;
      saveUndo();
      manualMelodyEdited = true;
      manualMelody = assignHandsBySplit(result.melody);
      lastInsertedIndex = manualMelody.length - 1;
      selectedNoteIndex = null;
      if (result.bpm) setHarmonyContext(store, { bpm: result.bpm });

      const playbackModeSel = container.querySelector('#compositionPlaybackMode');
      if (playbackModeSel) playbackModeSel.value = 'melody';

      importedTracks = (result.tracks || [])
        .map((tr, originalIndex) => ({ ...tr, originalIndex }))
        .filter(tr => tr.notes.length > 0);

      if (midiTrackSel) {
        if (importedTracks.length > 1) {
          midiTrackSel.innerHTML = importedTracks
            .map(tr => {
              const label = tr.name || `Faixa ${tr.originalIndex + 1}`;
              return `<option value="${tr.originalIndex}">${label} (${tr.notes.length} notas)</option>`;
            })
            .join('');
          midiTrackSel.value = String(result.selectedTrackIndex);
          midiTrackSel.style.display = '';
        } else {
          midiTrackSel.innerHTML = '';
          midiTrackSel.style.display = 'none';
        }
      }

      refreshAll();
    } catch (err) {
      console.error('Erro ao importar MIDI:', err);
    }
  };

  const handleSavePreset = () => {
    const defaultName = `Ideia ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    const name = window.prompt('Nome do preset:', defaultName);
    if (name === null) return;
    const saved = savePreset(store, { name, melody: currentList() });
    renderPresetOptions(saved.id);
  };

  const handleLoadPreset = () => {
    const id = presetSel?.value;
    if (!id) return;
    contextUndoStack.push({
      key: store.get('key'),
      mode: store.get('mode'),
      accidental: store.get('accidental'),
      bpm: store.get('bpm'),
      progression: store.get('progression'),
      manualMelody: cloneMelody(manualMelody)
    });
    const preset = loadPreset(store, id);
    if (!preset) {
      contextUndoStack.pop();
      return;
    }
    saveUndo();
    manualMelodyEdited = true;
    manualMelody = Array.isArray(preset.melody) ? cloneMelody(preset.melody) : [];
    lastInsertedIndex = manualMelody.length ? manualMelody.length - 1 : null;
    selectedNoteIndex = null;
    hideMidiTrackSelector();
    refreshAll();
  };

  const handleDeletePreset = () => {
    const id = presetSel?.value;
    if (!id) return;
    deletePreset(store, id);
    renderPresetOptions();
  };

  const handleHwWindowChange = () => {
    pianoHighway?.setWindow({
      octaveStart: Number(hwOctStartSel?.value) || 3,
      octaveSpan: Number(hwOctSpanSel?.value) || 2
    });
  };

  const handleHwStudyToggle = () => {
    if (!pianoHighway || !hwStudyBtn) return;
    const next = !pianoHighway.studyMode;
    pianoHighway.setStudyMode(next);
    hwStudyBtn.setAttribute('aria-pressed', String(next));
    hwStudyBtn.textContent = next ? '⏹ Sair do estudo' : '🎯 Modo estudo';
    if (hwStatusEl) {
      hwStatusEl.textContent = next
        ? 'Modo estudo ativo: clique na tecla destacada em amarelo para avançar.'
        : 'Clique nas teclas do piano roll para ouvir ou treinar no modo estudo.';
    }
  };

  const handleResize = () => pianoHighway?.resize();

  const controlEls = [editBarSel, editBeatSel, editDurSel, barsSel, densitySel, useProgChk];

  generateBtn?.addEventListener('click', createMelody);
  controlEls.forEach(el => el?.addEventListener('change', refreshAll));
  editOctSel?.addEventListener('change', handleOctaveChange);
  insertRestBtn?.addEventListener('click', handleInsertRest);
  undoBtn?.addEventListener('click', handleUndo);
  redoBtn?.addEventListener('click', handleRedo);
  transposeDownBtn?.addEventListener('click', handleTransposeDown);
  transposeUpBtn?.addEventListener('click', handleTransposeUp);
  clearManualBtn?.addEventListener('click', handleClearManual);
  importMidiBtn?.addEventListener('click', handleImportMidi);
  midiTrackSel?.addEventListener('change', handleSelectMidiTrack);
  savePresetBtn?.addEventListener('click', handleSavePreset);
  loadPresetBtn?.addEventListener('click', handleLoadPreset);
  deletePresetBtn?.addEventListener('click', handleDeletePreset);
  hwOctStartSel?.addEventListener('change', handleHwWindowChange);
  hwOctSpanSel?.addEventListener('change', handleHwWindowChange);
  hwStudyBtn?.addEventListener('click', handleHwStudyToggle);
  window.addEventListener('resize', handleResize);

  const unsub = store.subscribe(['key', 'mode', 'accidental', 'progression', 'presets'], (state, changedKey) => {
    if (changedKey === 'presets') {
      renderPresetOptions(presetSel?.value);
      return;
    }
    const harmonyChanged = state.key !== lastHarmonyContext.key || state.mode !== lastHarmonyContext.mode;
    lastHarmonyContext = { key: state.key, mode: state.mode };
    if (harmonyChanged && !manualMelodyEdited) createMelody();
    else refreshAll();
  });

  compositionPlayer = mountCompositionPlayer(container, {
    getMelody: currentList,
    onHighlightMelody: highlightToken
  });
  renderPresetOptions();
  if (manualMelody.length) {
    refreshAll();
  } else {
    createMelody();
  }

  return {
    stopPlayback: compositionPlayer.stopPlayback,
    destroy: () => {
      fsWheel.destroy();
      pianoHighway?.destroy();
      compositionPlayer.destroy();
      unsub();
      window.removeEventListener('resize', handleResize);
      generateBtn?.removeEventListener('click', createMelody);
      controlEls.forEach(el => el?.removeEventListener('change', refreshAll));
      editOctSel?.removeEventListener('change', handleOctaveChange);
      insertRestBtn?.removeEventListener('click', handleInsertRest);
      undoBtn?.removeEventListener('click', handleUndo);
      redoBtn?.removeEventListener('click', handleRedo);
      transposeDownBtn?.removeEventListener('click', handleTransposeDown);
      transposeUpBtn?.removeEventListener('click', handleTransposeUp);
      clearManualBtn?.removeEventListener('click', handleClearManual);
      importMidiBtn?.removeEventListener('click', handleImportMidi);
      midiTrackSel?.removeEventListener('change', handleSelectMidiTrack);
      savePresetBtn?.removeEventListener('click', handleSavePreset);
      loadPresetBtn?.removeEventListener('click', handleLoadPreset);
      deletePresetBtn?.removeEventListener('click', handleDeletePreset);
      hwOctStartSel?.removeEventListener('change', handleHwWindowChange);
      hwOctSpanSel?.removeEventListener('change', handleHwWindowChange);
      hwStudyBtn?.removeEventListener('click', handleHwStudyToggle);
    }
  };
}
