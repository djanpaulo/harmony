import { store as defaultStore } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import { selectHarmonyContext, selectPreferences } from '../core/state/selectors.js';
import {
  NOTES_SHARP,
  CHORD_QUALITIES,
  getChordPcs,
  getChordVoicingOffsets,
  chordName,
  noteName,
  pc
} from '../core/music-theory.js';
import { INSTRUMENT_SPECS, getInstrumentSpec } from '../core/instruments.js';
import { getVoicingMidi, findFretShape } from '../domains/chords/voicings.js';

export { INSTRUMENT_SPECS, findFretShape };

export function mountChordsView(container, { store = defaultStore } = {}) {
  const $ = sel => container.querySelector(sel);

  const rootSel = $('#chRoot');
  const qualSel = $('#quality');
  const invSel = $('#inversion');
  const profileSel = $('#shapeProfile');
  const instSel = $('#chInstrument');
  const arpModeSel = $('#arpeggioMode');
  const displayEl = $('#chordDisplay');
  const infoEl = $('#qualityInfo');
  const diagramEl = $('#chordDiagram');
  const playChordBtn = $('#playChord');
  const arpeggioBtn = $('#arpeggio');

  let playTimers = [];
  let currentRoot = selectHarmonyContext(store).key;
  let currentQuality = 'maj';

  if (rootSel && !rootSel.options.length) {
    NOTES_SHARP.forEach((n, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = n;
      rootSel.append(o);
    });
    rootSel.value = String(currentRoot);
  }

  function clearTimers() {
    playTimers.forEach(clearTimeout);
    playTimers = [];
  }

  function setHighlight(items = []) {
    if (!diagramEl) return;
    const activeMidi = new Set(items.filter(n => Number.isFinite(n.midi)).map(n => n.midi));
    const activeStrings = new Set(items.filter(n => Number.isInteger(n.stringIndex)).map(n => n.stringIndex));
    const hasPos = activeStrings.size > 0;
    const inst = instSel?.value || 'guitar';

    diagramEl.querySelectorAll('[data-midi], [data-pc]').forEach(el => {
      const midi = Number(el.dataset.midi);
      const sIdx = Number(el.dataset.stringIndex);
      const on = hasPos && inst !== 'keyboard'
        ? Number.isInteger(sIdx) && activeStrings.has(sIdx)
        : activeMidi.has(midi);
      el.classList.toggle('playing', on);
    });
  }

  function renderDiagram() {
    if (!diagramEl) return;
    const inst = instSel?.value || 'guitar';
    const inv = Number(invSel?.value) || 0;
    const profile = profileSel?.value || 'traditional';
    const { accidental: acc } = selectHarmonyContext(store);
    const offsets = getChordVoicingOffsets(currentQuality, inv);
    const bassPc = pc(currentRoot, offsets[0]);

    if (inst === 'keyboard') {
      const voicing = getVoicingMidi(currentRoot, currentQuality, inv, inst);
      const active = new Set(voicing.map(v => v.midi));
      const whitePC = [0, 2, 4, 5, 7, 9, 11];
      const blackAfter = new Set([0, 2, 5, 7, 9]);
      const minOct = Math.max(1, Math.min(...voicing.map(v => Math.floor(v.midi / 12))) - 1);
      const maxOct = Math.min(8, Math.max(...voicing.map(v => Math.floor(v.midi / 12))) + 1);

      const whites = [];
      for (let o = minOct; o <= maxOct; o++) for (const p of whitePC) whites.push({ pc: p, midi: o * 12 + p });

      const w = 560, wh = 140, top = 25;
      const keyW = Math.min(38, (w - 24) / whites.length);
      const start = (w - whites.length * keyW) / 2;

      let svg = `<svg viewBox="0 0 ${w} 185">`;
      whites.forEach((n, i) => {
        const x = start + i * keyW;
        const on = active.has(n.midi);
        const rt = n.pc === currentRoot;
        svg += `<rect data-pc="${n.pc}" data-midi="${n.midi}" x="${x}" y="${top}" width="${keyW}" height="${wh}" rx="3" class="${on ? (rt ? 'piano-root' : 'piano-active') : 'piano-white'}"/>`;
        if (on) svg += `<text x="${x + keyW / 2}" y="${top + wh - 10}" fill="${rt ? 'var(--hl-root-ink)' : 'var(--hl-scale-ink)'}" font-size="10" font-weight="800" text-anchor="middle">${noteName(n.pc, acc)}</text>`;
      });
      whites.forEach((n, i) => {
        if (!blackAfter.has(n.pc)) return;
        const x = start + (i + 1) * keyW - 12;
        const m = n.midi + 1;
        const on = active.has(m);
        const rt = m % 12 === currentRoot;
        svg += `<rect data-pc="${m % 12}" data-midi="${m}" x="${x}" y="${top}" width="${Math.min(24, keyW * 0.65)}" height="86" rx="3" class="${on ? (rt ? 'piano-root' : 'piano-black-active') : 'piano-black'}"/>`;
      });
      svg += '</svg>';

      diagramEl.innerHTML = `
        <div class="diagram-title">
          <strong>Teclado</strong>
          <span>${chordName(currentRoot, currentQuality, acc)} (baixo: ${noteName(bassPc, acc)})</span>
        </div>${svg}`;
      return;
    }

    const spec = getInstrumentSpec(inst, 'guitar');
    const shape = findFretShape(
      spec,
      new Set(getChordPcs(currentRoot, currentQuality)),
      bassPc,
      profile,
      inst,
      currentRoot,
      currentQuality
    );

    if (!shape.complete) {
      diagramEl.innerHTML = `
        <div class="diagram-title"><strong>${spec.name}</strong><span>${chordName(currentRoot, currentQuality, acc)}</span></div>
        <p class="muted">${shape.reason}</p>`;
      return;
    }

    const fretted = shape.notes.filter(n => n && n.f > 0).map(n => n.f);
    const windowStart = shape.notes.some(n => n && n.f === 0) ? 0 : Math.max(0, Math.min(...fretted) - 1);
    const windowEnd = Math.max(windowStart + 4, Math.min(15, fretted.length ? Math.max(...fretted) : 4));
    const visibleFrets = windowEnd - windowStart;

    const w = 560, h = 225, left = 64, right = 26, top = 38, bottom = 30;
    const bw = w - left - right, bh = h - top - bottom, rg = bh / (spec.tuning.length - 1);

    let svg = `<svg viewBox="0 0 ${w} ${h}">`;
    for (let f = 0; f <= visibleFrets; f++) {
      const x = left + (bw * f) / visibleFrets;
      const abs = windowStart + f;
      svg += `<line class="fretline" x1="${x}" y1="${top - 9}" x2="${x}" y2="${h - bottom + 6}" style="${abs === 0 ? 'stroke-width:4' : ''}"/>`;
      if (abs > 0) svg += `<text class="fretlabel" x="${left + (bw * (f - 0.5)) / visibleFrets}" y="${top - 17}">${abs}</text>`;
    }

    for (let r = 0; r < spec.tuning.length; r++) {
      const y = top + r * rg;
      const sIdx = spec.tuning.length - 1 - r;
      const note = shape.notes[sIdx];
      svg += `<line class="stringline" x1="${left}" y1="${y}" x2="${w - right}" y2="${y}"/>`;
      svg += `<text class="stringlabel" x="${left - 10}" y="${y}">${spec.labels[sIdx]}</text>`;
      if (note) {
        const x = note.f === 0 && windowStart === 0 ? left - 1 : left + (bw * (note.f - windowStart - 0.5)) / visibleFrets;
        svg += `<circle data-string-index="${sIdx}" data-pc="${note.pc}" data-midi="${note.pitch}" class="${note.pc === currentRoot ? 'dotroot' : 'dotnote'}" cx="${x}" cy="${y}" r="11"/>`;
        svg += `<text class="notetext ${note.pc === currentRoot ? 'root-text' : 'chord-text'}" x="${x}" y="${y + 0.5}">${noteName(note.pc, acc)}</text>`;
      }
    }
    svg += '</svg>';

    diagramEl.innerHTML = `
      <div class="diagram-title">
        <strong>${spec.name}</strong>
        <span>${chordName(currentRoot, currentQuality, acc)} (baixo: ${noteName(bassPc, acc)})</span>
      </div>${svg}`;
  }

  function render() {
    const harmony = selectHarmonyContext(store);
    currentRoot = Number(rootSel?.value ?? harmony.key);
    currentQuality = qualSel?.value || 'maj';
    const acc = harmony.accidental;
    const qInfo = CHORD_QUALITIES[currentQuality] || CHORD_QUALITIES.maj;

    if (invSel) {
      [...invSel.options].forEach((o, i) => {
        o.hidden = i >= qInfo.i.length;
        o.disabled = i >= qInfo.i.length;
      });
      if (Number(invSel.value) >= qInfo.i.length) invSel.value = '0';
    }

    const offsets = getChordVoicingOffsets(currentQuality, Number(invSel?.value) || 0);
    if (displayEl) {
      displayEl.innerHTML = offsets.map(semi => {
        const p = pc(currentRoot, semi);
        const deg = qInfo.degrees[qInfo.i.indexOf(semi % 12)] || '—';
        return `<span class="note" data-pc="${p}">${noteName(p, acc)} <small>${deg}</small></span>`;
      }).join('');
    }

    if (infoEl) {
      infoEl.innerHTML = `
        <p class="hint"><strong>${chordName(currentRoot, currentQuality, acc)}</strong> · ${qInfo.label}</p>
        <p class="muted">Fórmula intervalar: ${qInfo.degrees.join(' – ')}.</p>
        <p class="muted">Semitons a partir da fundamental: ${qInfo.i.join(' – ')}.</p>`;
    }

    renderDiagram();
  }

  async function playCurrent(arpeggio = false) {
    await audioEngine.ensure();
    clearTimers();

    const inst = instSel?.value || 'guitar';
    const inv = Number(invSel?.value) || 0;
    const { globalVoice: voice } = selectPreferences(store);
    const mode = arpModeSel?.value || 'heights';

    let events = [];
    if (inst === 'keyboard') {
      events = getVoicingMidi(currentRoot, currentQuality, inv, inst);
      if (arpeggio && mode === 'strings') events.reverse();
    } else {
      const spec = getInstrumentSpec(inst, 'guitar');
      const shape = findFretShape(
        spec,
        new Set(getChordPcs(currentRoot, currentQuality)),
        pc(currentRoot, getChordVoicingOffsets(currentQuality, inv)[0]),
        profileSel?.value || 'traditional',
        inst,
        currentRoot,
        currentQuality
      );
      if (!shape.complete) return;
      events = shape.notes.map((n, sIdx) => (n ? { midi: n.pitch, pc: n.pc, stringIndex: sIdx } : null)).filter(Boolean);
      events = mode === 'strings' ? events.reverse() : events.sort((a, b) => a.midi - b.midi);
    }

    if (!arpeggio) {
      const strum = voice === 'steel' || voice === 'nylon';
      const when = audioEngine.getContext()?.currentTime || 0;
      events.forEach((ev, idx) => playKeyboardNote(ev.midi, {
        duration: 1.0,
        when: strum ? when + idx * 0.022 : 0,
        voice
      }));
      setHighlight(events);
      playTimers.push(setTimeout(() => setHighlight([]), 1050));
      return;
    }

    const stepMs = 300;
    events.forEach((ev, idx) => {
      playTimers.push(setTimeout(() => {
        playKeyboardNote(ev.midi, { duration: 0.4, voice });
        setHighlight([ev]);
      }, idx * stepMs));
    });
    playTimers.push(setTimeout(() => setHighlight([]), events.length * stepMs + 150));
  }

  const handlePlayChord = () => playCurrent(false);
  const handleArpeggio = () => playCurrent(true);
  const controlEls = [rootSel, qualSel, invSel, profileSel, instSel];

  controlEls.forEach(el => el?.addEventListener('change', render));
  playChordBtn?.addEventListener('click', handlePlayChord);
  arpeggioBtn?.addEventListener('click', handleArpeggio);

  const unsub = store.subscribe('accidental', render);
  render();

  return {
    destroy: () => {
      clearTimers();
      unsub();
      controlEls.forEach(el => el?.removeEventListener('change', render));
      playChordBtn?.removeEventListener('click', handlePlayChord);
      arpeggioBtn?.removeEventListener('click', handleArpeggio);
    }
  };
}