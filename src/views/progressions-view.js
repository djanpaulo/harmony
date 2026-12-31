import { store as defaultStore } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import {
  getDiatonicChords,
  classifyHarmonicFunction,
  detectCadences
} from '../core/music-theory.js';
import { updateProgression, sendProgressionToBass } from '../core/state/actions.js';
import {
  selectHarmonyContext,
  selectProgression,
  selectPreferences
} from '../core/state/selectors.js';
import { getSuggestedNextChords } from '../domains/composition/chord-suggestions.js';
import { getHarmonicSubstitutions } from '../domains/composition/harmonic-substitutions.js';
import { downloadMidi } from '../domains/export/midi-exporter.js';
import { buildCompositionTimeline } from './composition-player.js';

const PRESETS = {
  pop:       [0, 4, 5, 3], // I · V · vi · IV
  emotional: [5, 3, 0, 4], // vi · IV · I · V
  classic:   [0, 5, 1, 4], // I · vi · ii · V
  jazz:      [1, 4, 0, 5], // ii · V · I · vi
  minor:     [0, 5, 2, 6], // i · VI · III · VII
  blues:     [0, 3, 0, 4]  // I · IV · I · V
};

export function mountProgressionsView(container, { store = defaultStore } = {}) {
  const $ = sel => container.querySelector(sel);

  const presetSel = $('#preset');
  const seqEl = $('#sequence');
  const chordsEl = $('#progChords');
  const statusEl = $('#progStatus');
  const loadPresetBtn = $('#loadPreset');
  const clearProgBtn = $('#clearProg');
  const sendProgToBassBtn = $('#sendProgToBass');

  const initialHarmony = selectHarmonyContext(store);
  let lastHarmonyContext = {
    key: initialHarmony.key,
    mode: initialHarmony.mode,
    accidental: initialHarmony.accidental
  };

  // Estado do mini-player da harmonia
  let playTimers = [];
  let activeSources = new Set();
  let isPlaying = false;
  let playBtn = null;
  let stopBtn = null;
  let exportBtn = null;

  function ensurePlayerControls() {
    if (!seqEl || !seqEl.parentElement) return;
    let bar = container.querySelector('#harmonyPlayerBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'harmonyPlayerBar';
      bar.className = 'row harmony-player-bar';
      bar.innerHTML = `
        <button id="playHarmonyProg" type="button" class="primary">▶ Tocar progressão</button>
        <button id="stopHarmonyProg" type="button" disabled>■ Parar</button>
        <button id="exportHarmonyMidi" type="button">⬇ Exportar .mid</button>
      `;
      seqEl.insertAdjacentElement('afterend', bar);
    }
    playBtn = bar.querySelector('#playHarmonyProg');
    stopBtn = bar.querySelector('#stopHarmonyProg');
    exportBtn = bar.querySelector('#exportHarmonyMidi');
  }

  function syncPlayerButtons() {
    const hasChords = selectProgression(store).length > 0;
    if (playBtn) playBtn.disabled = isPlaying || !hasChords;
    if (stopBtn) stopBtn.disabled = !isPlaying;
    if (exportBtn) exportBtn.disabled = !hasChords;
  }

  function handleExportMidi() {
    const progression = selectProgression(store);
    if (!progression.length) {
      if (statusEl) statusEl.textContent = 'Adicione pelo menos um acorde antes de exportar.';
      return;
    }
    const { bpm } = selectHarmonyContext(store);
    downloadMidi({
      progression,
      melody: [],
      bpm,
      voiceLeading: true
    }, 'harmonia-lab-harmonia.mid');
    if (statusEl) statusEl.textContent = 'Arquivo MIDI da harmonia exportado.';
  }

  function setPlayingHighlight(index = null) {
    if (!seqEl) return;
    seqEl.querySelectorAll('.seqitem').forEach((el, i) => {
      el.classList.toggle('playing', index !== null && i === index);
    });
  }

  function stopPlayback({ silent = false } = {}) {
    playTimers.forEach(clearTimeout);
    playTimers = [];
    if (activeSources.size) {
      audioEngine.stopSources([...activeSources]);
      activeSources.clear();
    }
    const wasPlaying = isPlaying;
    isPlaying = false;
    setPlayingHighlight(null);
    syncPlayerButtons();
    if (wasPlaying && !silent && statusEl) {
      statusEl.textContent = 'Reprodução da progressão parada.';
    }
  }

  async function startPlayback() {
    const progression = selectProgression(store);
    if (!progression.length) {
      if (statusEl) statusEl.textContent = 'Adicione pelo menos um acorde antes de reproduzir.';
      return;
    }

    stopPlayback({ silent: true });
    const context = await audioEngine.ensure();
    if (!context || context.state !== 'running') {
      if (statusEl) statusEl.textContent = 'Áudio indisponível. Verifique a saída de áudio do navegador.';
      return;
    }

    const { bpm } = selectHarmonyContext(store);
    const { globalVoice: voice } = selectPreferences(store);
    const timeline = buildCompositionTimeline({
      mode: 'harmony',
      progression,
      melody: [],
      bpm,
      bars: progression.length,
      voiceLeading: true
    });

    if (!timeline.events.length) return;

    isPlaying = true;
    syncPlayerButtons();
    if (statusEl) statusEl.textContent = `Reproduzindo progressão a ${timeline.bpm} BPM.`;

    timeline.events.forEach(event => {
      const startId = setTimeout(() => {
        if (!isPlaying) return;
        const durationSec = Math.max(0.1, event.durationMs / 1000);
        event.midis.forEach(midi => {
          const sources = playKeyboardNote(midi, { duration: durationSec, voice });
          sources?.forEach(src => activeSources.add(src));
        });
        setPlayingHighlight(event.index);
      }, Math.max(0, event.atMs));
      playTimers.push(startId);
    });

    playTimers.push(setTimeout(() => {
      isPlaying = false;
      playTimers = [];
      activeSources.clear();
      setPlayingHighlight(null);
      syncPlayerButtons();
      if (statusEl) statusEl.textContent = 'Reprodução da progressão concluída.';
    }, timeline.durationMs + 40));
  }

  function renderAvailableChords() {
    if (!chordsEl) return;
    const { key, mode, accidental } = selectHarmonyContext(store);
    const prog = selectProgression(store);
    const diatonic = getDiatonicChords(key, mode, accidental);
    const suggestions = getSuggestedNextChords(prog, diatonic, mode);
    const suggestionMap = new Map(suggestions.map(s => [s.degreeIndex, s.label]));

    chordsEl.innerHTML = diatonic
      .map((c, i) => {
        const hint = suggestionMap.get(i);
        const fn = classifyHarmonicFunction({ ...c, degreeIndex: i }, key, mode);
        return `
          <button type="button" class="chord${hint ? ' suggested' : ''}" data-i="${i}" title="Função tonal: ${fn.label}${hint ? ` · Sugestão: ${hint}` : ''}">
            <b>${c.name}</b>
            <small>${c.degree} · <strong>${fn.code}</strong>${hint ? ` · ${hint}` : ''}</small>
          </button>`;
      })
      .join('');

    chordsEl.querySelectorAll('button').forEach((btn, i) => {
      btn.addEventListener('click', () => {
        const next = [...selectProgression(store), { ...diatonic[i], degreeIndex: i }];
        updateProgression(store, next);
        if (statusEl) statusEl.textContent = '';
      });
    });

    let subEl = container.querySelector('#progSubstitutions');
    if (!subEl && chordsEl.parentElement) {
      subEl = document.createElement('div');
      subEl.id = 'progSubstitutions';
      subEl.className = 'substitutions-panel';
      chordsEl.insertAdjacentElement('afterend', subEl);
    }

    if (subEl) {
      const subs = getHarmonicSubstitutions(key, mode, accidental);
      const groups = [
        { title: 'Dominantes secundários', items: subs.secondaryDominants },
        { title: 'Diminutos de passagem', items: subs.passingDiminished },
        { title: 'Empréstimo modal', items: subs.modalInterchange }
      ].filter(g => g.items.length);

      subEl.innerHTML = groups.map(group => `
        <div class="sub-group">
          <div class="field-label">${group.title}</div>
          <div class="cards sub-cards">
            ${group.items.map((c, idx) => `
              <button
                type="button"
                class="chord sub-chord"
                data-group="${group.title}"
                data-idx="${idx}"
                title="${c.category}: ${c.hint}"
              >
                <b>${c.name}</b>
                <small>${c.degree} · ${c.hint}</small>
              </button>`).join('')}
          </div>
        </div>
      `).join('');

      subEl.querySelectorAll('.sub-chord').forEach(btn => {
        btn.addEventListener('click', () => {
          const group = groups.find(g => g.title === btn.dataset.group);
          const chord = group?.items[Number(btn.dataset.idx)];
          if (!chord) return;
          const next = [...selectProgression(store), { ...chord }];
          updateProgression(store, next);
          if (statusEl) statusEl.textContent = '';
        });
      });
    }
  }

  function renderCadenceSummary() {
    const { key, mode } = selectHarmonyContext(store);
    const prog = selectProgression(store);
    const anchor = container.querySelector('#harmonyPlayerBar') || seqEl;
    if (!anchor || !anchor.parentElement) return;

    let cadenceEl = container.querySelector('#cadenceSummary');
    if (!cadenceEl) {
      cadenceEl = document.createElement('div');
      cadenceEl.id = 'cadenceSummary';
      cadenceEl.className = 'hint';
      cadenceEl.style.cssText = 'margin-top:8px;font-size:0.88rem;';
      anchor.insertAdjacentElement('afterend', cadenceEl);
    }

    const cadences = detectCadences(prog, key, mode);
    if (!prog.length) {
      cadenceEl.innerHTML = '';
      cadenceEl.hidden = true;
      return;
    }

    cadenceEl.hidden = false;
    if (!cadences.length) {
      cadenceEl.innerHTML = '<strong>Cadências:</strong> nenhuma cadência clássica detectada ainda (tente V–I, ii–V–I, IV–I ou V–vi).';
      return;
    }

    cadenceEl.innerHTML = `<strong>Cadências detectadas:</strong> ` + cadences
      .map(c => `<span style="margin-right:10px;">${c.label} <small>(${c.chords})</small></span>`)
      .join('');
  }

  function renderSequence() {
    if (!seqEl) return;
    const { key, mode } = selectHarmonyContext(store);
    const prog = selectProgression(store);

    if (!prog.length) {
      seqEl.innerHTML = '<span class="muted">Adicione acordes abaixo ou carregue uma sugestão…</span>';
      renderCadenceSummary();
      syncPlayerButtons();
      return;
    }

    seqEl.innerHTML = prog
      .map((c, i) => {
        const fn = classifyHarmonicFunction(c, key, mode);
        return `<span class="seqitem" data-i="${i}" role="button" tabindex="0" title="Função: ${fn.label} · Toque para remover">${c.name}<small>${c.degree} · ${fn.code}</small></span>`;
      })
      .join('');

    seqEl.querySelectorAll('.seqitem').forEach(el => {
      const remove = () => {
        const idx = Number(el.dataset.i);
        const next = selectProgression(store).filter((_, i) => i !== idx);
        updateProgression(store, next);
      };
      el.addEventListener('click', remove);
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          remove();
        }
      });
    });

    renderCadenceSummary();
    syncPlayerButtons();
  }

  function loadPreset() {
    const { key, mode, accidental } = selectHarmonyContext(store);
    const diatonic = getDiatonicChords(key, mode, accidental);
    const indices = PRESETS[presetSel?.value] || PRESETS.pop;
    const prog = indices.map(i => {
      const degreeIndex = i % diatonic.length;
      return { ...diatonic[degreeIndex], degreeIndex };
    });
    updateProgression(store, prog);
    if (statusEl) statusEl.textContent = '';
  }

  const handleClear = () => {
    stopPlayback({ silent: true });
    updateProgression(store, []);
  };

  const handleSendToBass = () => {
    stopPlayback({ silent: true });
    const sent = sendProgressionToBass(store);
    if (!sent && statusEl) {
      statusEl.textContent = 'Adicione pelo menos um acorde antes de enviar para o baixo.';
    }
  };

  const handleStopClick = () => stopPlayback();

  ensurePlayerControls();
  playBtn?.addEventListener('click', startPlayback);
  stopBtn?.addEventListener('click', handleStopClick);
  exportBtn?.addEventListener('click', handleExportMidi);
  loadPresetBtn?.addEventListener('click', loadPreset);
  clearProgBtn?.addEventListener('click', handleClear);
  sendProgToBassBtn?.addEventListener('click', handleSendToBass);

  const unsub = store.subscribe(['key', 'mode', 'accidental', 'progression', 'bpm', 'globalVoice'], (state, changedKey) => {
    if (changedKey === 'progression') {
      stopPlayback({ silent: true });
      renderSequence();
      renderAvailableChords();
      return;
    }

    if (changedKey === 'bpm' || changedKey === 'globalVoice') {
      if (isPlaying) stopPlayback({ silent: true });
      return;
    }

    if (changedKey === 'key' || changedKey === 'mode' || changedKey === 'accidental') {
      stopPlayback({ silent: true });
      const contextChanged =
        state.key !== lastHarmonyContext.key ||
        state.mode !== lastHarmonyContext.mode ||
        state.accidental !== lastHarmonyContext.accidental;
      const previousScale = getDiatonicChords(
        lastHarmonyContext.key,
        lastHarmonyContext.mode,
        lastHarmonyContext.accidental
      );
      const currentScale = getDiatonicChords(state.key, state.mode, state.accidental);
      lastHarmonyContext = {
        key: state.key,
        mode: state.mode,
        accidental: state.accidental
      };

      if (contextChanged && state.progression.length && currentScale.length) {
        const progression = state.progression.map(chord => {
          const previousIndex = Number.isInteger(chord.degreeIndex)
            ? chord.degreeIndex
            : previousScale.findIndex(item => item.root === chord.root && item.quality === chord.quality);
          const degreeIndex = previousIndex >= 0 ? previousIndex % currentScale.length : -1;
          return degreeIndex >= 0
            ? { ...currentScale[degreeIndex], degreeIndex }
            : chord;
        });
        updateProgression(store, progression);
      }

      renderAvailableChords();
    }

    renderSequence();
  });

  renderAvailableChords();
  if (!selectProgression(store).length) loadPreset();
  else renderSequence();

  return {
    stopPlayback: () => stopPlayback({ silent: true }),
    destroy: () => {
      stopPlayback({ silent: true });
      unsub();
      playBtn?.removeEventListener('click', startPlayback);
      stopBtn?.removeEventListener('click', handleStopClick);
      exportBtn?.removeEventListener('click', handleExportMidi);
      loadPresetBtn?.removeEventListener('click', loadPreset);
      clearProgBtn?.removeEventListener('click', handleClear);
      sendProgToBassBtn?.removeEventListener('click', handleSendToBass);
    }
  };
}