import './styles/tokens.css';
import './styles/base.css';
import './styles/modules/wheel.css';
import './styles/modules/diagrams.css';
import './styles/modules/piano-roll.css';
import './styles/modules/bass-studio.css';
import { store } from './core/store.js';
import { audioEngine } from './core/audio/engine.js';
import { playKeyboardNote } from './core/audio/synths.js';

import { mountWheelView } from './views/wheel-view.js';
import { mountScalesView } from './views/scales-view.js';
import { mountChordsView } from './views/chords-view.js';
import { mountProgressionsView } from './views/progressions-view.js';
import { mountMelodyView } from './views/melody-view.js';
import { mountBassView } from './views/bass-view.js';

// Aplica o tema visual no DOM e sincroniza o seletor
function applyTheme(theme) {
  const valid = ['studio-dark', 'studio-light', 'midnight', 'high-contrast'].includes(theme)
    ? theme
    : 'studio-dark';
  document.body.dataset.theme = valid === 'studio-light' ? 'light' : 'dark';
  document.body.dataset.visualTheme = valid;
  document.documentElement.style.colorScheme = valid === 'studio-light' ? 'light' : 'dark';

  const sel = document.getElementById('themeSelect');
  if (sel && sel.value !== valid) sel.value = valid;
}

// Navegação entre abas conectada ao store
function bindTabs() {
  const tabs = document.querySelectorAll('.tab[data-tab]');
  const sections = document.querySelectorAll('main > section[id]');

  const sync = () => {
    const active = store.get('activeTab');
    tabs.forEach(btn => {
      const isAct = btn.dataset.tab === active;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    sections.forEach(sec => sec.classList.toggle('hide', sec.id !== active));
  };

  tabs.forEach(btn => {
    btn.addEventListener('click', () => store.set({ activeTab: btn.dataset.tab }));
  });

  store.subscribe('activeTab', sync);
  sync();
}

function bootstrap() {
  // 1. Tema inicial + reação a mudanças
  applyTheme(store.get('theme'));
  document.getElementById('themeSelect')?.addEventListener('change', e => {
    store.set({ theme: e.target.value });
  });
  store.subscribe('theme', state => applyTheme(state.theme));

  // 2. Timbre global (violões ou baixo)
  const voiceSel = document.getElementById('globalVoice');
  if (voiceSel) {
    voiceSel.value = store.get('globalVoice');
    voiceSel.addEventListener('change', e => store.set({ globalVoice: e.target.value }));
  }

  // 3. Abas
  bindTabs();

  // 4. Montagem de todas as 6 views
  let stopScalePlayback = () => {};
  const wheelEl = document.getElementById('harmonia');
  if (wheelEl) mountWheelView(wheelEl);

  const scalesEl = document.getElementById('escalas-instrumentos');
  if (scalesEl) {
    const scalesView = mountScalesView(scalesEl, {
      async onPlayScaleNote(midi, noteId, duration = 0.55) {
        await audioEngine.ensure();

        scalesEl.querySelectorAll('[data-note-id]').forEach(el => {
          el.classList.toggle('playing', el.dataset.noteId === noteId);
        });

        playKeyboardNote(midi, {
          duration,
          voice: store.get('globalVoice')
        });

        setTimeout(() => {
          scalesEl.querySelector(`[data-note-id="${noteId}"]`)?.classList.remove('playing');
        }, duration * 1000 + 50);
      },
      onStopScalePlayback() {
        audioEngine.stopAllSources();
      }
    });
    stopScalePlayback = scalesView.stopPlayback;
  }

  const chordsEl = document.getElementById('acordes');
  if (chordsEl) mountChordsView(chordsEl);

  const progEl = document.getElementById('progressoes');
  if (progEl) mountProgressionsView(progEl);

  const melodyEl = document.getElementById('melodias');
  if (melodyEl) mountMelodyView(melodyEl);

  const bassEl = document.getElementById('baixo5');
  if (bassEl) mountBassView(bassEl);

  // 5. Parada global de áudio
  document.getElementById('stopAllAudio')?.addEventListener('click', () => {
    stopScalePlayback();
    audioEngine.stopAllSources();
  });

  // 6. Ciclo de vida da aba (iPad/Safari e economia de CPU)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopScalePlayback();
      audioEngine.suspend();
    }
  });
}

document.addEventListener('DOMContentLoaded', bootstrap);