import { store as defaultStore } from '../../core/store.js';
import { BASS_REAL_SHAPES, getBassStrings, generateBassPattern } from '../../generators/bass-gen.js';
import { BassHighwayRenderer } from '../../components/bass-highway.js';
import { attachFullscreenToggle } from '../../components/fullscreen-toggle.js';
import { updateBassSettings } from '../../core/state/actions.js';
import {
  selectBassConfig,
  selectHarmonyContext,
  selectProgression
} from '../../core/state/selectors.js';
import {
  clampBpm,
  getModuleLabel,
  getSubstylesForModule,
  formatExerciseStatus
} from '../../domains/bass/bass-exercise.js';
import { createBassFretboardView } from './fretboard-view.js';
import { createBassPlaybackControls } from './playback-controls.js';

function mapScaleModeToBassQuality(mode, qualitySelect) {
  const m = String(mode || '').toLowerCase();
  const options = qualitySelect ? [...qualitySelect.options].map(o => o.value) : [];
  const pick = (...candidates) => candidates.find(c => !options.length || options.includes(c)) || candidates[0];

  if (m === 'locrian') return pick('m7b5', 'dim', 'minor', 'min');
  if (m === 'mixolydian') return pick('7', 'dom7', 'major', 'maj');
  if (['minor', 'harmonic', 'melodic', 'dorian', 'phrygian', 'pentminor', 'blues'].includes(m)) {
    return pick('minor', 'min', 'm');
  }
  return pick('major', 'maj');
}

const MODE_LABELS_PT = {
  major: 'Maior (Jônio)',
  minor: 'Menor natural (Eólio)',
  harmonic: 'Menor harmônica',
  melodic: 'Menor melódica',
  dorian: 'Dórico',
  phrygian: 'Frígio',
  lydian: 'Lídio',
  mixolydian: 'Mixolídio',
  locrian: 'Lócrio',
  pentMajor: 'Pentatônica maior',
  pentMinor: 'Pentatônica menor',
  blues: 'Blues'
};

export function mountBassView(container, { store = defaultStore } = {}) {
  const $ = sel => container.querySelector(sel);

  const initialCount = Number(selectBassConfig(store).stringCount) === 4 ? 4 : 5;
  const canvas = $('#bassHighwayCanvas');
  const highway = canvas ? new BassHighwayRenderer(canvas, getBassStrings(initialCount)) : null;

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

  // Tela cheia para o braço interativo e para a tablatura dinâmica/highway
  const fretboardWrap = $('#bassFretboard')?.parentElement || $('#bassFretboard');
  const highwayWrap = canvas?.parentElement || canvas;

  const fsFretboard = attachFullscreenToggle(fretboardWrap, {
    label: 'Braço do baixo em tela cheia',
    exitLabel: 'Sair da tela cheia'
  });

  const fsHighway = attachFullscreenToggle(highwayWrap, {
    label: 'Tablatura dinâmica em tela cheia',
    exitLabel: 'Sair da tela cheia',
    onToggle: () => {
      requestAnimationFrame(() => {
        highway?.resize();
        drawHighway(playback?.scheduler?.tickIndex || 0);
      });
    }
  });

  // Injeta o botão "Formas reais" (EX-07 - ScaleSpace) na barra de módulos se não existir no HTML
  const moduleBar = $('#bassModuleBar');
  if (moduleBar && !moduleBar.querySelector('[data-mod="real_shapes"]')) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bass-mod-btn';
    btn.dataset.mod = 'real_shapes';
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = 'Formas reais (R+5 / R+10)';
    moduleBar.append(btn);
  }

  // Injeta o seletor de 4/5 cordas na grade de configuração se não existir no HTML
  const configGrid = container.querySelector('.bass-config-grid');
  let stringCountEl = $('#bassStringCount');
  if (!stringCountEl && configGrid) {
    const field = document.createElement('div');
    field.className = 'field';
    field.innerHTML = `
      <label for="bassStringCount">CORDAS</label>
      <select id="bassStringCount">
        <option value="5">5 cordas (B–E–A–D–G)</option>
        <option value="4">4 cordas (E–A–D–G)</option>
      </select>`;
    configGrid.prepend(field);
    stringCountEl = field.querySelector('#bassStringCount');
  }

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

  // Label discreto do modo vindo do contexto global (EX-10)
  const nameElHeader = $('#bassExerciseName');
  let modeBadgeEl = $('#bassModeBadge');
  if (!modeBadgeEl && nameElHeader?.parentElement) {
    modeBadgeEl = document.createElement('span');
    modeBadgeEl.id = 'bassModeBadge';
    modeBadgeEl.style.cssText = 'display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;font-size:0.78rem;opacity:0.85;border:1px solid currentColor;vertical-align:middle;';
    nameElHeader.insertAdjacentElement('afterend', modeBadgeEl);
  }

  function syncStringLabels(stringCount) {
    const count = Number(stringCount) === 4 ? 4 : 5;
    const eyebrow = container.querySelector('.eyebrow');
    if (eyebrow) {
      eyebrow.textContent = count === 4
        ? 'CONTRABAIXO · 4 CORDAS (E–A–D–G) · ESTÚDIO INTERATIVO'
        : 'CONTRABAIXO · 5 CORDAS (B–E–A–D–G) · ESTÚDIO INTERATIVO';
    }
    const sectionTitle = container.querySelector('.bass-section-heading h3');
    if (sectionTitle) {
      sectionTitle.textContent = `Braço interativo (${count} cordas)`;
    }
    const badge = container.querySelector('.bass-tuning-badge');
    if (badge) {
      badge.textContent = count === 4 ? 'G · D · A · E' : 'G · D · A · E · B';
    }
  }

  function syncFromGlobalHarmony() {
    const bass = selectBassConfig(store);
    const hasCustomChords = Array.isArray(bass.customChords) && bass.customChords.length > 0;
    if (hasCustomChords) return;

    const harmony = selectHarmonyContext(store);
    const qualityEl = $('#bassQuality');
    const nextQuality = mapScaleModeToBassQuality(harmony.mode, qualityEl);
    const patch = {};

    if (Number(bass.key) !== Number(harmony.key)) patch.key = Number(harmony.key);
    if (bass.quality !== nextQuality) patch.quality = nextQuality;
    if (Object.keys(patch).length) {
      patch.transpose = 0;
      updateBassSettings(store, patch);
    }
  }

  function syncExerciseControls() {
    const bass = selectBassConfig(store);
    const stringCount = Number(bass.stringCount) === 4 ? 4 : 5;
    const keyEl = $('#bassKey');
    const qualityEl = $('#bassQuality');
    const levelEl = $('#bassLevel');
    const tsEl = $('#bassTimeSignature');
    const noteDisplayEl = $('#bassNoteDisplay');

    if (stringCountEl) stringCountEl.value = String(stringCount);
    if (keyEl) keyEl.value = String(bass.key);
    if (qualityEl) qualityEl.value = bass.quality;
    if (levelEl) levelEl.value = bass.level;
    if (tsEl) tsEl.value = bass.timeSignature;
    if (noteDisplayEl) noteDisplayEl.value = bass.noteDisplayMode || 'notes';

    syncStringLabels(stringCount);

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
    const mod = selectBassConfig(store).module;
    const list = mod === 'real_shapes' ? BASS_REAL_SHAPES : getSubstylesForModule(mod);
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
  function syncModeBadge() {
    if (!modeBadgeEl) return;
    const b = selectBassConfig(store);
    const harmony = selectHarmonyContext(store);
    const hasCustomChords = Array.isArray(b.customChords) && b.customChords.length > 0;
    const modeLabel = MODE_LABELS_PT[harmony.mode] || harmony.mode;
    const isSpecialMode = !['major', 'minor'].includes(harmony.mode);

    if (!hasCustomChords && (b.module === 'real_shapes' || isSpecialMode)) {
      modeBadgeEl.textContent = `Modo: ${modeLabel}`;
      modeBadgeEl.hidden = false;
    } else {
      modeBadgeEl.hidden = true;
    }
  }
  function rebuildPattern() {
    const b = selectBassConfig(store);
    const stringCount = Number(b.stringCount) === 4 ? 4 : 5;
    const strings = getBassStrings(stringCount);

    highway?.setStrings(strings);
    syncStringLabels(stringCount);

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
      variation,
      stringCount
    });

    const nameEl = $('#bassExerciseName');
    if (nameEl) {
      nameEl.textContent = b.module === 'real_shapes'
        ? 'Formas reais (R+5 / R+10 / R+5+10 / R+7+10)'
        : getModuleLabel(b.module);
    }

    syncModeBadge();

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

    fretboard.render(pattern, {
      displayMode: $('#bassNoteDisplay')?.value || 'notes',
      stringCount
    });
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

  listen(stringCountEl, 'change', event => {
    updateBassAndRebuild({ stringCount: Number(event.currentTarget.value) === 4 ? 4 : 5 });
  });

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

  const unsub = store.subscribe(['bass', 'theme', 'key', 'mode'], (_state, key) => {
    if (key === 'theme') {
      highway?.invalidatePalette();
      drawHighway(0);
    } else if (key === 'key' || key === 'mode') {
      syncFromGlobalHarmony();
      syncModeBadge();
    } else if (key === 'bass') {
      syncModuleButtons();
      syncExerciseControls();
      syncSubstyles();
      rebuildPattern();
    }
  });

  const unsubTab = store.subscribe('activeTab', state => {
    if (state.activeTab !== 'baixo5') return;
    syncFromGlobalHarmony();
    syncModeBadge();
    requestAnimationFrame(() => {
      highway?.resize();
      drawHighway(playback.scheduler.tickIndex);
    });
  });

  syncFromGlobalHarmony();
  syncModuleButtons();
  syncSubstyles();
  syncExerciseControls();
  rebuildPattern();

  return {
    destroy: () => {
      cleanupListeners.forEach(fn => fn());
      fsFretboard.destroy();
      fsHighway.destroy();
      playback.destroy();
      unsub();
      unsubTab();
    }
  };
}