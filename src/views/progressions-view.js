import { store } from '../core/store.js';
import { getDiatonicChords } from '../core/music-theory.js';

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
  let lastHarmonyContext = {
    key: store.get('key'),
    mode: store.get('mode'),
    accidental: store.get('accidental')
  };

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
        const next = [...store.get('progression'), { ...diatonic[i], degreeIndex: i }];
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
    const prog = indices.map(i => {
      const degreeIndex = i % diatonic.length;
      return { ...diatonic[degreeIndex], degreeIndex };
    });
    store.set({ progression: prog });
    if (statusEl) statusEl.textContent = '';
  }

  // Bindings
  $('#loadPreset')?.addEventListener('click', loadPreset);
  $('#clearProg')?.addEventListener('click', () => store.set({ progression: [] }));

  $('#sendProgToBass')?.addEventListener('click', () => {
    const sent = store.sendProgressionToBass();
    if (!sent && statusEl) {
      statusEl.textContent = 'Adicione pelo menos um acorde antes de enviar para o baixo.';
    }
  });

  const unsub = store.subscribe(['key', 'mode', 'accidental', 'progression'], (state, changedKey) => {
    if (changedKey === 'progression') {
      renderSequence();
      return;
    }

    if (changedKey === 'key' || changedKey === 'mode' || changedKey === 'accidental') {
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
        store.set({ progression });
      }

      renderAvailableChords();
    }

    renderSequence();
  });

  renderAvailableChords();
  if (!store.get('progression').length) loadPreset();
  else renderSequence();

  return {
    destroy: () => {
      unsub();
    }
  };
}