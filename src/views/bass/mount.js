import { store as defaultStore } from '../../core/store.js';
import { BASS_STRINGS, generateBassPattern } from '../../generators/bass-gen.js';
import { BassHighwayRenderer } from '../../components/bass-highway.js';
import { updateBassSettings } from '../../core/state/actions.js';
import { selectBassConfig, selectProgression } from '../../core/state/selectors.js';
import {
  clampBpm,
  getModuleLabel,
  getSubstylesForModule,
  formatExerciseStatus
} from '../../domains/bass/bass-exercise.js';
import { createBassFretboardView } from './fretboard-view.js';
import { createBassPlaybackControls } from './playback-controls.js';

export function mountBassView(container, { store = defaultStore } = {}) {
  const $ = sel => container.querySelector(sel);

  const canvas = $('#bassHighwayCanvas');
  const highway = canvas ? new BassHighwayRenderer(canvas, BASS_STRINGS) : null;

  let pattern = null;
  let variation = 0;

  const setStatus = text => {
    const statusEl = $('#bassStatus');
    if (statusEl) statusEl.textContent = text;
  };

  let playback;
  const fretboard = createBassFretboardView(container, {
    onNoteClick: ({ midi }) => playback?.playPreviewNote(midi)
  });

  function drawHighway(curTick = 0) {
    if (!highway || !pattern || !playback) return;
    const c = playback.readControls();
    const range = playback.getLoopRange();
    highway.draw({
      curTick,
      pattern,
      mode: c.tabViewMode,
      bpm: c.bpm,
      aheadSec: c.lookaheadSec,
      ticksPerBar: pattern.ticksPerBar,
      pulseTicks: pattern.pulseTicks,
      loopEnabled: c.loopEnabled,
      loopStart: range.start,
      loopEnd: range.end,
      isPlaying: playback.scheduler.playing
    });
  }

  playback = createBassPlaybackControls(container, {
    getPattern: () => pattern,
    getTimeSignature: () => selectBassConfig(store).timeSignature,
    onHighlightFret: evs => fretboard.highlight(evs),
    onDrawHighway: drawHighway,
    onStatus: setStatus
  });

  // Botão para puxar a progressão atual da aba Harmonia (incluindo substituições)
  const generateBtn = $('#bassGenerate');
  let useHarmonyBtn = $('#bassUseHarmony');
  if (!useHarmonyBtn && generateBtn?.parentElement) {
    useHarmonyBtn = document.createElement('button');
    useHarmonyBtn.id = 'bassUseHarmony';
    useHarmonyBtn.type = 'button';
    useHarmonyBtn.textContent = '↙ Usar Harmonia atual';
    useHarmonyBtn.title = 'Carregar a progressão da aba Harmonia (incluindo substituições)';
    generateBtn.insertAdjacentElement('afterend', useHarmonyBtn);
  }

  function syncExerciseControls() {
    const bass = selectBassConfig(store);
    const keyEl = $('#bassKey');
    const qualityEl = $('#bassQuality');
    const levelEl = $('#bassLevel');
    const tsEl = $('#bassTimeSignature');
    const noteDisplayEl = $('#bassNoteDisplay');

    if (keyEl) keyEl.value = String(bass.key);
    if (qualityEl) qualityEl.value = bass.quality;
    if (levelEl) levelEl.value = bass.level;
    if (tsEl) tsEl.value = bass.timeSignature;
    if (noteDisplayEl) noteDisplayEl.value = bass.noteDisplayMode || 'notes';

    const progression = $('#bassProgression');
    const hasCustomChords = Array.isArray(bass.customChords) && bass.customChords.length > 0;
    if (progression) {
      let customOption = progression.querySelector('option[value="custom"]');
      if (hasCustomChords) {
        if (!customOption) {
          customOption = document.createElement('option');
          customOption.value = 'custom';
          customOption.textContent = 'Progressão recebida';
          progression.append(customOption);
        }
        progression.value = 'custom';
        progression.disabled = true;
      } else {
        customOption?.remove();
        progression.value = bass.progressionId;
        progression.disabled = false;
      }
    }

    if (keyEl) keyEl.disabled = hasCustomChords;
    if (qualityEl) qualityEl.disabled = hasCustomChords;

    const transposeButton = $('#bassTranspose');
    if (transposeButton) {
      const transpose = bass.transpose || 0;
      const unit = transpose === 1 ? 'semitom' : 'semitons';
      transposeButton.setAttribute('aria-label', `Transpor o exercício um semitom acima; transposição atual: ${transpose} ${unit}`);
      transposeButton.title = `Transposição atual: ${transpose} ${unit}`;
    }

    playback.syncSpeedTrainerControls();
  }

  function syncSubstyles() {
    const sel = $('#bassSubstyle');
    if (!sel) return;
    const list = getSubstylesForModule(selectBassConfig(store).module);
    const previous = sel.value;
    sel.innerHTML = list
      ? list.map(x => `<option value="${x.id}">${x.label}</option>`).join('')
      : '<option value="default">Padrão</option>';
    if (list?.some(item => item.id === previous)) sel.value = previous;
    sel.disabled = !list;
    if (sel.parentElement) sel.parentElement.style.opacity = list ? '1' : '0.5';
  }

  function syncModuleButtons() {
    const activeModule = selectBassConfig(store).module;
    container.querySelectorAll('#bassModuleBar .bass-mod-btn').forEach(btn => {
      const active = btn.dataset.mod === activeModule;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
      btn.tabIndex = active ? 0 : -1;
    });
  }

  function rebuildPattern() {
    const b = selectBassConfig(store);
    pattern = generateBassPattern({
      module: b.module,
      key: b.key,
      quality: b.quality,
      progressionId: b.progressionId,
      customChords: b.customChords,
      substyle: $('#bassSubstyle')?.value || 'default',
      level: b.level,
      timeSignature: b.timeSignature,
      transpose: b.transpose,
      variation
    });

    const nameEl = $('#bassExerciseName');
    if (nameEl) nameEl.textContent = getModuleLabel(b.module);

    setStatus(formatExerciseStatus(pattern));

    const tabTitle = $('#bassTabTitle');
    if (tabTitle) {
      const pulseCount = pattern.ticksPerBar / pattern.pulseTicks;
      tabTitle.textContent = `Tablatura dinâmica (${b.timeSignature} · ${pattern.ticksPerBar} ticks/compasso · ${pulseCount} pulsos)`;
    }

    const bpmInput = $('#bassBpm');
    if (bpmInput) bpmInput.value = String(clampBpm(bpmInput.value, 90));

    const startInput = $('#bassLoopStart');
    const endInput = $('#bassLoopEnd');
    if (startInput && endInput) {
      startInput.max = String(pattern.measures);
      endInput.max = String(pattern.measures);
      startInput.value = '1';
      endInput.value = String(pattern.measures);
    }

    fretboard.render(pattern, { displayMode: $('#bassNoteDisplay')?.value || 'notes' });
    drawHighway(0);
  }

  function updateBassAndRebuild(patch) {
    playback.stop({ redraw: false });
    updateBassSettings(store, patch);
  }

  const cleanupListeners = [];
  const listen = (el, type, handler) => {
    if (!el) return;
    el.addEventListener(type, handler);
    cleanupListeners.push(() => el.removeEventListener(type, handler));
  };

  listen(generateBtn, 'click', () => {
    playback.stop({ redraw: false });
    variation++;
    rebuildPattern();
  });

  listen(useHarmonyBtn, 'click', () => {
    const progression = selectProgression(store) || [];
    if (!progression.length) {
      setStatus('Adicione acordes na aba Harmonia antes de importar para o baixo.');
      return;
    }
    variation++;
    updateBassAndRebuild({
      module: 'custom_progression',
      customChords: progression.map(c => ({ root: c.root, quality: c.quality, name: c.name })),
      transpose: 0
    });
  });

  const configSelects = {
    bassKey: 'key',
    bassQuality: 'quality',
    bassProgression: 'progressionId',
    bassLevel: 'level',
    bassTimeSignature: 'timeSignature'
  };
  Object.entries(configSelects).forEach(([id, field]) => {
    listen($(`#${id}`), 'change', event => {
      const value = field === 'key' ? Number(event.currentTarget.value) : event.currentTarget.value;
      updateBassAndRebuild({
        [field]: value,
        ...(field === 'key' ? { transpose: 0 } : {}),
        ...(field === 'progressionId' ? { customChords: null } : {})
      });
    });
  });

  listen($('#bassSubstyle'), 'change', () => {
    playback.stop({ redraw: false });
    variation++;
    rebuildPattern();
  });

  listen($('#bassTranspose'), 'click', () => {
    const current = selectBassConfig(store).transpose || 0;
    updateBassAndRebuild({ transpose: (current + 1) % 12 });
  });

  listen($('#bassNoteDisplay'), 'change', event => {
    updateBassSettings(store, { noteDisplayMode: event.currentTarget.value });
  });

  container.querySelectorAll('#bassModuleBar .bass-mod-btn').forEach(btn => {
    listen(btn, 'click', () => {
      playback.stop({ redraw: false });
      variation++;
      const currentBass = selectBassConfig(store);
      updateBassSettings(store, {
        module: btn.dataset.mod,
        customChords: btn.dataset.mod === 'custom_progression' ? currentBass.customChords : null
      });
    });
  });

  const unsub = store.subscribe(['bass', 'theme'], (_state, key) => {
    if (key === 'theme') {
      highway?.invalidatePalette();
      drawHighway(0);
    } else if (key === 'bass') {
      syncModuleButtons();
      syncExerciseControls();
      syncSubstyles();
      rebuildPattern();
    }
  });

  const unsubTab = store.subscribe('activeTab', state => {
    if (state.activeTab !== 'baixo5') return;
    requestAnimationFrame(() => {
      highway?.resize();
      drawHighway(playback.scheduler.tickIndex);
    });
  });

  syncModuleButtons();
  syncSubstyles();
  syncExerciseControls();
  rebuildPattern();

  return {
    destroy: () => {
      cleanupListeners.forEach(fn => fn());
      playback.destroy();
      unsub();
      unsubTab();
    }
  };
}