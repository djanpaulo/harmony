import { store } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import { getDiatonicChords, getChordPcs } from '../core/music-theory.js';

const PRESETS = {
  pop:       [0, 4, 5, 3], // I · V · vi · IV
  emotional: [5, 3, 0, 4], // vi · IV · I · V
  classic:   [0, 5, 1, 4], // I · vi · ii · V
  jazz:      [1, 4, 0, 5], // ii · V · I · vi
  minor:     [0, 5, 2, 6], // i · VI · III · VII
  blues:     [0, 3, 0, 4]  // I · IV · I · V
};

export function mountProgressionsView(container) {
  const $ = sel => container.querySelector(sel);

  const presetSel = $('#preset');
  const seqEl = $('#sequence');
  const chordsEl = $('#progChords');
  const statusEl = $('#progStatus');

  let playTimers = [];

  function clearTimers() {
    playTimers.forEach(clearTimeout);
    playTimers = [];
  }

  function highlightSequence(index = null) {
    if (!seqEl) return;
    seqEl.querySelectorAll('.seqitem').forEach((el, i) => {
      el.classList.toggle('playing', index !== null && i === index);
    });
  }

  function renderAvailableChords() {
    if (!chordsEl) return;
    const s = store.getAll();
    const diatonic = getDiatonicChords(s.key, s.mode, s.accidental);

    chordsEl.innerHTML = diatonic
      .map((c, i) => `
        <button type="button" class="chord" data-i="${i}">
          <b>${c.name}</b>
          <small>${c.degree}</small>
        </button>`)
      .join('');

    chordsEl.querySelectorAll('button').forEach((btn, i) => {
      btn.addEventListener('click', () => {
        const next = [...store.get('progression'), diatonic[i]];
        store.set({ progression: next });
        if (statusEl) statusEl.textContent = '';
      });
    });
  }

  function renderSequence() {
    if (!seqEl) return;
    const prog = store.get('progression');

    if (!prog.length) {
      seqEl.innerHTML = '<span class="muted">Adicione acordes abaixo ou carregue uma sugestão…</span>';
      return;
    }

    seqEl.innerHTML = prog
      .map((c, i) => `<span class="seqitem" data-i="${i}" role="button" tabindex="0" title="Toque para remover">${c.name}<small>${c.degree}</small></span>`)
      .join('');

    seqEl.querySelectorAll('.seqitem').forEach(el => {
      const remove = () => {
        const idx = Number(el.dataset.i);
        const next = store.get('progression').filter((_, i) => i !== idx);
        store.set({ progression: next });
      };
      el.addEventListener('click', remove);
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          remove();
        }
      });
    });
  }

  function loadPreset() {
    const s = store.getAll();
    const diatonic = getDiatonicChords(s.key, s.mode, s.accidental);
    const indices = PRESETS[presetSel?.value] || PRESETS.pop;
    const prog = indices.map(i => diatonic[i % diatonic.length]);
    store.set({ progression: prog });
    if (statusEl) statusEl.textContent = '';
  }

  async function playProgression() {
    const prog = store.get('progression');
    if (!prog.length) return;

    await audioEngine.ensure();
    clearTimers();

    const voice = store.get('globalVoice');
    const stepMs = 750;

    prog.forEach((chord, idx) => {
      playTimers.push(setTimeout(() => {
        const pcs = getChordPcs(chord.root, chord.quality);
        pcs.forEach(p => playKeyboardNote(60 + p, { duration: stepMs / 1000, voice }));
        highlightSequence(idx);
      }, idx * stepMs));
    });

    playTimers.push(setTimeout(() => highlightSequence(null), prog.length * stepMs + 100));
  }

  function stopPlayback() {
    clearTimers();
    audioEngine.stopAllSources();
    highlightSequence(null);
  }

  // Bindings
  $('#loadPreset')?.addEventListener('click', loadPreset);
  $('#clearProg')?.addEventListener('click', () => {
    stopPlayback();
    store.set({ progression: [] });
  });
  $('#playProg')?.addEventListener('click', playProgression);
  $('#stopAudio')?.addEventListener('click', stopPlayback);

  $('#sendProgToBass')?.addEventListener('click', () => {
    const sent = store.sendProgressionToBass();
    if (!sent && statusEl) {
      statusEl.textContent = 'Adicione pelo menos um acorde antes de enviar para o baixo.';
    }
  });

  const unsub = store.subscribe(['key', 'mode', 'accidental', 'progression'], (_state, key) => {
    if (key === 'progression') renderSequence();
    else {
      renderAvailableChords();
      renderSequence();
    }
  });

  renderAvailableChords();
  if (!store.get('progression').length) loadPreset();
  else renderSequence();

  return {
    destroy: () => {
      clearTimers();
      unsub();
    }
  };
}