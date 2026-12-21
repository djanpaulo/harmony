import { store } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import {
  NOTES_SHARP,
  getScaleNotes,
  getChordPcs,
  noteName
} from '../core/music-theory.js';

export function mountMelodyView(container) {
  const $ = sel => container.querySelector(sel);

  const keySel = $('#melodyKey');
  const barsSel = $('#bars');
  const densitySel = $('#density');
  const useProgChk = $('#useProg');
  const editBarSel = $('#editBar');
  const editBeatSel = $('#editBeat');
  const editDurSel = $('#editDuration');
  const editOctSel = $('#editOctave');
  const pianoHost = $('#pianoEditor');
  const manualSeqEl = $('#manualSequence');
  const recNotesEl = $('#recommendedNotes');
  const suggestionsEl = $('#phraseSuggestions');
  const vizEl = $('#melodyViz');
  const notesEl = $('#melodyNotes');

  let melody = [];
  let manualMelody = [];
  let undoStack = [];
  let redoStack = [];
  let playTimers = [];

  if (keySel && !keySel.options.length) {
    NOTES_SHARP.forEach((n, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = n;
      keySel.append(o);
    });
    keySel.value = String(store.get('key'));
  }

  function clearTimers() {
    playTimers.forEach(clearTimeout);
    playTimers = [];
  }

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

  function renderPianoRoll() {
    if (!pianoHost || !editBarSel) return;
    const acc = store.get('accidental');
    const bars = Math.max(1, Number(barsSel?.value) || 4);
    const oldBar = Number(editBarSel.value) || 0;

    editBarSel.innerHTML = Array.from({ length: bars }, (_, i) => `<option value="${i}">Compasso ${i + 1}</option>`).join('');
    editBarSel.value = String(Math.min(oldBar, bars - 1));

    const duration = Number(editDurSel?.value) || 1;
    const oct = Number(editOctSel?.value) || 4;

    const notes = manualMelody.filter(n => n.type !== 'rest' && Number.isFinite(n.pitch) && n.bar >= 0 && n.bar < bars);
    const rests = manualMelody.filter(n => n.type === 'rest' && n.bar >= 0 && n.bar < bars);

    const minMidi = Math.min(notes.length ? Math.min(...notes.map(n => n.pitch)) : oct * 12, oct * 12);
    const maxMidi = Math.max(notes.length ? Math.max(...notes.map(n => n.pitch)) : oct * 12 + 11, oct * 12 + 11);

    const pitches = [];
    for (let m = Math.min(127, Math.floor(maxMidi / 12) * 12 + 12); m >= Math.max(0, Math.floor(minMidi / 12) * 12 - 1); m--) {
      pitches.push(m);
    }

    const controls = document.createElement('div');
    controls.className = 'piano-roll-scroll-controls';
    controls.innerHTML = `<button type="button">◀</button><input type="range" min="0" max="1000" value="0"><button type="button">▶</button><span class="scroll-position">1 / ${bars}</span>`;

    const viewport = document.createElement('div');
    viewport.className = 'piano-roll-viewport';

    const grid = document.createElement('div');
    grid.id = 'pianoRollGrid';
    grid.className = 'piano-roll';

    const totalSlots = bars * 16;
    const slotW = 28;
    const pitchCol = 52;
    grid.style.gridTemplateColumns = `${pitchCol}px repeat(${totalSlots},${slotW}px)`;
    grid.style.width = `${pitchCol + totalSlots * slotW + totalSlots * 2 + 16}px`;
    grid.style.gridTemplateRows = `26px repeat(${pitches.length},28px) 26px`;

    const add = (tag, cls, txt, r, c) => {
      const el = document.createElement(tag);
      el.className = cls;
      el.textContent = txt || '';
      el.style.gridRow = String(r);
      el.style.gridColumn = String(c);
      grid.append(el);
      return el;
    };

    add('span', 'pitch-label', 'Nota', 1, 1);
    for (let s = 0; s < totalSlots; s++) {
      add('span', 'time-label', s % 16 === 0 ? `C${Math.floor(s / 16) + 1}` : s % 4 === 0 ? String((s % 16) / 4 + 1) : '', 1, s + 2);
    }

    pitches.forEach((midi, i) => {
      const p = ((midi % 12) + 12) % 12;
      const o = Math.floor(midi / 12) - 1;
      add('span', 'pitch-label', noteName(p, acc) + o, i + 2, 1);
      for (let s = 0; s < totalSlots; s++) {
        const bar = Math.floor(s / 16);
        const beat = (s % 16) / 4;
        const found = manualMelody.find(n => n.type !== 'rest' && n.pitch === midi && n.bar === bar && Math.abs(n.beat - beat) < 0.001);
        const cell = add('button', `note-cell${found ? ' on' : ''}`, found ? noteName(p, acc) : '', i + 2, s + 2);
        cell.type = 'button';
        cell.dataset.midi = String(midi);
        cell.dataset.bar = String(bar);
        cell.dataset.beat = String(beat);
      }
    });

    add('span', 'pitch-label', 'Pausa', pitches.length + 2, 1);
    for (let s = 0; s < totalSlots; s++) {
      const bar = Math.floor(s / 16);
      const beat = (s % 16) / 4;
      const rest = rests.find(n => n.bar === bar && Math.abs(n.beat - beat) < 0.001);
      const cell = add('button', `note-cell${rest ? ' on' : ''}`, rest ? 'Ⅱ' : '', pitches.length + 2, s + 2);
      cell.type = 'button';
      cell.dataset.rest = 'true';
      cell.dataset.bar = String(bar);
      cell.dataset.beat = String(beat);
    }

    const track = document.createElement('div');
    track.className = 'piano-roll-track';
    track.append(grid);
    viewport.append(track);
    pianoHost.replaceChildren(controls, viewport);

    // Sincronismo do scroll horizontal
    const range = controls.querySelector('input');
    const prev = controls.querySelector('button:first-child');
    const next = controls.querySelector('button:nth-of-type(2)');
    const pos = controls.querySelector('.scroll-position');
    const syncScroll = () => {
      const max = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      range.value = max ? String(Math.round((viewport.scrollLeft / max) * 1000)) : '0';
      pos.textContent = `${Math.min(bars, Math.floor(viewport.scrollLeft / (slotW * 16)) + 1)} / ${bars}`;
    };
    range.addEventListener('input', () => {
      viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) * (Number(range.value) / 1000);
      syncScroll();
    });
    prev.addEventListener('click', () => { viewport.scrollLeft = Math.max(0, viewport.scrollLeft - 240); syncScroll(); });
    next.addEventListener('click', () => { viewport.scrollLeft += 240; syncScroll(); });
    viewport.addEventListener('scroll', syncScroll, { passive: true });

    // Pintura por arraste
    let paint = null;
    const apply = cell => {
      const midi = Number(cell.dataset.midi);
      const bar = Number(cell.dataset.bar);
      const beat = Number(cell.dataset.beat);
      const match = n => n.type !== 'rest' && n.pitch === midi && n.bar === bar && Math.abs(n.beat - beat) < 0.001;
      if (paint.mode === 'erase') {
        manualMelody = manualMelody.filter(n => !match(n));
        cell.classList.remove('on');
        cell.textContent = '';
      } else if (!manualMelody.some(match)) {
        manualMelody.push({ pitch: midi, bar, beat, duration });
        cell.classList.add('on');
        cell.textContent = noteName(midi % 12, acc);
      }
      paint.visited.add(`${midi}|${bar}|${beat}`);
    };

    grid.onpointerdown = ev => {
      const cell = ev.target.closest('.note-cell');
      if (!cell || cell.dataset.rest === 'true') return;
      ev.preventDefault();
      pushUndo();
      const exists = manualMelody.some(n => n.type !== 'rest' && n.pitch === Number(cell.dataset.midi) && n.bar === Number(cell.dataset.bar) && Math.abs(n.beat - Number(cell.dataset.beat)) < 0.001);
      paint = { id: ev.pointerId, mode: exists ? 'erase' : 'draw', visited: new Set() };
      apply(cell);
    };
    grid.onpointermove = ev => {
      if (!paint || paint.id !== ev.pointerId) return;
      const cell = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.note-cell');
      if (!cell || cell.dataset.rest === 'true') return;
      const k = `${cell.dataset.midi}|${cell.dataset.bar}|${cell.dataset.beat}`;
      if (!paint.visited.has(k)) apply(cell);
    };
    const endPaint = () => {
      if (!paint) return;
      paint = null;
      manualMelody.sort((a, b) => a.bar - b.bar || a.beat - b.beat);
      refreshAll();
    };
    grid.onpointerup = endPaint;
    grid.onpointercancel = endPaint;

    grid.onclick = ev => {
      const cell = ev.target.closest('.note-cell');
      if (!cell || cell.dataset.rest !== 'true') return;
      const bar = Number(cell.dataset.bar);
      const beat = Number(cell.dataset.beat);
      const found = manualMelody.find(n => n.type === 'rest' && n.bar === bar && Math.abs(n.beat - beat) < 0.001);
      pushUndo();
      if (found) manualMelody = manualMelody.filter(n => n !== found);
      else manualMelody.push({ type: 'rest', pitch: null, bar, beat, duration: Math.max(0.25, duration) });
      refreshAll();
    };

    if (manualSeqEl) {
      manualSeqEl.innerHTML = manualMelody.length
        ? manualMelody.map((n, i) => `<span class="melody-token ${n.type === 'rest' ? 'rest-token' : ''}" data-i="${i}">${n.type === 'rest' ? 'Ⅱ Pausa' : noteName(n.pitch % 12, acc) + (Math.floor(n.pitch / 12) - 1)} · C${n.bar + 1}</span>`).join('')
        : '<span class="muted">Gere uma melodia ou desenhe no Piano Roll.</span>';
      manualSeqEl.querySelectorAll('.melody-token').forEach(el => {
        el.addEventListener('click', () => {
          pushUndo();
          manualMelody.splice(Number(el.dataset.i), 1);
          refreshAll();
        });
      });
    }
  }

  function setRollHighlight(midis, bar, beat) {
    const grid = $('#pianoRollGrid');
    if (!grid) return;
    grid.querySelectorAll('.playing').forEach(el => el.classList.remove('playing'));
    if (!midis) return;
    midis.forEach(m => {
      grid.querySelector(`[data-midi="${m}"][data-bar="${bar}"][data-beat="${beat}"]`)?.classList.add('playing');
    });
  }

  async function playData(data) {
    if (!data.length) return;
    await audioEngine.ensure();
    clearTimers();

    const groups = new Map();
    data.forEach(n => {
      const k = `${n.bar}|${Number(n.beat).toFixed(3)}`;
      if (!groups.has(k)) groups.set(k, { bar: n.bar, beat: n.beat, notes: [], rest: false, duration: 0 });
      const g = groups.get(k);
      if (n.type === 'rest') g.rest = true;
      else g.notes.push(n.pitch);
      g.duration = Math.max(g.duration, n.duration || 0.5);
    });

    const sorted = [...groups.values()].sort((a, b) => a.bar - b.bar || a.beat - b.beat);
    const spb = 60 / Math.max(40, Math.min(240, Number(store.get('bpm')) || 100));
    const voice = store.get('globalVoice');

    let elapsedMs = 0;
    sorted.forEach(g => {
      const durMs = Math.max(80, g.duration * spb * 1000);
      playTimers.push(setTimeout(() => {
        if (!g.rest && g.notes.length) {
          g.notes.forEach(m => playKeyboardNote(m, { duration: g.duration * spb, voice }));
          setRollHighlight(g.notes, g.bar, g.beat);
        } else {
          setRollHighlight(null);
        }
      }, elapsedMs));
      elapsedMs += durMs;
    });

    playTimers.push(setTimeout(() => setRollHighlight(null), elapsedMs + 80));
  }

  function transpose(iv) {
    const notes = manualMelody.filter(n => n.type !== 'rest');
    if (!notes.length) return;
    const min = Math.min(...notes.map(n => n.pitch));
    const max = Math.max(...notes.map(n => n.pitch));
    if (min + iv < 0 || max + iv > 127) return;
    pushUndo();
    manualMelody = manualMelody.map(n => (n.type === 'rest' ? { ...n } : { ...n, pitch: n.pitch + iv }));
    refreshAll();
  }

  function refreshAll() {
    renderPianoRoll();
    renderMelodyViz();
    renderHarmonicSuggestions();
  }

  // Bindings
  keySel?.addEventListener('change', e => {
    store.set({ key: Number(e.target.value) });
    createMelody();
  });
  $('#generate')?.addEventListener('click', createMelody);
  $('#playMelody')?.addEventListener('click', () => {
    if (!currentList().length) createMelody();
    playData(currentList());
  });
  $('#playManual')?.addEventListener('click', () => playData(manualMelody));
  [editBarSel, editBeatSel, editDurSel, editOctSel, barsSel, densitySel, useProgChk].forEach(el => {
    el?.addEventListener('change', refreshAll);
  });
  $('#insertRest')?.addEventListener('click', () => {
    pushUndo();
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
    refreshAll();
  });
  $('#redoMelody')?.addEventListener('click', () => {
    if (!redoStack.length) return;
    undoStack.push(manualMelody.map(n => ({ ...n })));
    manualMelody = redoStack.pop();
    refreshAll();
  });
  $('#transposeDown')?.addEventListener('click', () => transpose(-1));
  $('#transposeUp')?.addEventListener('click', () => transpose(1));
  $('#clearManual')?.addEventListener('click', () => {
    pushUndo();
    manualMelody = [];
    refreshAll();
  });

  const unsub = store.subscribe(['key', 'mode', 'accidental', 'progression'], () => {
    if (keySel && Number(keySel.value) !== store.get('key')) keySel.value = String(store.get('key'));
    refreshAll();
  });

  createMelody();

  return {
    destroy: () => {
      clearTimers();
      unsub();
    }
  };
}