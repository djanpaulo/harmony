import { store } from '../core/store.js';
import { renderTonalWheel } from '../components/tonal-wheel-svg.js';
import { mountCompositionPlayer } from './composition-player.js';
import {
  getScaleNotes,
  getChordPcs,
  noteName
} from '../core/music-theory.js';

export function mountMelodyView(container) {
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

  let melody = [];
  let manualMelody = [];
  let undoStack = [];
  let redoStack = [];
  let manualMelodyEdited = false;
  let lastHarmonyContext = { key: store.get('key'), mode: store.get('mode') };
  let compositionPlayer;

  function chordAtBar(bar) {
    const prog = store.get('progression');
    if (!prog.length || !useProgChk?.checked) return null;
    return prog[bar % prog.length];
  }

  function pushUndo() {
    undoStack.push(manualMelody.map(n => ({ ...n })));
    if (undoStack.length > 40) undoStack.shift();
    redoStack = [];
  }

  function currentList() {
    return manualMelody.length ? manualMelody : melody;
  }

  function createMelody() {
    const s = store.getAll();
    const scaleNotes = getScaleNotes(s.key, s.mode);
    const steps = Number(densitySel?.value) || 4;
    const bars = Number(barsSel?.value) || 4;
    const total = bars * steps;
    const out = [];
    let last = scaleNotes[0].pc;

    for (let i = 0; i < total; i++) {
      const bar = Math.floor(i / steps);
      const ch = chordAtBar(bar);
      let cand = scaleNotes.map(n => n.pc);

      if (ch) {
        const tones = getChordPcs(ch.root, ch.quality);
        const ct = cand.filter(n => tones.includes(n));
        if (ct.length && i % steps === 0) cand = ct;
      }

      const near = cand.filter(n => Math.min((n - last + 12) % 12, (last - n + 12) % 12) <= 5);
      if (near.length) cand = near;

      const pick = i === 0 ? scaleNotes[0].pc : cand[Math.floor(Math.random() * cand.length)];
      out.push({ pitch: pick, bar, beat: (i % steps) * (4 / steps), duration: 4 / steps });
      last = pick;
    }

    melody = out;
    const oct = Number(editOctSel?.value) || 4;
    manualMelody = out.map(n => ({ ...n, pitch: n.pitch + oct * 12 }));
    undoStack = [];
    redoStack = [];
    manualMelodyEdited = false;
    refreshAll();
  }

  function renderMelodyViz() {
    const acc = store.get('accidental');
    const list = currentList().slice().sort((a, b) => a.bar - b.bar || a.beat - b.beat);

    if (vizEl) {
      vizEl.innerHTML = list.map(n =>
        n.type === 'rest'
          ? '<div class="bar" style="height:40px;opacity:.5"><span>Ⅱ</span></div>'
          : `<div class="bar" style="height:${35 + (n.pitch % 12) * 7}px"><span>${noteName(n.pitch % 12, acc)}</span></div>`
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
    const s = store.getAll();
    const scaleLabel = document.querySelector('#scale')?.selectedOptions[0]?.textContent || s.mode;
    melodyContextEl.textContent = `${noteName(s.key, s.accidental)} · ${scaleLabel}`;
  }

  function renderHarmonicSuggestions() {
    const s = store.getAll();
    const acc = s.accidental;
    const bar = Number(editBarSel?.value) || 0;
    const ch = chordAtBar(bar) || { root: s.key, quality: s.mode === 'minor' ? 'min' : 'maj' };
    const tones = getChordPcs(ch.root, ch.quality);
    const sc = getScaleNotes(s.key, s.mode).map(n => n.pc);

    if (recNotesEl) {
      recNotesEl.innerHTML = [...new Set([...tones, ...sc])].map(n =>
        `<span class="note" style="${tones.includes(n) ? 'background:#b98c2e;color:#352500;border-color:#d9ad4b' : ''}">${noteName(n, acc)}</span>`
      ).join('');
    }

    if (suggestionsEl) {
      const phrases = [
        [tones[0], tones[1 % tones.length], tones[2 % tones.length], tones[0]],
        [tones[2 % tones.length], tones[1 % tones.length], tones[0], tones[1 % tones.length]]
      ];
      suggestionsEl.innerHTML = phrases
        .map((ph, i) => `<button type="button" data-p="${i}">${ph.map(p => noteName(p, acc)).join(' – ')}</button>`)
        .join('');

      suggestionsEl.querySelectorAll('button').forEach((btn, i) => {
        btn.addEventListener('click', () => {
          pushUndo();
          manualMelodyEdited = true;
          const b = Number(editBarSel?.value) || 0;
          const beat = Number(editBeatSel?.value) || 0;
          const oct = Number(editOctSel?.value) || 4;
          phrases[i].forEach((p, j) => {
            const at = beat + j * 0.5;
            manualMelody = manualMelody.filter(n => !(n.bar === b && Math.abs(n.beat - at) < 0.001));
            manualMelody.push({ pitch: p + oct * 12, bar: b, beat: at, duration: 0.5 });
          });
          refreshAll();
        });
      });
    }
  }

  function renderWheelComposer() {
    const s = store.getAll();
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

    renderTonalWheel(wheelHost, {
      rootPc: s.key,
      mode: s.mode,
      accidental: s.accidental,
      voice: s.globalVoice,
      octave: Number(editOctSel?.value) || 4,
      melodyMidis: currentList().filter(n => n.type !== 'rest').map(n => n.pitch),
      onSelectNote({ midi }) {
        pushUndo();
        manualMelodyEdited = true;
        const bar = Number(editBarSel?.value) || 0;
        const beat = Number(editBeatSel?.value) || 0;
        const duration = Number(editDurSel?.value) || 1;

        manualMelody.push({ pitch: midi, bar, beat, duration });
        manualMelody.sort((a, b) => a.bar - b.bar || a.beat - b.beat);

        // Avanço automático do cursor para facilitar o toque contínuo
        let nextBeat = beat + duration;
        let nextBar = bar;
        if (nextBeat >= 4) {
          nextBeat = 0;
          nextBar = (bar + 1) % bars;
        }
        if (editBarSel) editBarSel.value = String(nextBar);
        if (editBeatSel) editBeatSel.value = String(nextBeat);

        refreshAll();
      }
    });

    if (manualSeqEl) {
      manualSeqEl.innerHTML = manualMelody.length
        ? manualMelody.map((n, i) => `
            <span class="melody-token ${n.type === 'rest' ? 'rest-token' : ''}" data-i="${i}" role="button" tabindex="0" title="Toque para remover">
              ${n.type === 'rest' ? 'Ⅱ Pausa' : noteName(n.pitch % 12, s.accidental) + (Math.floor(n.pitch / 12) - 1)} · C${n.bar + 1} T${n.beat + 1}
            </span>`).join('')
        : '<span class="muted">Toque nas notas da roda tonal para montar a melodia.</span>';

      manualSeqEl.querySelectorAll('.melody-token').forEach(el => {
        const remove = () => {
          pushUndo();
          manualMelodyEdited = true;
          manualMelody.splice(Number(el.dataset.i), 1);
          refreshAll();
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
  }

  function highlightToken(index = null) {
    if (!manualSeqEl) return;
    manualSeqEl.querySelectorAll('.melody-token').forEach((el, i) => {
      el.classList.toggle('playing', index !== null && i === index);
    });
  }

  function transpose(iv) {
    const notes = manualMelody.filter(n => n.type !== 'rest');
    if (!notes.length) return;
    const min = Math.min(...notes.map(n => n.pitch));
    const max = Math.max(...notes.map(n => n.pitch));
    if (min + iv < 0 || max + iv > 127) return;
    pushUndo();
    manualMelodyEdited = true;
    manualMelody = manualMelody.map(n => (n.type === 'rest' ? { ...n } : { ...n, pitch: n.pitch + iv }));
    refreshAll();
  }

  function refreshAll() {
    compositionPlayer?.stopPlayback();
    renderMelodyContext();
    renderWheelComposer();
    renderMelodyViz();
    renderHarmonicSuggestions();
  }

  // Bindings
  $('#generate')?.addEventListener('click', createMelody);
  [editBarSel, editBeatSel, editDurSel, editOctSel, barsSel, densitySel, useProgChk].forEach(el => {
    el?.addEventListener('change', refreshAll);
  });
  $('#insertRest')?.addEventListener('click', () => {
    pushUndo();
    manualMelodyEdited = true;
    const bar = Number(editBarSel?.value) || 0;
    const beat = Number(editBeatSel?.value) || 0;
    const dur = Number(editDurSel?.value) || 1;
    manualMelody = manualMelody.filter(n => !(n.bar === bar && Math.abs(n.beat - beat) < 0.001));
    manualMelody.push({ type: 'rest', pitch: null, bar, beat, duration: dur });
    manualMelody.sort((a, b) => a.bar - b.bar || a.beat - b.beat);
    refreshAll();
  });
  $('#undoMelody')?.addEventListener('click', () => {
    if (!undoStack.length) return;
    redoStack.push(manualMelody.map(n => ({ ...n })));
    manualMelody = undoStack.pop();
    manualMelodyEdited = true;
    refreshAll();
  });
  $('#redoMelody')?.addEventListener('click', () => {
    if (!redoStack.length) return;
    undoStack.push(manualMelody.map(n => ({ ...n })));
    manualMelody = redoStack.pop();
    manualMelodyEdited = true;
    refreshAll();
  });
  $('#transposeDown')?.addEventListener('click', () => transpose(-1));
  $('#transposeUp')?.addEventListener('click', () => transpose(1));
  $('#clearManual')?.addEventListener('click', () => {
    pushUndo();
    manualMelodyEdited = true;
    manualMelody = [];
    refreshAll();
  });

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
    }
  };
}