import { store } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import {
  NOTES_SHARP,
  CHORD_QUALITIES,
  getChordPcs,
  getChordVoicingOffsets,
  chordName,
  noteName,
  pc
} from '../core/music-theory.js';

export const INSTRUMENT_SPECS = {
  guitar:  { name: 'Violão · 6 cordas', tuning: [40, 45, 50, 55, 59, 64], labels: ['E', 'A', 'D', 'G', 'B', 'E'], maxFret: 12 },
  ukulele: { name: 'Ukulele · 4 cordas', tuning: [67, 60, 64, 69],        labels: ['G', 'C', 'E', 'A'],           maxFret: 12 },
  bass5:   { name: 'Baixo 5 cordas',    tuning: [23, 28, 33, 38, 43],     labels: ['B', 'E', 'A', 'D', 'G'],      maxFret: 12 }
};

const GUITAR_OPEN_SHAPES = {
  '0:maj':  [null, 3, 2, 0, 1, 0],
  '2:maj':  [null, null, 0, 2, 3, 2],
  '4:maj':  [0, 2, 2, 1, 0, 0],
  '5:maj':  [1, 3, 3, 2, 1, 1],
  '7:maj':  [3, 2, 0, 0, 0, 3],
  '9:maj':  [null, 0, 2, 2, 2, 0],
  '9:min':  [null, 0, 2, 2, 1, 0],
  '4:min':  [0, 2, 2, 0, 0, 0],
  '2:min':  [null, null, 0, 2, 3, 1],
  '0:7':    [null, 3, 2, 3, 1, 0],
  '2:7':    [null, null, 0, 2, 1, 2],
  '4:7':    [0, 2, 0, 1, 0, 0],
  '7:7':    [3, 2, 0, 0, 0, 1],
  '9:7':    [null, 0, 2, 0, 2, 0],
  '11:7':   [null, 2, 1, 2, 0, 2],
  '0:maj7': [null, 3, 2, 0, 0, 0],
  '5:maj7': [null, null, 3, 2, 1, 0],
  '9:min7': [null, 0, 2, 0, 1, 0],
  '4:min7': [0, 2, 0, 0, 0, 0],
  '2:min7': [null, null, 0, 2, 1, 1]
};

const UKULELE_OPEN_SHAPES = {
  '0:maj':  [0, 0, 0, 3],
  '2:maj':  [2, 2, 2, 0],
  '5:maj':  [2, 0, 1, 0],
  '7:maj':  [0, 2, 3, 2],
  '9:maj':  [2, 1, 0, 0],
  '9:min':  [2, 0, 0, 0],
  '4:min':  [0, 4, 3, 2],
  '2:min':  [2, 2, 1, 0],
  '0:7':    [0, 0, 0, 1],
  '7:7':    [0, 2, 1, 2],
  '9:7':    [0, 1, 0, 0]
};

function buildFromTemplate(spec, frets) {
  if (
    !Array.isArray(frets)
    || frets.length !== spec.tuning.length
    || frets.some(fret => fret !== null && (!Number.isInteger(fret) || fret < 0 || fret > spec.maxFret))
  ) return null;

  const notes = frets.map((fret, index) => {
    if (fret === null) return null;
    const midi = spec.tuning[index] + fret;
    return { f: fret, pitch: midi, pc: pc(midi), open: fret === 0 };
  });
  const fretted = notes.filter(note => note && note.f > 0).map(note => note.f);
  return {
    notes,
    fretMin: fretted.length ? Math.min(...fretted) : 0,
    fretMax: fretted.length ? Math.max(...fretted) : 0,
    complete: true
  };
}

function getVoicingMidi(root, quality, inversion, instrument) {
  const offsets = getChordVoicingOffsets(quality, inversion);
  const oct = { bass5: 2, guitar: 3, ukulele: 4, keyboard: 4 }[instrument] ?? 3;
  const rootMidi = oct * 12 + root;
  const degrees = CHORD_QUALITIES[quality]?.degrees || [];

  return offsets.map(offset => {
    const semi = offset % 12;
    const degIdx = CHORD_QUALITIES[quality]?.i.indexOf(semi) ?? 0;
    return {
      midi: rootMidi + offset,
      pc: pc(root, offset),
      interval: degrees[degIdx] || '—'
    };
  });
}

export function findFretShape(spec, tones, bassPc, profile = 'traditional', inst = 'guitar', root = null, quality = null) {
  const maxFret = profile === 'advanced' ? 15 : 12;
  const maxSpan = profile === 'traditional' ? 4 : profile === 'alternative' ? 5 : 7;
  const minVoices = inst === 'guitar' ? 4 : 3;
  const maxVoices = inst === 'bass5' ? 4 : spec.tuning.length;

  if (profile === 'traditional' && root !== null && quality !== null) {
    const templates = inst === 'guitar'
      ? GUITAR_OPEN_SHAPES
      : inst === 'ukulele'
        ? UKULELE_OPEN_SHAPES
        : null;
    const frets = templates?.[`${root}:${quality}`];
    const candidate = frets ? buildFromTemplate(spec, frets) : null;
    if (candidate) {
      const sounding = candidate.notes.filter(Boolean);
      const ordered = [...sounding].sort((a, b) => a.pitch - b.pitch);
      const candidatePcs = new Set(sounding.map(note => note.pc));
      const span = candidate.fretMax - candidate.fretMin;
      const valid = sounding.length >= minVoices
        && sounding.length <= maxVoices
        && ordered[0]?.pc === bassPc
        && [...tones].every(tone => candidatePcs.has(tone))
        && span <= maxSpan;
      if (valid) return candidate;
    }
  }

  const opts = spec.tuning.map(open => {
    const a = [null];
    for (let f = 0; f <= maxFret; f++) {
      const midi = open + f;
      const p = ((midi % 12) + 12) % 12;
      if (tones.has(p)) a.push({ f, pitch: midi, pc: p, open: f === 0 });
    }
    return a;
  });

  let best = null;
  let bestScore = Infinity;

  function walk(i, chosen) {
    if (i === opts.length) {
      const sounding = chosen.filter(Boolean);
      if (sounding.length < minVoices || sounding.length > maxVoices) return;

      const activeIdx = chosen.map((note, idx) => (note ? idx : -1)).filter(idx => idx >= 0);
      const firstIdx = activeIdx[0];
      const lastIdx = activeIdx[activeIdx.length - 1];
      if (inst === 'bass5' && lastIdx - firstIdx > 3) return;

      let innerMuted = 0;
      for (let index = firstIdx; index <= lastIdx; index++) {
        if (!chosen[index]) innerMuted++;
      }

      const pcs = new Set(sounding.map(n => n.pc));
      if ([...tones].some(t => !pcs.has(t))) return;

      const ordered = sounding.slice().sort((a, b) => a.pitch - b.pitch);
      if (ordered[0].pc !== bassPc) return;

      const fretted = sounding.filter(n => n.f > 0).map(n => n.f);
      const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
      if (span > maxSpan) return;

      const openCount = sounding.filter(n => n.open).length;
      const minFret = fretted.length ? Math.min(...fretted) : 0;
      const avgFret = fretted.length ? fretted.reduce((sum, fret) => sum + fret, 0) / fretted.length : 0;
      const outerMuted = chosen.length - sounding.length - innerMuted;
      const score =
        innerMuted * 40 +
        minFret * 6 +
        avgFret * 3 +
        span * 8 +
        outerMuted * 3 -
        (inst !== 'bass5' && profile === 'traditional' ? openCount * 4 : 0) -
        (inst === 'guitar' ? sounding.length * 2 : 0);

      if (score < bestScore) {
        bestScore = score;
        best = {
          notes: chosen.map(n => (n ? { ...n } : null)),
          fretMin: fretted.length ? Math.min(...fretted) : 0,
          fretMax: fretted.length ? Math.max(...fretted) : 0,
          complete: true
        };
      }
      return;
    }
    for (const opt of opts[i]) walk(i + 1, [...chosen, opt]);
  }

  walk(0, []);
  return best || { notes: [], complete: false, reason: 'Não há shape completo dentro dos limites desta família.' };
}

export function mountChordsView(container) {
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

  let playTimers = [];
  let currentRoot = store.get('key');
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
    const acc = store.get('accidental');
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

    const spec = INSTRUMENT_SPECS[inst] || INSTRUMENT_SPECS.guitar;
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
    currentRoot = Number(rootSel?.value ?? store.get('key'));
    currentQuality = qualSel?.value || 'maj';
    const acc = store.get('accidental');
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
        <p><b>${chordName(currentRoot, currentQuality, acc)}</b> · ${qInfo.label}</p>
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
    const voice = store.get('globalVoice');
    const mode = arpModeSel?.value || 'heights';

    let events = [];
    if (inst === 'keyboard') {
      events = getVoicingMidi(currentRoot, currentQuality, inv, inst);
      if (arpeggio && mode === 'strings') events.reverse();
    } else {
      const spec = INSTRUMENT_SPECS[inst] || INSTRUMENT_SPECS.guitar;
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

  [rootSel, qualSel, invSel, profileSel, instSel].forEach(el => el?.addEventListener('change', render));
  $('#playChord')?.addEventListener('click', () => playCurrent(false));
  $('#arpeggio')?.addEventListener('click', () => playCurrent(true));

  const unsub = store.subscribe('accidental', render);
  render();

  return {
    destroy: () => {
      clearTimers();
      unsub();
    }
  };
}