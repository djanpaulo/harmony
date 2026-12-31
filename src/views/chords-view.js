import { store as defaultStore } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import { setHarmonyContext, setActiveTab } from '../core/state/actions.js';
import { selectHarmonyContext, selectPreferences } from '../core/state/selectors.js';
import { INSTRUMENT_SPECS, getInstrumentSpec } from '../core/instruments.js';
import {
  NOTES_SHARP,
  CHORD_QUALITIES,
  getChordPcs,
  getChordVoicingOffsets,
  chordName,
  noteName,
  pc
} from '../core/music-theory.js';
import {
  getVoicingMidi,
  findFretShape
} from '../domains/chords/voicings.js';
import { analyzeChord } from '../domains/chords/analyzer.js';
import { suggestPianoFingering } from '../domains/chords/piano-fingering.js';

export { INSTRUMENT_SPECS, findFretShape, analyzeChord, suggestPianoFingering };

const ROMAN_BY_DEGREE = {
  '1': 'I',
  'b2': '♭II',
  '#1': '♯I',
  '2': 'II',
  'b3': '♭III',
  '#2': '♯II',
  '3': 'III',
  '4': 'IV',
  '#4': '♯IV',
  'b5': '♭V',
  '5': 'V',
  '#5': '♯V',
  'b6': '♭VI',
  '6': 'VI',
  'bb7': '𝄫VII',
  'b7': '♭VII',
  '7': 'VII',
  'b9': '♭IX',
  '9': 'IX',
  '#9': '♯IX',
  '11': 'XI',
  '#11': '♯XI',
  'b13': '♭XIII',
  '13': 'XIII'
};

function mapQualityToScaleMode(quality) {
  const q = String(quality || '').toLowerCase();
  if (q === 'dim' || q === 'm7b5') return 'locrian';
  if (q === '7' || q === '9' || q === '13') return 'mixolydian';
  if (q.startsWith('min') || (q.startsWith('m') && !q.startsWith('maj'))) return 'minor';
  return 'major';
}

function mapScaleModeToQuality(mode) {
  const m = String(mode || '').toLowerCase();
  if (m === 'locrian') return 'm7b5';
  if (m === 'mixolydian') return '7';
  if (['minor', 'harmonic', 'melodic', 'dorian', 'phrygian', 'pentminor', 'blues'].includes(m)) {
    return 'min';
  }
  return 'maj';
}

function getDegreeForPc(notePc, rootPc, qualityInfo) {
  const semi = ((notePc - rootPc) % 12 + 12) % 12;
  const idx = qualityInfo.i.findIndex(interval => ((interval % 12) + 12) % 12 === semi);
  return idx >= 0 ? (qualityInfo.degrees[idx] || '—') : '—';
}

function formatChordLabel(notePc, rootPc, qualityInfo, accidental, labelMode) {
  if (labelMode === 'intervals') {
    return getDegreeForPc(notePc, rootPc, qualityInfo);
  }
  if (labelMode === 'degrees') {
    const deg = getDegreeForPc(notePc, rootPc, qualityInfo);
    return ROMAN_BY_DEGREE[deg] || deg;
  }
  return noteName(notePc, accidental);
}

export function mountChordsView(container, { store = defaultStore } = {}) {
  const $ = sel => container.querySelector(sel);

  const rootSel = $('#chRoot');
  const qualSel = $('#quality');
  const invSel = $('#inversion');
  const profileSel = $('#shapeProfile');
  const instSel = $('#chInstrument');
  const displayEl = $('#chordDisplay');
  const infoEl = $('#qualityInfo');
  const diagramEl = $('#chordDiagram');
  const playChordBtn = $('#playChord');
  const arpeggioBtn = $('#arpeggio');

  // Seletor Notas | Intervalos | Graus (EX-05 - inspirado no Oolimo Fretboarder)
  let labelModeSel = $('#chordLabelMode');
  if (!labelModeSel && instSel?.parentElement?.parentElement) {
    const field = document.createElement('div');
    field.className = 'field';
    field.innerHTML = `
      <label for="chordLabelMode">EXIBIÇÃO</label>
      <select id="chordLabelMode">
        <option value="notes">Notas</option>
        <option value="intervals">Intervalos (1, 3, 5…)</option>
        <option value="degrees">Graus (I, III, V…)</option>
      </select>`;
    instSel.parentElement.insertAdjacentElement('afterend', field);
    labelModeSel = field.querySelector('#chordLabelMode');
  }

  // Seletor Horizontal | Vertical | Espelho canhoto (EX-06 - inspirado no Oolimo Fretboarder)
  let orientSel = $('#chordOrientation');
  if (!orientSel && (labelModeSel || instSel)?.parentElement?.parentElement) {
    const anchor = (labelModeSel || instSel).parentElement;
    const field = document.createElement('div');
    field.className = 'field';
    field.innerHTML = `
      <label for="chordOrientation">ORIENTAÇÃO</label>
      <select id="chordOrientation">
        <option value="horizontal">Horizontal (padrão)</option>
        <option value="vertical">Vertical (lead sheet)</option>
        <option value="lefty">Espelho canhoto</option>
      </select>`;
    anchor.insertAdjacentElement('afterend', field);
    orientSel = field.querySelector('#chordOrientation');
  }

  // Seletor Mão Direita | Mão Esquerda | Ambas (EX-12 - Piano / ScaleSpace)
  let handSel = $('#chordPianoHand');
  if (!handSel && (orientSel || labelModeSel || instSel)?.parentElement?.parentElement) {
    const anchor = (orientSel || labelModeSel || instSel).parentElement;
    const field = document.createElement('div');
    field.className = 'field';
    field.innerHTML = `
      <label for="chordPianoHand">MÃO (PIANO)</label>
      <select id="chordPianoHand">
        <option value="rh">Mão direita (MD)</option>
        <option value="lh">Mão esquerda (ME)</option>
        <option value="both">Ambas (ME: R/5 · MD)</option>
      </select>`;
    anchor.insertAdjacentElement('afterend', field);
    handSel = field.querySelector('#chordPianoHand');
  }

  // Barra de Dicionário Unificado (EX-08) + Análise Reversa (EX-09) + Navegação contextual (EX-10)
  let toScaleBtn = $('#chordToScaleBtn');
  let toBassBtn = $('#chordToBassBtn');
  let modeToggleBtn = $('#chordAnalyzerToggle');
  let clearAnalyzerBtn = $('#chordAnalyzerClear');
  if (!toScaleBtn && qualSel?.parentElement?.parentElement) {
    const bar = document.createElement('div');
    bar.id = 'chordDictBar';
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0;';

    modeToggleBtn = document.createElement('button');
    modeToggleBtn.id = 'chordAnalyzerToggle';
    modeToggleBtn.type = 'button';
    modeToggleBtn.setAttribute('aria-pressed', 'false');
    modeToggleBtn.textContent = 'Analisar no braço ("O que estou tocando?")';

    clearAnalyzerBtn = document.createElement('button');
    clearAnalyzerBtn.id = 'chordAnalyzerClear';
    clearAnalyzerBtn.type = 'button';
    clearAnalyzerBtn.textContent = 'Limpar notas';
    clearAnalyzerBtn.hidden = true;

    toScaleBtn = document.createElement('button');
    toScaleBtn.id = 'chordToScaleBtn';
    toScaleBtn.type = 'button';
    toScaleBtn.textContent = '↗ Estudar escala compatível';
    toScaleBtn.title = 'Abrir esta tônica e modo na aba Escalas nos instrumentos';

    toBassBtn = document.createElement('button');
    toBassBtn.id = 'chordToBassBtn';
    toBassBtn.type = 'button';
    toBassBtn.textContent = '↗ Praticar no Baixo';
    toBassBtn.title = 'Abrir o laboratório de Baixo com esta tônica e modo';

    bar.append(modeToggleBtn, clearAnalyzerBtn, toScaleBtn, toBassBtn);
    qualSel.parentElement.parentElement.insertAdjacentElement('afterend', bar);
  }

  let playTimers = [];
  let currentRoot = selectHarmonyContext(store).key;
  let currentQuality = mapScaleModeToQuality(selectHarmonyContext(store).mode);
  if (qualSel && [...qualSel.options].some(o => o.value === currentQuality)) {
    qualSel.value = currentQuality;
  }
  let analyzerMode = false;
  // Para cordas: Map<stringIndex, { f, pitch, pc }>; para teclado: Map<midi, { pitch, pc }>
  const analyzerSelection = new Map();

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

  function renderAnalyzerMode() {
    const inst = instSel?.value || 'guitar';
    const { accidental: acc } = selectHarmonyContext(store);
    const { globalVoice: voice } = selectPreferences(store);
    const selectedNotes = [...analyzerSelection.values()].map(n => ({ midi: n.pitch, pc: n.pc }));
    const candidates = analyzeChord(selectedNotes, { accidental: acc });
    const top = candidates[0];

    if (displayEl) {
      displayEl.innerHTML = selectedNotes.length
        ? selectedNotes
            .slice()
            .sort((a, b) => a.midi - b.midi)
            .map(n => `<span class="note" data-pc="${n.pc}">${noteName(n.pc, acc)}</span>`)
            .join('')
        : '<span class="muted">Clique nas casas ou teclas abaixo para montar um acorde.</span>';
    }

    if (infoEl) {
      if (!selectedNotes.length) {
        infoEl.innerHTML = '<p class="hint"><strong>Modo Análise Reversa</strong> · clique livremente nas casas ou teclas para identificar o acorde.</p>';
      } else if (!top) {
        infoEl.innerHTML = '<p class="hint"><strong>Acorde não identificado</strong> · tente adicionar ou trocar uma nota.</p>';
      } else {
        const alt = candidates.slice(1).map(c => c.symbol).join(' · ');
        const invText = top.isInversion ? ' · inversão' : '';
        const statusText = top.exact ? 'correspondência exata' : 'aproximado';
        infoEl.innerHTML = `
          <p class="hint"><strong>${top.symbol}</strong> · ${top.label}${invText} <small>(${statusText})</small></p>
          <p class="muted">Notas: ${top.notes.join(' – ')} · Intervalos: ${top.intervals.join(' – ')}.</p>
          ${alt ? `<p class="muted">Outras leituras: ${alt}.</p>` : ''}`;
      }
    }

    if (!diagramEl) return;

    if (inst === 'keyboard') {
      const whitePC = [0, 2, 4, 5, 7, 9, 11];
      const blackAfter = new Set([0, 2, 5, 7, 9]);
      const whites = [];
      for (let o = 3; o <= 4; o++) for (const p of whitePC) whites.push({ pc: p, midi: (o + 1) * 12 + p });
      whites.push({ pc: 0, midi: 72 });

      const w = 560, wh = 140, topY = 25;
      const keyW = Math.min(38, (w - 24) / whites.length);
      const start = (w - whites.length * keyW) / 2;

      let svg = `<svg viewBox="0 0 ${w} 185">`;
      whites.forEach((n, i) => {
        const x = start + i * keyW;
        const on = analyzerSelection.has(n.midi);
        const rt = top && n.pc === top.root;
        svg += `<rect data-az-midi="${n.midi}" data-pc="${n.pc}" x="${x}" y="${topY}" width="${keyW}" height="${wh}" rx="3" class="${on ? (rt ? 'piano-root' : 'piano-active') : 'piano-white'}" style="cursor:pointer"/>`;
        if (on) {
          svg += `<text x="${x + keyW / 2}" y="${topY + wh - 10}" fill="${rt ? 'var(--hl-root-ink)' : 'var(--hl-scale-ink)'}" font-size="10" font-weight="800" text-anchor="middle" style="pointer-events:none">${noteName(n.pc, acc)}</text>`;
        }
      });
      whites.forEach((n, i) => {
        if (i === whites.length - 1 || !blackAfter.has(n.pc)) return;
        const bw = Math.min(24, keyW * 0.65);
        const x = start + (i + 1) * keyW - bw / 2;
        const m = n.midi + 1;
        const notePc = m % 12;
        const on = analyzerSelection.has(m);
        const rt = top && notePc === top.root;
        svg += `<rect data-az-midi="${m}" data-pc="${notePc}" x="${x}" y="${topY}" width="${bw}" height="86" rx="3" class="${on ? (rt ? 'piano-root' : 'piano-black-active') : 'piano-black'}" style="cursor:pointer"/>`;
        if (on) {
          svg += `<text x="${x + bw / 2}" y="${topY + 74}" fill="${rt ? 'var(--hl-root-ink)' : 'var(--hl-scale-ink)'}" font-size="9" font-weight="800" text-anchor="middle" style="pointer-events:none">${noteName(notePc, acc)}</text>`;
        }
      });
      svg += '</svg>';

      diagramEl.innerHTML = `
        <div class="diagram-title">
          <strong>Teclado · Análise Reversa</strong>
          <span>${top ? top.symbol : 'Clique nas teclas para montar'}</span>
        </div>${svg}`;

      diagramEl.querySelectorAll('[data-az-midi]').forEach(el => {
        el.addEventListener('click', async () => {
          const midi = Number(el.dataset.azMidi);
          const notePc = Number(el.dataset.pc);
          if (analyzerSelection.has(midi)) {
            analyzerSelection.delete(midi);
          } else {
            analyzerSelection.set(midi, { pitch: midi, pc: notePc });
            await audioEngine.ensure();
            playKeyboardNote(midi, { duration: 0.7, voice });
          }
          renderAnalyzerMode();
        });
      });
      return;
    }

    const spec = getInstrumentSpec(inst, 'guitar');
    const stringCount = spec.tuning.length;
    const maxFret = 12;
    const w = 620, h = 230, left = 48, right = 18, topY = 34, bottom = 26;
    const bw = w - left - right, bh = h - topY - bottom;
    const rg = bh / Math.max(1, stringCount - 1);
    const fretSpan = maxFret + 1;
    const cellW = bw / fretSpan;

    let svg = `<svg viewBox="0 0 ${w} ${h}">`;
    for (let f = 0; f <= maxFret; f++) {
      const x = left + f * cellW;
      svg += `<line class="fretline" x1="${x + cellW}" y1="${topY - 8}" x2="${x + cellW}" y2="${h - bottom + 6}" style="${f === 0 ? 'stroke-width:3.5' : ''}"/>`;
      svg += `<text class="fretlabel" x="${x + cellW / 2}" y="${topY - 14}" text-anchor="middle">${f}</text>`;
    }

    for (let r = 0; r < stringCount; r++) {
      const sIdx = stringCount - 1 - r;
      const y = topY + r * rg;
      const chosen = analyzerSelection.get(sIdx);
      svg += `<line class="stringline" x1="${left}" y1="${y}" x2="${w - right}" y2="${y}"/>`;
      svg += `<text class="stringlabel" x="${left - 10}" y="${y + 4}" text-anchor="end">${spec.labels[sIdx]}</text>`;

      for (let f = 0; f <= maxFret; f++) {
        const cx = left + f * cellW + cellW / 2;
        const midi = spec.tuning[sIdx] + f;
        const notePc = pc(midi);
        const on = chosen && chosen.f === f;
        const rt = on && top && notePc === top.root;

        if (on) {
          svg += `<circle data-az-str="${sIdx}" data-az-fret="${f}" class="${rt ? 'dotroot' : 'dotnote'}" cx="${cx}" cy="${y}" r="11" style="cursor:pointer"/>`;
          svg += `<text class="notetext ${rt ? 'root-text' : 'chord-text'}" x="${cx}" y="${y + 0.5}" style="pointer-events:none">${noteName(notePc, acc)}</text>`;
        } else {
          svg += `<rect data-az-str="${sIdx}" data-az-fret="${f}" x="${left + f * cellW}" y="${y - rg / 2 + 2}" width="${cellW}" height="${Math.max(16, rg - 4)}" fill="transparent" style="cursor:pointer"/>`;
        }
      }
    }
    svg += '</svg>';

    diagramEl.innerHTML = `
      <div class="diagram-title">
        <strong>${spec.name} · Análise Reversa</strong>
        <span>${top ? top.symbol : 'Clique nas casas (0–12)'}</span>
      </div>${svg}`;

    diagramEl.querySelectorAll('[data-az-str]').forEach(el => {
      el.addEventListener('click', async () => {
        const sIdx = Number(el.dataset.azStr);
        const f = Number(el.dataset.azFret);
        const prev = analyzerSelection.get(sIdx);
        if (prev && prev.f === f) {
          analyzerSelection.delete(sIdx);
        } else {
          const midi = spec.tuning[sIdx] + f;
          analyzerSelection.set(sIdx, { f, pitch: midi, pc: pc(midi) });
          await audioEngine.ensure();
          playKeyboardNote(midi, { duration: 0.7, voice });
        }
        renderAnalyzerMode();
      });
    });
  }

  function renderFretboardSvg(spec, shape, { windowStart, visibleFrets, acc, qInfo, labelMode, orientation }) {
    const stringCount = spec.tuning.length;

    if (orientation === 'vertical') {
      const w = 360;
      const h = 300;
      const left = 56;
      const right = 42;
      const top = 46;
      const bottom = 28;
      const bw = w - left - right;
      const bh = h - top - bottom;
      const sg = bw / Math.max(1, stringCount - 1);

      let svg = `<svg viewBox="0 0 ${w} ${h}">`;
      for (let f = 0; f <= visibleFrets; f++) {
        const y = top + (bh * f) / visibleFrets;
        const abs = windowStart + f;
        svg += `<line class="fretline" x1="${left - 6}" y1="${y}" x2="${w - right + 6}" y2="${y}" style="${abs === 0 ? 'stroke-width:4' : ''}"/>`;
        if (abs > 0) {
          svg += `<text class="fretlabel" x="${left - 20}" y="${top + (bh * (f - 0.5)) / visibleFrets + 4}" text-anchor="end">${abs}</text>`;
        }
      }

      for (let sIdx = 0; sIdx < stringCount; sIdx++) {
        const x = left + sIdx * sg;
        const note = shape.notes[sIdx];
        svg += `<line class="stringline" x1="${x}" y1="${top}" x2="${x}" y2="${h - bottom}"/>`;
        svg += `<text class="stringlabel" x="${x}" y="${top - 16}" text-anchor="middle">${spec.labels[sIdx]}</text>`;
        if (note) {
          const y = note.f === 0 && windowStart === 0
            ? top - 1
            : top + (bh * (note.f - windowStart - 0.5)) / visibleFrets;
          const text = formatChordLabel(note.pc, currentRoot, qInfo, acc, labelMode);
          svg += `<circle data-string-index="${sIdx}" data-pc="${note.pc}" data-midi="${note.pitch}" class="${note.pc === currentRoot ? 'dotroot' : 'dotnote'}" cx="${x}" cy="${y}" r="11"/>`;
          svg += `<text class="notetext ${note.pc === currentRoot ? 'root-text' : 'chord-text'}" x="${x}" y="${y + 0.5}">${text}</text>`;
        }
      }
      svg += '</svg>';
      return svg;
    }

    const isLefty = orientation === 'lefty';
    const w = 560, h = 225, left = 64, right = 64, top = 38, bottom = 30;
    const bw = w - left - right, bh = h - top - bottom, rg = bh / Math.max(1, stringCount - 1);
    const fretLineX = f => isLefty
      ? w - right - (bw * f) / visibleFrets
      : left + (bw * f) / visibleFrets;
    const fretCenterX = f => isLefty
      ? w - right - (bw * (f - 0.5)) / visibleFrets
      : left + (bw * (f - 0.5)) / visibleFrets;

    let svg = `<svg viewBox="0 0 ${w} ${h}">`;
    for (let f = 0; f <= visibleFrets; f++) {
      const x = fretLineX(f);
      const abs = windowStart + f;
      svg += `<line class="fretline" x1="${x}" y1="${top - 9}" x2="${x}" y2="${h - bottom + 6}" style="${abs === 0 ? 'stroke-width:4' : ''}"/>`;
      if (abs > 0) svg += `<text class="fretlabel" x="${fretCenterX(f)}" y="${top - 17}">${abs}</text>`;
    }

    for (let r = 0; r < stringCount; r++) {
      const y = top + r * rg;
      const sIdx = stringCount - 1 - r;
      const note = shape.notes[sIdx];
      svg += `<line class="stringline" x1="${left}" y1="${y}" x2="${w - right}" y2="${y}"/>`;
      if (isLefty) {
        svg += `<text class="stringlabel" x="${w - right + 10}" y="${y}" text-anchor="start">${spec.labels[sIdx]}</text>`;
      } else {
        svg += `<text class="stringlabel" x="${left - 10}" y="${y}">${spec.labels[sIdx]}</text>`;
      }
      if (note) {
        const x = note.f === 0 && windowStart === 0
          ? (isLefty ? w - right + 1 : left - 1)
          : fretCenterX(note.f - windowStart);
        const text = formatChordLabel(note.pc, currentRoot, qInfo, acc, labelMode);
        svg += `<circle data-string-index="${sIdx}" data-pc="${note.pc}" data-midi="${note.pitch}" class="${note.pc === currentRoot ? 'dotroot' : 'dotnote'}" cx="${x}" cy="${y}" r="11"/>`;
        svg += `<text class="notetext ${note.pc === currentRoot ? 'root-text' : 'chord-text'}" x="${x}" y="${y + 0.5}">${text}</text>`;
      }
    }
    svg += '</svg>';
    return svg;
  }

  function renderDiagram() {
    if (analyzerMode) {
      renderAnalyzerMode();
      return;
    }
    if (!diagramEl) return;
    const inst = instSel?.value || 'guitar';
    const inv = Number(invSel?.value) || 0;
    const profile = profileSel?.value || 'traditional';
    const labelMode = labelModeSel?.value || 'notes';
    const orientation = orientSel?.value || 'horizontal';
    const hand = handSel?.value || 'rh';
    const { accidental: acc } = selectHarmonyContext(store);
    const qInfo = CHORD_QUALITIES[currentQuality] || CHORD_QUALITIES.maj;
    const offsets = getChordVoicingOffsets(currentQuality, inv);
    const bassPc = pc(currentRoot, offsets[0]);

    if (orientSel) orientSel.disabled = inst === 'keyboard';
    if (handSel) handSel.disabled = inst !== 'keyboard';

    if (inst === 'keyboard') {
      const voicing = getVoicingMidi(currentRoot, currentQuality, inv, inst)
        .slice()
        .sort((a, b) => a.midi - b.midi);
      const fingering = suggestPianoFingering(voicing.length, { inversion: inv, hand });
      const fingerByMidi = new Map();
      voicing.forEach((v, idx) => {
        if (fingering.fingers[idx]) fingerByMidi.set(v.midi, fingering.fingers[idx]);
      });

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
        if (on) {
          const text = formatChordLabel(n.pc, currentRoot, qInfo, acc, labelMode);
          const finger = fingerByMidi.get(n.midi);
          if (finger) {
            svg += `<text x="${x + keyW / 2}" y="${top + wh - 26}" fill="${rt ? 'var(--hl-root-ink)' : 'var(--hl-scale-ink)'}" font-size="10" font-weight="800" text-anchor="middle" style="pointer-events:none">${finger}</text>`;
          }
          svg += `<text x="${x + keyW / 2}" y="${top + wh - 10}" fill="${rt ? 'var(--hl-root-ink)' : 'var(--hl-scale-ink)'}" font-size="10" font-weight="800" text-anchor="middle">${text}</text>`;
        }
      });
      whites.forEach((n, i) => {
        if (!blackAfter.has(n.pc)) return;
        const bw = Math.min(24, keyW * 0.65);
        const x = start + (i + 1) * keyW - bw / 2;
        const m = n.midi + 1;
        const notePc = m % 12;
        const on = active.has(m);
        const rt = notePc === currentRoot;
        svg += `<rect data-pc="${notePc}" data-midi="${m}" x="${x}" y="${top}" width="${bw}" height="86" rx="3" class="${on ? (rt ? 'piano-root' : 'piano-black-active') : 'piano-black'}"/>`;
        if (on) {
          const text = formatChordLabel(notePc, currentRoot, qInfo, acc, labelMode);
          const finger = fingerByMidi.get(m);
          if (finger) {
            svg += `<text x="${x + bw / 2}" y="${top + 60}" fill="${rt ? 'var(--hl-root-ink)' : 'var(--hl-scale-ink)'}" font-size="9" font-weight="800" text-anchor="middle" style="pointer-events:none">${finger}</text>`;
          }
          svg += `<text x="${x + bw / 2}" y="${top + 74}" fill="${rt ? 'var(--hl-root-ink)' : 'var(--hl-scale-ink)'}" font-size="9" font-weight="800" text-anchor="middle" style="pointer-events:none">${text}</text>`;
        }
      });
      svg += '</svg>';

      diagramEl.innerHTML = `
        <div class="diagram-title">
          <strong>Teclado</strong>
          <span>${chordName(currentRoot, currentQuality, acc)} (baixo: ${noteName(bassPc, acc)}) · ${fingering.label}</span>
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

    const svg = renderFretboardSvg(spec, shape, {
      windowStart,
      visibleFrets,
      acc,
      qInfo,
      labelMode,
      orientation
    });

    const orientLabel = orientation === 'vertical'
      ? ' · Vertical'
      : orientation === 'lefty'
        ? ' · Canhoto'
        : '';

    diagramEl.innerHTML = `
      <div class="diagram-title">
        <strong>${spec.name}${orientLabel}</strong>
        <span>${chordName(currentRoot, currentQuality, acc)} (baixo: ${noteName(bassPc, acc)})</span>
      </div>${svg}`;
  }

  function render() {
    if (analyzerMode) {
      renderAnalyzerMode();
      return;
    }
    const harmony = selectHarmonyContext(store);
    currentRoot = Number(rootSel?.value ?? harmony.key);
    currentQuality = qualSel?.value || currentQuality || 'maj';
    const acc = harmony.accidental;
    const qInfo = CHORD_QUALITIES[currentQuality] || CHORD_QUALITIES.maj;
    const inv = Number(invSel?.value) || 0;
    const inst = instSel?.value || 'guitar';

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
      const fingering = inst === 'keyboard'
        ? suggestPianoFingering(offsets.length, { inversion: inv, hand: handSel?.value || 'rh' })
        : null;
      infoEl.innerHTML = `
        <p class="hint"><strong>${chordName(currentRoot, currentQuality, acc)}</strong> · ${qInfo.label}</p>
        <p class="muted">Fórmula intervalar: ${qInfo.degrees.join(' – ')}.</p>
        <p class="muted">Semitons a partir da fundamental: ${qInfo.i.join(' – ')}.</p>
        ${fingering ? `<p class="muted"><strong>Digitação sugerida (${fingering.label}).</strong></p>` : ''}`;
    }

    renderDiagram();
  }

  async function playCurrent(arpeggio = false) {
    await audioEngine.ensure();
    clearTimers();

    const inst = instSel?.value || 'guitar';
    const inv = Number(invSel?.value) || 0;
    const { globalVoice: voice } = selectPreferences(store);

    let events = [];
    if (analyzerMode) {
      events = [...analyzerSelection.values()]
        .map(n => ({ midi: n.pitch, pc: n.pc }))
        .sort((a, b) => a.midi - b.midi);
      if (!events.length) return;
    } else if (inst === 'keyboard') {
      events = getVoicingMidi(currentRoot, currentQuality, inv, inst)
        .slice()
        .sort((a, b) => a.midi - b.midi);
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
      events = shape.notes
        .map((n, sIdx) => (n ? { midi: n.pitch, pc: n.pc, stringIndex: sIdx } : null))
        .filter(Boolean)
        .sort((a, b) => a.midi - b.midi);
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

    // EX-23: ida e volta (grave -> agudo -> grave) sem repetir a nota mais aguda
    const sequence = events.length > 1
      ? [...events, ...events.slice(0, -1).reverse()]
      : events;

    const stepMs = 260;
    sequence.forEach((ev, idx) => {
      playTimers.push(setTimeout(() => {
        playKeyboardNote(ev.midi, { duration: 0.38, voice });
        setHighlight([ev]);
      }, idx * stepMs));
    });
    playTimers.push(setTimeout(() => setHighlight([]), sequence.length * stepMs + 150));
  }

  const handleRootChange = () => {
    currentRoot = Number(rootSel.value);
    setHarmonyContext(store, { key: currentRoot });
    render();
  };

  const handleToggleAnalyzer = () => {
    analyzerMode = !analyzerMode;
    if (modeToggleBtn) {
      modeToggleBtn.setAttribute('aria-pressed', String(analyzerMode));
      modeToggleBtn.textContent = analyzerMode
        ? '← Voltar ao Construtor'
        : 'Analisar no braço ("O que estou tocando?")';
    }
    if (clearAnalyzerBtn) clearAnalyzerBtn.hidden = !analyzerMode;
    render();
  };

  const handleClearAnalyzer = () => {
    analyzerSelection.clear();
    renderAnalyzerMode();
  };

  const handleInstrumentChange = () => {
    if (analyzerMode) analyzerSelection.clear();
    render();
  };

  const handleToScale = () => {
    const mode = mapQualityToScaleMode(currentQuality);
    setHarmonyContext(store, { key: currentRoot, mode });
    setActiveTab(store, 'escalas-instrumentos');
  };

  const handleToBass = () => {
    const mode = mapQualityToScaleMode(currentQuality);
    setHarmonyContext(store, { key: currentRoot, mode });
    setActiveTab(store, 'baixo5');
  };

  const handlePlayChord = () => playCurrent(false);
  const handleArpeggio = () => playCurrent(true);
  const controlEls = [qualSel, invSel, profileSel, labelModeSel, orientSel, handSel];

  rootSel?.addEventListener('change', handleRootChange);
  controlEls.forEach(el => el?.addEventListener('change', render));
  instSel?.addEventListener('change', handleInstrumentChange);
  modeToggleBtn?.addEventListener('click', handleToggleAnalyzer);
  clearAnalyzerBtn?.addEventListener('click', handleClearAnalyzer);
  toScaleBtn?.addEventListener('click', handleToScale);
  toBassBtn?.addEventListener('click', handleToBass);
  playChordBtn?.addEventListener('click', handlePlayChord);
  arpeggioBtn?.addEventListener('click', handleArpeggio);

  const unsub = store.subscribe(['key', 'mode', 'accidental'], (state, changedKey) => {
    const harmony = selectHarmonyContext(store);
    if (rootSel && Number(rootSel.value) !== harmony.key) {
      rootSel.value = String(harmony.key);
    }
    currentRoot = harmony.key;

    if (changedKey === 'mode') {
      const nextQual = mapScaleModeToQuality(harmony.mode);
      if (qualSel && [...qualSel.options].some(o => o.value === nextQual)) {
        qualSel.value = nextQual;
        currentQuality = nextQual;
      }
    }
    render();
  });

  render();

  return {
    destroy: () => {
      clearTimers();
      unsub();
      rootSel?.removeEventListener('change', handleRootChange);
      controlEls.forEach(el => el?.removeEventListener('change', render));
      instSel?.removeEventListener('change', handleInstrumentChange);
      modeToggleBtn?.removeEventListener('click', handleToggleAnalyzer);
      clearAnalyzerBtn?.removeEventListener('click', handleClearAnalyzer);
      toScaleBtn?.removeEventListener('click', handleToScale);
      toBassBtn?.removeEventListener('click', handleToBass);
      playChordBtn?.removeEventListener('click', handlePlayChord);
      arpeggioBtn?.removeEventListener('click', handleArpeggio);
    }
  };
}