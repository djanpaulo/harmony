import { store as defaultStore } from '../core/store.js';
import { noteName, SCALE_FORMULAS } from '../core/music-theory.js';
import { getInstrumentSpec } from '../core/instruments.js';
import { buildScaleShape } from '../core/fretboard-engine.js';
import { setHarmonyContext, setActiveTab } from '../core/state/actions.js';
import { selectHarmonyContext, selectScaleConfig } from '../core/state/selectors.js';

const MODE_LABELS_PT = {
  major: 'Maior (Jônio)',
  minor: 'Menor natural (Eólio)',
  harmonic: 'Menor harmônica',
  melodic: 'Menor melódica',
  dorian: 'Dórico',
  phrygian: 'Frígio',
  lydian: 'Lídio',
  mixolydian: 'Mixolídio',
  locrian: 'Lócrio',
  pentMajor: 'Pentatônica maior',
  pentMinor: 'Pentatônica menor',
  blues: 'Blues'
};

export function mountScalesView(container, { onPlayScaleNote, onStopScalePlayback, store = defaultStore } = {}) {
  const diagramEl = container.querySelector('#scaleInstrumentDiagram');
  const formulaEl = container.querySelector('#scaleFormula');
  const formulaTitleEl = container.querySelector('#scaleFormulaTitle');
  const instSel = container.querySelector('#scaleInstrument');
  if (instSel && ![...instSel.options].some(o => o.value === 'keyboard')) {
    const opt = document.createElement('option');
    opt.value = 'keyboard';
    opt.textContent = 'Teclado';
    instSel.append(opt);
  }
  const strategySel = container.querySelector('#scaleStrategy');
  const shapeSel = container.querySelector('#scaleShape');
  const posSel = container.querySelector('#scalePosition');
  const labelModeSel = container.querySelector('#scaleLabelMode');
  const fingersChk = container.querySelector('#showScaleFingers');
  const bpmInput = container.querySelector('#scaleLabBpm');
  const playButton = container.querySelector('#playInstrumentScale');
  const stopButton = container.querySelector('#stopInstrumentScale');
  const playbackStatus = container.querySelector('#scalePlaybackStatus');

  // Seletor de Tom e Escala/Modo sincronizado com o store (EX-10)
  let scaleKeySel = container.querySelector('#scaleRootSelect');
  let scaleModeSel = container.querySelector('#scaleModeSelect');
  if (!scaleKeySel && instSel?.parentElement?.parentElement) {
    const row = instSel.parentElement.parentElement;

    const keyField = document.createElement('div');
    keyField.className = 'field';
    keyField.innerHTML = `<label for="scaleRootSelect">TOM</label><select id="scaleRootSelect"></select>`;
    scaleKeySel = keyField.querySelector('#scaleRootSelect');
    const acc = selectHarmonyContext(store).accidental;
    for (let i = 0; i < 12; i++) {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = noteName(i, acc);
      scaleKeySel.append(o);
    }

    const modeField = document.createElement('div');
    modeField.className = 'field';
    modeField.innerHTML = `<label for="scaleModeSelect">ESCALA / MODO</label><select id="scaleModeSelect"></select>`;
    scaleModeSel = modeField.querySelector('#scaleModeSelect');
    const sourceScaleSel = document.querySelector('#scale');
    Object.keys(SCALE_FORMULAS).forEach(m => {
      const o = document.createElement('option');
      o.value = m;
      const fromWheel = sourceScaleSel
        ? [...sourceScaleSel.options].find(opt => opt.value === m)?.textContent
        : '';
      o.textContent = fromWheel || MODE_LABELS_PT[m] || m;
      scaleModeSel.append(o);
    });

    row.prepend(modeField);
    row.prepend(keyField);
  }

  // Atalho do Dicionário Unificado (EX-08) + Navegação contextual (EX-10)
  let toChordsBtn = container.querySelector('#scaleToChordsBtn');
  let toBassBtn = container.querySelector('#scaleToBassBtn');
  if (!toChordsBtn && formulaEl?.parentElement) {
    const bar = document.createElement('div');
    bar.id = 'scaleDictBar';
    bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0;';

    toChordsBtn = document.createElement('button');
    toChordsBtn.id = 'scaleToChordsBtn';
    toChordsBtn.type = 'button';
    toChordsBtn.textContent = '↗ Ver acordes desta tônica';
    toChordsBtn.title = 'Abrir a aba Acordes mantendo a tônica selecionada';

    toBassBtn = document.createElement('button');
    toBassBtn.id = 'scaleToBassBtn';
    toBassBtn.type = 'button';
    toBassBtn.textContent = '↗ Praticar no Baixo';
    toBassBtn.title = 'Abrir o laboratório de Baixo com o tom e modo atuais';

    bar.append(toChordsBtn, toBassBtn);
    formulaEl.insertAdjacentElement('afterend', bar);
  }

  let playbackTimer = null;
  let playbackToken = 0;
  let isPlaying = false;

  function syncPlaybackButtons() {
    const hasPlayableNotes = Boolean(diagramEl.querySelector('[data-path-order]'));
    if (playButton) playButton.disabled = isPlaying || !onPlayScaleNote || !hasPlayableNotes;
    if (stopButton) stopButton.disabled = !isPlaying;
  }

  function stopPlayback() {
    playbackToken++;
    if (playbackTimer !== null) clearTimeout(playbackTimer);
    playbackTimer = null;

    const wasPlaying = isPlaying;
    isPlaying = false;
    diagramEl.querySelectorAll('.playing').forEach(el => el.classList.remove('playing'));
    if (wasPlaying) {
      onStopScalePlayback?.();
      if (playbackStatus) playbackStatus.textContent = 'Reprodução da escala parada.';
    }
    syncPlaybackButtons();
  }

  function startPlayback() {
    const ascending = [...diagramEl.querySelectorAll('[data-midi][data-note-id][data-path-order]')]
      .map(el => ({
        midi: Number(el.dataset.midi),
        noteId: el.dataset.noteId,
        order: Number(el.dataset.pathOrder)
      }))
      .sort((a, b) => a.order - b.order);
    if (!ascending.length || !onPlayScaleNote) return;

    stopPlayback();
    const token = playbackToken;
    const sequence = [...ascending, ...ascending.slice(0, -1).reverse()];
    const bpm = Math.max(40, Math.min(240, Number(bpmInput?.value) || 100));
    const intervalMs = 60000 / bpm;
    const noteDuration = Math.max(0.12, (intervalMs * 0.75) / 1000);
    if (bpmInput) bpmInput.value = String(bpm);
    setHarmonyContext(store, { bpm });

    isPlaying = true;
    syncPlaybackButtons();
    if (playbackStatus) playbackStatus.textContent = `Reproduzindo a escala a ${bpm} BPM.`;

    const playNext = async index => {
      if (token !== playbackToken) return;
      if (index >= sequence.length) {
        isPlaying = false;
        playbackTimer = null;
        syncPlaybackButtons();
        if (playbackStatus) playbackStatus.textContent = 'Reprodução da escala concluída.';
        return;
      }

      const note = sequence[index];
      try {
        await onPlayScaleNote(note.midi, note.noteId, noteDuration);
      } catch (error) {
        if (token === playbackToken) {
          stopPlayback();
          if (playbackStatus) playbackStatus.textContent = 'Não foi possível reproduzir a escala. Verifique a saída de áudio.';
          console.error('Falha ao reproduzir escala:', error);
        }
        return;
      }

      if (token === playbackToken) {
        playbackTimer = setTimeout(() => {
          void playNext(index + 1);
        }, intervalMs);
      }
    };

    void playNext(0);
  }

  function syncAnchorOptions() {
    const scaleCfg = selectScaleConfig(store);
    const spec = getInstrumentSpec(scaleCfg.instrument, 'bass5');
    const isKeyboard = spec.kind === 'keyboard';

    if (strategySel) strategySel.disabled = isKeyboard;
    if (shapeSel) shapeSel.disabled = isKeyboard;
    if (posSel) posSel.disabled = isKeyboard;
    if (fingersChk) fingersChk.disabled = isKeyboard;

    if (isKeyboard) {
      shapeSel.innerHTML = '<option value="0">Teclado (C3–C5)</option>';
      return;
    }

    const prev = scaleCfg.anchorString;
    shapeSel.innerHTML = spec.labels
      .map((label, i) => `<option value="${i}">Corda âncora ${i + 1} · ${label}</option>`)
      .join('');
    const safe = Math.min(prev, spec.tuning.length - 1);
    shapeSel.value = String(safe);
    if (safe !== prev) store.set({ scaleAnchorString: safe });
  }

  function render() {
    if (isPlaying) stopPlayback();
    const harmony = selectHarmonyContext(store);
    const scaleCfg = selectScaleConfig(store);
    const spec = getInstrumentSpec(scaleCfg.instrument, 'bass5');

    if (scaleKeySel) {
      [...scaleKeySel.options].forEach((o, i) => {
        o.textContent = noteName(i, harmony.accidental);
      });
      scaleKeySel.value = String(harmony.key);
    }
    if (scaleModeSel && scaleModeSel.value !== harmony.mode) {
      scaleModeSel.value = harmony.mode;
    }

    instSel.value = scaleCfg.instrument;
    strategySel.value = scaleCfg.strategy;
    shapeSel.value = String(scaleCfg.anchorString);
    posSel.value = scaleCfg.position;
    labelModeSel.value = scaleCfg.labelMode;
    fingersChk.checked = scaleCfg.showFingers;

    formulaTitleEl.textContent = `Fórmula · ${noteName(harmony.key, harmony.accidental)} (${harmony.mode})`;
    formulaEl.innerHTML = (SCALE_FORMULAS[harmony.mode] || [])
      .map(deg => `<span>${deg}</span>`)
      .join('');

    if (spec.kind === 'keyboard') {
      const scaleDegrees = SCALE_FORMULAS[harmony.mode] || [];
      const whitePC = [0, 2, 4, 5, 7, 9, 11];
      const blackAfter = new Set([0, 2, 5, 7, 9]);
      const startOct = 3; // C3 = 48
      const endOct = 4;   // B4 = 71 (2 oitavas)

      const degToSemi = {
        '1': 0, 'b2': 1, '#1': 1, '2': 2, 'b3': 3, '#2': 3,
        '3': 4, '4': 5, '#4': 6, 'b5': 6, '5': 7, '#5': 8,
        'b6': 8, '6': 9, 'b7': 10, '7': 11
      };
      const scaleMap = new Map();
      scaleDegrees.forEach(deg => {
        const semi = degToSemi[deg];
        if (semi !== undefined) scaleMap.set((harmony.key + semi) % 12, deg);
      });

      const whites = [];
      for (let o = startOct; o <= endOct; o++) {
        for (const p of whitePC) whites.push({ pc: p, midi: (o + 1) * 12 + p });
      }
      whites.push({ pc: 0, midi: (endOct + 2) * 12 });

      const w = 620, wh = 150, top = 28;
      const keyW = (w - 24) / whites.length;
      const startX = 12;

      let order = 0;
      const orderByMidi = new Map();
      const firstRoot = whites.find(n => n.pc === harmony.key)?.midi ?? (startOct + 1) * 12 + harmony.key;
      for (let m = firstRoot; m <= firstRoot + 12; m++) {
        if (scaleMap.has(m % 12)) orderByMidi.set(m, order++);
      }

      let svg = `<svg style="width:100%;max-width:${w}px" viewBox="0 0 ${w} 195" role="img" aria-label="Diagrama de escala no Teclado">`;

      whites.forEach((n, i) => {
        const x = startX + i * keyW;
        const deg = scaleMap.get(n.pc);
        const on = Boolean(deg);
        const rt = n.pc === harmony.key;
        const pathOrder = orderByMidi.get(n.midi);
        const label = scaleCfg.labelMode === 'notes'
          ? noteName(n.pc, harmony.accidental)
          : scaleCfg.labelMode === 'degrees'
            ? deg
            : '';

        svg += `<rect data-note-id="k-${n.midi}" data-midi="${n.midi}" data-pc="${n.pc}"${pathOrder !== undefined ? ` data-path-order="${pathOrder}"` : ''} x="${x}" y="${top}" width="${keyW}" height="${wh}" rx="3" class="${on ? (rt ? 'piano-root' : 'piano-active') : 'piano-white'}" style="${on ? 'cursor:pointer' : ''}"/>`;
        if (on && label) {
          svg += `<text x="${x + keyW / 2}" y="${top + wh - 12}" fill="${rt ? 'var(--hl-root-ink)' : 'var(--hl-scale-ink)'}" font-size="11" font-weight="800" text-anchor="middle" style="pointer-events:none">${label}</text>`;
        }
      });

      whites.forEach((n, i) => {
        if (i === whites.length - 1 || !blackAfter.has(n.pc)) return;
        const bw = keyW * 0.62;
        const x = startX + (i + 1) * keyW - bw / 2;
        const m = n.midi + 1;
        const pcM = m % 12;
        const deg = scaleMap.get(pcM);
        const on = Boolean(deg);
        const rt = pcM === harmony.key;
        const pathOrder = orderByMidi.get(m);
        const label = scaleCfg.labelMode === 'notes'
          ? noteName(pcM, harmony.accidental)
          : scaleCfg.labelMode === 'degrees'
            ? deg
            : '';

        svg += `<rect data-note-id="k-${m}" data-midi="${m}" data-pc="${pcM}"${pathOrder !== undefined ? ` data-path-order="${pathOrder}"` : ''} x="${x}" y="${top}" width="${bw}" height="92" rx="3" class="${on ? (rt ? 'piano-root' : 'piano-black-active') : 'piano-black'}" style="${on ? 'cursor:pointer' : ''}"/>`;
        if (on && label) {
          svg += `<text x="${x + bw / 2}" y="${top + 78}" fill="${rt ? 'var(--hl-root-ink)' : 'var(--hl-scale-ink)'}" font-size="9" font-weight="800" text-anchor="middle" style="pointer-events:none">${label}</text>`;
        }
      });

      svg += '</svg>';

      diagramEl.innerHTML = `
        <div class="diagram-title">
          <strong>${spec.name} · ${noteName(harmony.key, harmony.accidental)} (${harmony.mode})</strong>
          <span>2 oitavas (C3–C5) · clique nas notas para ouvir</span>
        </div>
        ${svg}`;

      if (onPlayScaleNote) {
        diagramEl.querySelectorAll('[data-note-id]').forEach(el => {
          el.addEventListener('click', () => {
            stopPlayback();
            onPlayScaleNote(Number(el.dataset.midi), el.dataset.noteId);
          });
        });
      }
      syncPlaybackButtons();
      return;
    }

    const shape = buildScaleShape({
      instrument: scaleCfg.instrument,
      root: harmony.key,
      mode: harmony.mode,
      anchorString: scaleCfg.anchorString,
      position: scaleCfg.position,
      strategy: scaleCfg.strategy
    });

    if (!shape.locations.length) {
      diagramEl.innerHTML = `
        <div class="diagram-title">
          <strong>Shape indisponível nesta região</strong>
          <span>Graus ausentes: ${shape.missingDegrees.join(', ') || '—'}</span>
        </div>
        <p class="hint">Tente outra corda âncora, posição ou estratégia (Box / 3NPS / 2 Oitavas).</p>`;
      syncPlaybackButtons();
      return;
    }

    const w = 620;
    const h = spec.tuning.length === 6 ? 290 : 255;
    const left = 58, right = 22, top = 42, bottom = 30;
    const bw = w - left - right;
    const bh = h - top - bottom;
    const rg = bh / (spec.tuning.length - 1);

    const viewStart = Math.max(0, shape.start);
    const viewEnd = Math.max(viewStart + 3, shape.end);
    const span = viewEnd - viewStart + 1;

    const fx = f => left + (bw * (f - viewStart)) / span;
    const fc = f => (fx(f) + fx(f + 1)) / 2;

    let svg = `<svg style="width:100%;max-width:${w}px" viewBox="0 0 ${w} ${h}" role="img" aria-label="Diagrama de escala no ${spec.name}">`;

    for (let f = viewStart; f <= viewEnd + 1; f++) {
      const isNut = f === 0;
      svg += `<line class="board-line" x1="${fx(f)}" y1="${top - 8}" x2="${fx(f)}" y2="${h - bottom}" stroke-width="${isNut ? 4 : 1.4}" />`;
      if (f <= viewEnd) {
        svg += `<text class="scale-board-label" x="${fc(f)}" y="${top - 18}" text-anchor="middle">${f === 0 ? 'aberta' : f}</text>`;
      }
    }

    for (let d = 0; d < spec.tuning.length; d++) {
      const si = spec.tuning.length - 1 - d;
      const y = top + d * rg;
      svg += `<line class="board-string" x1="${left}" y1="${y}" x2="${w - right}" y2="${y}" />`;
      svg += `<text class="scale-board-label" x="${left - 14}" y="${y + 4}" text-anchor="end">${spec.labels[si]}</text>`;

      shape.locations
        .filter(n => n.stringIndex === si)
        .forEach(n => {
          const x = fc(n.fret);
          const role = n.isRoot ? 'root' : 'scale';
          const label = scaleCfg.labelMode === 'notes'
            ? noteName(n.pc, harmony.accidental)
            : scaleCfg.labelMode === 'degrees'
              ? n.degreeLabel
              : '';

          svg += `
            <circle
              data-note-id="s-${si}-${n.fret}"
              data-midi="${n.midi}"
              data-pc="${n.pc}"
              data-role="${role}"
              data-path-order="${n.pathOrder}"
              class="${n.isRoot ? 'scale-root' : 'scale-dot'}"
              cx="${x}" cy="${y}" r="13"
              style="cursor:pointer"
              tabindex="0"
              aria-label="${noteName(n.pc, harmony.accidental)}, corda ${spec.labels[si]}, casa ${n.fret}, dedo ${n.finger}"
            />`;
          if (label) {
            svg += `<text class="scale-note-label" x="${x}" y="${y + 1}">${label}</text>`;
          }
          if (scaleCfg.showFingers && n.finger > 0) {
            svg += `<text class="scale-finger-label" x="${x}" y="${y + 23}">${n.finger}</text>`;
          }
        });
    }

    svg += '</svg>';

    const strategyLabel = { box: 'Box (1 oitava)', '3nps': '3 Notas por Corda', two_octaves: '2 Oitavas' }[scaleCfg.strategy] || scaleCfg.strategy;
    const actualAnchorString = shape.locations[0]?.stringIndex;
    const anchorNote = Number.isInteger(actualAnchorString) && actualAnchorString !== scaleCfg.anchorString
      ? ` · tônica na corda ${spec.labels[actualAnchorString]}`
      : '';
    diagramEl.innerHTML = `
      <div class="diagram-title">
        <strong>${spec.name} · ${noteName(harmony.key, harmony.accidental)} (${strategyLabel})</strong>
        <span>Casas ${shape.start}–${shape.end} · ${shape.locations.length} posições${anchorNote}</span>
      </div>
      ${svg}`;

    if (onPlayScaleNote) {
      diagramEl.querySelectorAll('[data-note-id]').forEach(el => {
        el.addEventListener('click', () => {
          stopPlayback();
          onPlayScaleNote(Number(el.dataset.midi), el.dataset.noteId);
        });
      });
    }
    syncPlaybackButtons();
  }

  const handleScaleKeyChange = e => setHarmonyContext(store, { key: Number(e.target.value) });
  const handleScaleModeChange = e => setHarmonyContext(store, { mode: e.target.value });
  const handleInstrumentChange = e => {
    store.set({ scaleInstrument: e.target.value });
    syncAnchorOptions();
  };
  const handleStrategyChange = e => store.set({ scaleStrategy: e.target.value });
  const handleShapeChange = e => store.set({ scaleAnchorString: Number(e.target.value) });
  const handlePosChange = e => store.set({ scalePosition: e.target.value });
  const handleLabelModeChange = e => store.set({ scaleLabelMode: e.target.value });
  const handleFingersChange = e => store.set({ showScaleFingers: e.target.checked });
  const handleBpmChange = e => {
    const bpm = Math.max(40, Math.min(240, Number(e.target.value) || 100));
    e.target.value = String(bpm);
    setHarmonyContext(store, { bpm });
  };
  const handleToChords = () => setActiveTab(store, 'acordes');
  const handleToBass = () => setActiveTab(store, 'baixo5');

  scaleKeySel?.addEventListener('change', handleScaleKeyChange);
  scaleModeSel?.addEventListener('change', handleScaleModeChange);
  instSel?.addEventListener('change', handleInstrumentChange);
  strategySel?.addEventListener('change', handleStrategyChange);
  shapeSel?.addEventListener('change', handleShapeChange);
  posSel?.addEventListener('change', handlePosChange);
  labelModeSel?.addEventListener('change', handleLabelModeChange);
  fingersChk?.addEventListener('change', handleFingersChange);
  bpmInput?.addEventListener('change', handleBpmChange);
  playButton?.addEventListener('click', startPlayback);
  stopButton?.addEventListener('click', stopPlayback);
  toChordsBtn?.addEventListener('click', handleToChords);
  toBassBtn?.addEventListener('click', handleToBass);

  const unsubscribe = store.subscribe(
    ['key', 'mode', 'accidental', 'scaleInstrument', 'scaleStrategy', 'scaleAnchorString', 'scalePosition', 'scaleLabelMode', 'showScaleFingers'],
    render
  );
  const unsubscribeBpm = store.subscribe('bpm', state => {
    if (bpmInput) bpmInput.value = String(state.bpm);
  });
  const unsubscribeTab = store.subscribe('activeTab', state => {
    if (state.activeTab !== 'escalas-instrumentos') stopPlayback();
  });

  if (bpmInput) bpmInput.value = String(selectHarmonyContext(store).bpm);
  syncAnchorOptions();
  render();

  return {
    destroy() {
      stopPlayback();
      unsubscribe();
      unsubscribeBpm();
      unsubscribeTab();
      scaleKeySel?.removeEventListener('change', handleScaleKeyChange);
      scaleModeSel?.removeEventListener('change', handleScaleModeChange);
      instSel?.removeEventListener('change', handleInstrumentChange);
      strategySel?.removeEventListener('change', handleStrategyChange);
      shapeSel?.removeEventListener('change', handleShapeChange);
      posSel?.removeEventListener('change', handlePosChange);
      labelModeSel?.removeEventListener('change', handleLabelModeChange);
      fingersChk?.removeEventListener('change', handleFingersChange);
      bpmInput?.removeEventListener('change', handleBpmChange);
      playButton?.removeEventListener('click', startPlayback);
      stopButton?.removeEventListener('click', stopPlayback);
      toChordsBtn?.removeEventListener('click', handleToChords);
      toBassBtn?.removeEventListener('click', handleToBass);
    },
    stopPlayback
  };
}