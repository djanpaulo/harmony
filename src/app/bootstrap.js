import { store } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';

import { mountWheelView } from '../views/wheel-view.js';
import { mountScalesView } from '../views/scales-view.js';
import { mountChordsView } from '../views/chords-view.js';
import { mountProgressionsView } from '../views/progressions-view.js';
import { mountMelodyView } from '../views/melody-view.js';
import { mountBassView } from '../views/bass-view.js';

import { bindTheme } from './theme.js';
import { bindTabs } from './navigation.js';

export function bootstrap() {
  const mounted = [];
  let stopScalePlayback = () => {};
  let stopCompositionPlayback = () => {};

  const stopAll = () => {
    stopScalePlayback();
    stopCompositionPlayback();
    audioEngine.stopAll();
  };

  // 1. Tema visual
  mounted.push(bindTheme(store));

  // 2. Timbre global fixo (TO-BE v1.1: Grand Piano)
  store.set({ globalVoice: 'grand-piano' });

  // 3. Navegação entre abas e etapas de composição
  mounted.push(bindTabs(store, {
    onLeaveComposition: () => stopCompositionPlayback()
  }));

  // 4. Montagem das 6 views (guardando todos os contratos { destroy() })
  const wheelEl = document.getElementById('harmonia');
  if (wheelEl) mounted.push(mountWheelView(wheelEl));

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
          voice: store.get('globalVoice') || 'grand-piano'
        });

        setTimeout(() => {
          scalesEl.querySelector(`[data-note-id="${noteId}"]`)?.classList.remove('playing');
        }, duration * 1000 + 50);
      },
      onStopScalePlayback() {
        audioEngine.stopAll();
      }
    });
    if (scalesView?.stopPlayback) stopScalePlayback = scalesView.stopPlayback;
    mounted.push(scalesView);
  }

  const chordsEl = document.getElementById('acordes');
  if (chordsEl) mounted.push(mountChordsView(chordsEl));

  const progEl = document.getElementById('progressoes');
  if (progEl) mounted.push(mountProgressionsView(progEl));

  const melodyEl = document.getElementById('melodias');
  if (melodyEl) {
    const melodyView = mountMelodyView(melodyEl);
    if (melodyView?.stopPlayback) stopCompositionPlayback = melodyView.stopPlayback;
    mounted.push(melodyView);
  }

  const bassEl = document.getElementById('baixo5');
  if (bassEl) mounted.push(mountBassView(bassEl));

  // 5. Parada global de áudio
  const stopAllBtn = document.getElementById('stopAllAudio');
  stopAllBtn?.addEventListener('click', stopAll);

  // 6. Ciclo de vida da aba (iPad/Safari e economia de CPU)
  const onVisibilityChange = () => {
    if (document.hidden) {
      stopAll();
      audioEngine.suspend();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // 7. Contrato único de descarte da aplicação
  return {
    destroy: () => {
      stopAll();
      stopAllBtn?.removeEventListener('click', stopAll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      mounted.forEach(item => item?.destroy?.());
    }
  };
}