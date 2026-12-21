import { store } from '../core/store.js';
import { noteName, SCALE_FORMULAS } from '../core/music-theory.js';
import { INSTRUMENT_SPECS, buildScaleShape } from '../core/fretboard-engine.js';

export function mountScalesView(container, { onPlayScaleNote, onStopScalePlayback }) {
  const diagramEl = container.querySelector('#scaleInstrumentDiagram');
  const formulaEl = container.querySelector('#scaleFormula');
  const formulaTitleEl = container.querySelector('#scaleFormulaTitle');
  const instSel = container.querySelector('#scaleInstrument');
  const strategySel = container.querySelector('#scaleStrategy');
  const shapeSel = container.querySelector('#scaleShape');
  const posSel = container.querySelector('#scalePosition');
  const labelModeSel = container.querySelector('#scaleLabelMode');
  const fingersChk = container.querySelector('#showScaleFingers');
  const bpmInput = container.querySelector('#scaleLabBpm');
  const playButton = container.querySelector('#playInstrumentScale');
  const stopButton = container.querySelector('#stopInstrumentScale');
  const playbackStatus = container.querySelector('#scalePlaybackStatus');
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
    store.set({ bpm });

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
    const spec = INSTRUMENT_SPECS[store.get('scaleInstrument')] || INSTRUMENT_SPECS.bass5;
    const prev = store.get('scaleAnchorString');
    shapeSel.innerHTML = spec.labels
      .map((label, i) => `<option value="${i}">Corda âncora ${i + 1} · ${label}</option>`)
      .join('');
    const safe = Math.min(prev, spec.tuning.length - 1);
    shapeSel.value = String(safe);
    if (safe !== prev) store.set({ scaleAnchorString: safe });
  }

  function render() {
    if (isPlaying) stopPlayback();
    const s = store.getAll();
    const spec = INSTRUMENT_SPECS[s.scaleInstrument] || INSTRUMENT_SPECS.bass5;
    instSel.value = s.scaleInstrument;
    strategySel.value = s.scaleStrategy;
    shapeSel.value = String(s.scaleAnchorString);
    posSel.value = s.scalePosition;
    labelModeSel.value = s.scaleLabelMode;
    fingersChk.checked = s.showScaleFingers;

    formulaTitleEl.textContent = `Fórmula · ${noteName(s.key, s.accidental)} (${s.mode})`;
    formulaEl.innerHTML = (SCALE_FORMULAS[s.mode] || [])
      .map(deg => `<span>${deg}</span>`)
      .join('');

    const shape = buildScaleShape({
      instrument: s.scaleInstrument,
      root: s.key,
      mode: s.mode,
      anchorString: s.scaleAnchorString,
      position: s.scalePosition,
      strategy: s.scaleStrategy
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

    // Trastes
    for (let f = viewStart; f <= viewEnd + 1; f++) {
      const isNut = f === 0;
      svg += `<line class="board-line" x1="${fx(f)}" y1="${top - 8}" x2="${fx(f)}" y2="${h - bottom}" stroke-width="${isNut ? 4 : 1.4}" />`;
      if (f <= viewEnd) {
        svg += `<text class="scale-board-label" x="${fc(f)}" y="${top - 18}" text-anchor="middle">${f === 0 ? 'aberta' : f}</text>`;
      }
    }

    // Cordas (aguda no topo, grave embaixo)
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
          const label = s.scaleLabelMode === 'notes'
            ? noteName(n.pc, s.accidental)
            : s.scaleLabelMode === 'degrees'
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
              aria-label="${noteName(n.pc, s.accidental)}, corda ${spec.labels[si]}, casa ${n.fret}, dedo ${n.finger}"
            />`;
          if (label) {
            svg += `<text class="scale-note-label" x="${x}" y="${y + 1}">${label}</text>`;
          }
          if (s.showScaleFingers && n.finger > 0) {
            svg += `<text class="scale-finger-label" x="${x}" y="${y + 23}">${n.finger}</text>`;
          }
        });
    }

    svg += '</svg>';

    const strategyLabel = { box: 'Box (1 oitava)', '3nps': '3 Notas por Corda', two_octaves: '2 Oitavas' }[s.scaleStrategy] || s.scaleStrategy;
    const actualAnchorString = shape.locations[0]?.stringIndex;
    const anchorNote = Number.isInteger(actualAnchorString) && actualAnchorString !== s.scaleAnchorString
      ? ` · tônica na corda ${spec.labels[actualAnchorString]}`
      : '';
    diagramEl.innerHTML = `
      <div class="diagram-title">
        <strong>${spec.name} · ${noteName(s.key, s.accidental)} (${strategyLabel})</strong>
        <span>Casas ${shape.start}–${shape.end} · ${shape.locations.length} posições${anchorNote}</span>
      </div>
      ${svg}`;

    // Clique / toque em qualquer nota do shape para ouvir imediatamente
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

  // Bindings de UI → Store
  instSel?.addEventListener('change', e => {
    store.set({ scaleInstrument: e.target.value });
    syncAnchorOptions();
  });
  strategySel?.addEventListener('change', e => store.set({ scaleStrategy: e.target.value }));
  shapeSel?.addEventListener('change', e => store.set({ scaleAnchorString: Number(e.target.value) }));
  posSel?.addEventListener('change', e => store.set({ scalePosition: e.target.value }));
  labelModeSel?.addEventListener('change', e => store.set({ scaleLabelMode: e.target.value }));
  fingersChk?.addEventListener('change', e => store.set({ showScaleFingers: e.target.checked }));
  bpmInput?.addEventListener('change', e => {
    const bpm = Math.max(40, Math.min(240, Number(e.target.value) || 100));
    e.target.value = String(bpm);
    store.set({ bpm });
  });
  playButton?.addEventListener('click', startPlayback);
  stopButton?.addEventListener('click', stopPlayback);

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

  if (bpmInput) bpmInput.value = String(store.get('bpm'));
  syncAnchorOptions();
  render();

  return {
    destroy() {
      stopPlayback();
      unsubscribe();
      unsubscribeBpm();
      unsubscribeTab();
    },
    stopPlayback
  };
}