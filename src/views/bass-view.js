import { store } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playBassTone, playDrum, playClick } from '../core/audio/synths.js';
import { LookaheadScheduler, TICKS_PER_BEAT } from '../core/audio/scheduler.js';
import { BASS_STRINGS, MAX_BASS_FRET, generateBassPattern } from '../generators/bass-gen.js';
import { BassHighwayRenderer } from '../components/bass-highway.js';

const MOD_LABELS = {
  fifths_octaves: 'Quintas e Oitavas',
  triads_arpeggios: 'Tríades e Arpejos',
  chromatic: 'Movimentos Cromáticos',
  fills: 'Viradas Básicas',
  pop_rock_gospel: 'Pop, Rock e Gospel',
  funk_soul_blues: 'Funk, Soul e Blues',
  phrase_endings: 'Finais de Frases',
  custom_progression: 'Personalizado'
};

const SUBSTYLES = {
  pop_rock_gospel: [
    { id: 'pop', label: 'Pop (bumbo + corda B)' },
    { id: 'rock', label: 'Rock (driving colcheias)' },
    { id: 'worship', label: 'Gospel Worship (pedal B)' },
    { id: 'black_gospel', label: 'Black Gospel (blue note + ghost)' }
  ],
  funk_soul_blues: [
    { id: 'funk', label: 'Funk (on the one + slap)' },
    { id: 'soul', label: 'Soul / R&B (slides + espaço)' },
    { id: 'blues', label: 'Blues (shuffle boogie)' }
  ],
  custom_progression: [
    { id: 'default', label: 'Acompanhamento da progressão' }
  ]
};

export function mountBassView(container) {
  const $ = sel => container.querySelector(sel);

  const canvas = $('#bassHighwayCanvas');
  const highway = canvas ? new BassHighwayRenderer(canvas, BASS_STRINGS) : null;
  const scheduler = new LookaheadScheduler({ getContext: () => audioEngine.getContext() });

  let pattern = null;
  let variation = 0;
  let loopsSinceSpeedStep = 0;

  function readControls() {
    const loopEnabled = !!$('#bassLoop')?.checked;
    const toneValue = Number($('#bassTone')?.value);
    const sustainValue = Number($('#bassSustain')?.value);
    return {
      bpm: Math.max(40, Math.min(180, Number($('#bassBpm')?.value) || 90)),
      tone: (Number.isFinite(toneValue) ? toneValue : 45) / 100,
      sustain: Math.max(0.15, (Number.isFinite(sustainValue) ? sustainValue : 550) / 1000),
      loopEnabled,
      countIn: !!$('#bassCountIn')?.checked,
      metronome: !!$('#bassMetronome')?.checked,
      drums: !!$('#bassDrums')?.checked,
      speedTrainer: loopEnabled && !!$('#bassSpeedTrainer')?.checked,
      speedIncrement: Math.max(1, Number($('#bassSpeedIncrement')?.value) || 2),
      speedRepeats: Math.max(1, Math.min(16, Number($('#bassSpeedRepeats')?.value) || 2)),
      lookaheadSec: Math.max(1.5, Number($('#bassHighwayLookahead')?.value) || 3.0),
      tabViewMode: $('#bassTabViewMode')?.value || 'study'
    };
  }

  function syncExerciseControls() {
    const bass = store.get('bass');
    $('#bassKey').value = String(bass.key);
    $('#bassQuality').value = bass.quality;
    $('#bassLevel').value = bass.level;
    $('#bassTimeSignature').value = bass.timeSignature;
    $('#bassNoteDisplay').value = bass.noteDisplayMode || 'notes';

    const progression = $('#bassProgression');
    const hasCustomChords = Array.isArray(bass.customChords) && bass.customChords.length > 0;
    let customOption = progression.querySelector('option[value="custom"]');
    if (hasCustomChords) {
      if (!customOption) {
        customOption = document.createElement('option');
        customOption.value = 'custom';
        customOption.textContent = 'Progressão recebida';
        progression.append(customOption);
      }
      progression.value = 'custom';
      progression.disabled = true;
    } else {
      customOption?.remove();
      progression.value = bass.progressionId;
      progression.disabled = false;
    }

    $('#bassKey').disabled = hasCustomChords;
    $('#bassQuality').disabled = hasCustomChords;
    const transposeButton = $('#bassTranspose');
    if (transposeButton) {
      const transpose = bass.transpose || 0;
      const unit = transpose === 1 ? 'semitom' : 'semitons';
      transposeButton.setAttribute('aria-label', `Transpor o exercício um semitom acima; transposição atual: ${transpose} ${unit}`);
      transposeButton.title = `Transposição atual: ${transpose} ${unit}`;
    }
    syncSpeedTrainerControls();
  }

  function syncSubstyles() {
    const sel = $('#bassSubstyle');
    if (!sel) return;
    const mod = store.get('bass').module;
    const list = SUBSTYLES[mod];
    const previous = sel.value;
    sel.innerHTML = list
      ? list.map(x => `<option value="${x.id}">${x.label}</option>`).join('')
      : '<option value="default">Padrão</option>';
    if (list?.some(item => item.id === previous)) sel.value = previous;
    sel.disabled = !list;
    if (sel.parentElement) sel.parentElement.style.opacity = list ? '1' : '0.5';
  }

  function syncSpeedTrainerControls() {
    const loopEnabled = !!$('#bassLoop')?.checked;
    const speedTrainer = $('#bassSpeedTrainer');
    if (!loopEnabled && speedTrainer) speedTrainer.checked = false;
    if (speedTrainer) speedTrainer.disabled = !loopEnabled;
    $('#bassSpeedIncrement').disabled = !loopEnabled;
    $('#bassSpeedRepeats').disabled = !loopEnabled;
  }

  function syncModuleButtons() {
    const activeModule = store.get('bass').module;
    container.querySelectorAll('#bassModuleBar .bass-mod-btn').forEach(btn => {
      const active = btn.dataset.mod === activeModule;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
      btn.tabIndex = active ? 0 : -1;
    });
  }

  function getLoopRange() {
    const total = Math.max(1, (pattern?.measures || 4) * (pattern?.ticksPerBar || 48));
    const startM = Math.max(1, Math.min(pattern?.measures || 4, parseInt($('#bassLoopStart')?.value, 10) || 1));
    const endM = Math.max(startM, Math.min(pattern?.measures || 4, parseInt($('#bassLoopEnd')?.value, 10) || (pattern?.measures || 4)));
    const tpb = pattern?.ticksPerBar || 48;
    return $('#bassLoop')?.checked
      ? { start: (startM - 1) * tpb, end: endM * tpb - 1, total }
      : { start: 0, end: total - 1, total };
  }

  function rebuildPattern() {
    const b = store.get('bass');
    pattern = generateBassPattern({
      module: b.module,
      key: b.key,
      quality: b.quality,
      progressionId: b.progressionId,
      customChords: b.customChords,
      substyle: $('#bassSubstyle')?.value || 'default',
      level: b.level,
      timeSignature: b.timeSignature,
      transpose: b.transpose,
      variation
    });

    const nameEl = $('#bassExerciseName');
    if (nameEl) nameEl.textContent = MOD_LABELS[b.module] || b.module;

    const statusEl = $('#bassStatus');
    if (statusEl) {
      statusEl.textContent = pattern.validation.valid
        ? `${pattern.notes.length} notas · ${pattern.measures} compassos · OK`
        : `Padrão inválido: ${pattern.validation.errors[0]}`;
    }
    const tabTitle = $('#bassTabTitle');
    if (tabTitle) {
      const pulseCount = pattern.ticksPerBar / pattern.pulseTicks;
      tabTitle.textContent = `Tablatura dinâmica (${b.timeSignature} · ${pattern.ticksPerBar} ticks/compasso · ${pulseCount} pulsos)`;
    }

    const bpmInput = $('#bassBpm');
    if (bpmInput) bpmInput.value = String(Math.max(40, Math.min(180, Number(bpmInput.value) || 90)));

    const startInput = $('#bassLoopStart');
    const endInput = $('#bassLoopEnd');
    if (startInput && endInput) {
      startInput.max = String(pattern.measures);
      endInput.max = String(pattern.measures);
      startInput.value = '1';
      endInput.value = String(pattern.measures);
    }

    renderFretboard();
    drawHighway(0);
  }

  function renderFretboard() {
    const board = $('#bassFretboard');
    if (!board || !pattern) return;
    board.innerHTML = '';
    const maxUsedFret = pattern.notes.reduce((max, note) => Math.max(max, note.fret), 0);
    const visibleFretCount = Math.min(MAX_BASS_FRET, Math.max(5, maxUsedFret));
    board.style.setProperty('--visible-frets', String(visibleFretCount));
    board.style.minWidth = `${58 + 48 + visibleFretCount * 42 + 16}px`;
    board.setAttribute('aria-label', `Braço do baixo: cordas G, D, A, E e B; corda solta e casas 1 a ${visibleFretCount}`);
    const hint = $('#bassFretboardHint');
    if (hint) {
      hint.textContent = `Afinação B0–E1–A1–D2–G2 · corda solta + casas 1 a ${visibleFretCount} · clique em qualquer nota para ouvir.`;
    }

    const head = document.createElement('div');
    head.className = 'fret-head';
    head.textContent = 'CORDA';
    board.append(head);

    const openHead = document.createElement('div');
    openHead.className = 'fret-head open-string-head';
    openHead.textContent = 'SOLTA';
    board.append(openHead);

    const marks = new Set([3, 5, 7, 9, 12, MAX_BASS_FRET]);
    for (let f = 1; f <= visibleFretCount; f++) {
      const h = document.createElement('div');
      h.className = 'fret-head' + (marks.has(f) ? ' marker' : '');
      h.textContent = String(f);
      board.append(h);
    }

    const eventsByPos = new Map();
    pattern.notes.forEach(ev => {
      const k = `${ev.string}:${ev.fret}`;
      if (!eventsByPos.has(k)) eventsByPos.set(k, []);
      eventsByPos.get(k).push(ev);
    });

    BASS_STRINGS.forEach((s, idx) => {
      const sNum = idx + 1;
      const lbl = document.createElement('div');
      lbl.className = 'string-name';
      lbl.textContent = s.name;
      board.append(lbl);

      const renderCell = (f, open = false) => {
        const cell = document.createElement('div');
        cell.className = `bass-cell${open ? ' open' : ''}`;
        cell.style.setProperty('--str-h', `${s.thick}px`);
        cell.dataset.string = String(sNum);
        cell.dataset.fret = String(f);

        const evs = eventsByPos.get(`${sNum}:${f}`) || [];
        if (evs.length) {
          const primary = evs[0];
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `bass-dot ${primary.role} exercise-note${open ? ' open-string-note' : ''}`;
          btn.dataset.role = primary.role;
          const labelMode = $('#bassNoteDisplay')?.value || 'notes';
          btn.textContent = primary.technique === 'ghost'
            ? 'x'
            : labelMode === 'degrees'
              ? primary.interval
              : labelMode === 'none'
                ? ''
                : primary.noteName;
          btn.setAttribute('aria-label', `${primary.noteName}, corda ${s.name}, casa ${f}`);
          btn.addEventListener('click', async () => {
            await audioEngine.ensure();
            const c = readControls();
            playBassTone(s.midi + f, { duration: 0.5, tone: c.tone, sustain: c.sustain });
            highlightFret([{ string: sNum, fret: f }]);
          });
          cell.append(btn);
        }
        board.append(cell);
      };

      renderCell(0, true);
      for (let f = 1; f <= visibleFretCount; f++) renderCell(f);
    });
  }

  function highlightFret(events = []) {
    container.querySelectorAll('#bassFretboard .bass-dot.active').forEach(el => el.classList.remove('active'));
    const seen = new Set();
    events.forEach(ev => {
      const k = `${ev.string}:${ev.fret}`;
      if (seen.has(k)) return;
      seen.add(k);
      const dot = $(`#bassFretboard .bass-cell[data-string="${ev.string}"][data-fret="${ev.fret}"] .bass-dot`);
      if (dot) dot.classList.add('active');
    });
  }

  function drawHighway(curTick = 0) {
    if (!highway || !pattern) return;
    const c = readControls();
    const range = getLoopRange();
    highway.draw({
      curTick,
      pattern,
      mode: c.tabViewMode,
      bpm: c.bpm,
      aheadSec: c.lookaheadSec,
      ticksPerBar: pattern.ticksPerBar,
      pulseTicks: pattern.pulseTicks,
      loopEnabled: c.loopEnabled,
      loopStart: range.start,
      loopEnd: range.end,
      isPlaying: scheduler.playing
    });
  }

  // Callbacks do LookaheadScheduler
  scheduler.onScheduleTick = ({ tick, when, countIn, countTick }) => {
    const c = readControls();
    const tpb = pattern.ticksPerBar;
    const pulse = pattern.pulseTicks;

    if (countIn) {
      const elapsed = tpb - countTick;
      if (elapsed % pulse === 0) playClick(elapsed === 0, when);
      return {};
    }

    const pos = tick % tpb;
    const isPulseStart = pos % pulse === 0;
    if (c.metronome && (store.get('bass').timeSignature !== '4/4' ? isPulseStart : pos % TICKS_PER_BEAT === 0)) {
      playClick(pos === 0, when);
    }

    if (c.drums) {
      if (pos === 0 || pos === Math.round(tpb / 2)) playDrum('kick', when);
      if (pos === Math.round(tpb * 0.25) || pos === Math.round(tpb * 0.75)) playDrum('snare', when);
      if (pos % (TICKS_PER_BEAT / 2) === 0) playDrum('hat', when);
    }

    const evs = pattern.notes.filter(ev => (ev.measure - 1) * tpb + ev.tick === tick);
    const range = getLoopRange();
    if (c.speedTrainer && tick === range.end) {
      loopsSinceSpeedStep++;
      if (loopsSinceSpeedStep >= c.speedRepeats) {
        loopsSinceSpeedStep = 0;
        const nextBpm = Math.min(180, scheduler.bpm + c.speedIncrement);
        scheduler.bpm = nextBpm;
        $('#bassBpm').value = String(nextBpm);
        const statusEl = $('#bassStatus');
        if (statusEl) statusEl.textContent = `Speed Trainer · ${nextBpm} BPM`;
      }
    }

    evs.forEach(ev => {
      playBassTone(ev.pitchMidi, {
        duration: Math.max(0.08, ev.duration * (60 / c.bpm) * 0.92),
        when,
        technique: ev.technique,
        tone: c.tone,
        sustain: c.sustain
      });
    });

    return { evs };
  };

  scheduler.onVisualTick = ({ countIn, payload }) => {
    if (countIn) {
      highlightFret([]);
      return;
    }
    const evs = payload?.evs || [];
    if (evs.length) highlightFret(evs);
  };

  scheduler.onVisualFrame = ({ tick, progress }) => {
    drawHighway(tick + progress);
  };

  scheduler.onComplete = () => {
    highlightFret([]);
    const statusEl = $('#bassStatus');
    if (statusEl) statusEl.textContent = 'Concluído';
  };

  // Bindings de controles
  $('#bassPlay')?.addEventListener('click', async () => {
    await audioEngine.ensure();
    if (!pattern || !pattern.validation.valid) return;
    syncMix();
    if (!scheduler.paused) loopsSinceSpeedStep = 0;
    const c = readControls();
    const range = getLoopRange();
    scheduler.start({
      bpm: c.bpm,
      loopStart: range.start,
      loopEnd: range.end,
      loopEnabled: c.loopEnabled,
      countInTicks: !scheduler.paused && c.countIn ? pattern.ticksPerBar : 0
    });
    const statusEl = $('#bassStatus');
    if (statusEl) statusEl.textContent = 'Reproduzindo';
  });

  $('#bassPause')?.addEventListener('click', async () => {
    scheduler.pause();
    await audioEngine.suspend();
    const statusEl = $('#bassStatus');
    if (statusEl) statusEl.textContent = 'Pausado';
  });

  $('#bassStop')?.addEventListener('click', () => {
    scheduler.stop();
    audioEngine.stopAllSources();
    loopsSinceSpeedStep = 0;
    highlightFret([]);
    drawHighway(0);
    const statusEl = $('#bassStatus');
    if (statusEl) statusEl.textContent = 'Parado';
  });

  $('#bassGenerate')?.addEventListener('click', () => {
    scheduler.stop();
    audioEngine.stopAllSources();
    loopsSinceSpeedStep = 0;
    variation++;
    rebuildPattern();
  });

  function syncMix() {
    audioEngine.setMix({
      bass: (Number($('#bassVolume')?.value) || 0) / 100,
      drums: (Number($('#bassDrumVol')?.value) || 0) / 100,
      click: (Number($('#bassClickVol')?.value) || 0) / 100
    });
  }

  ['bassVolume', 'bassDrumVol', 'bassClickVol'].forEach(id => {
    $(`#${id}`)?.addEventListener('input', syncMix);
  });

  $('#bassTestAudio')?.addEventListener('click', async () => {
    const ctx = await audioEngine.ensure();
    if (!ctx || ctx.state !== 'running') {
      const statusEl = $('#bassStatus');
      if (statusEl) statusEl.textContent = 'Áudio indisponível: verifique as permissões do navegador.';
      return;
    }
    syncMix();
    const c = readControls();
    [...BASS_STRINGS].reverse().forEach((string, index) => {
      playBassTone(string.midi, {
        when: ctx.currentTime + index * 0.24,
        duration: 0.2,
        tone: c.tone,
        sustain: c.sustain
      });
    });
  });

  function updateBassAndRebuild(patch) {
    scheduler.stop();
    audioEngine.stopAllSources();
    loopsSinceSpeedStep = 0;
    store.updateBass(patch);
  }

  const configSelects = {
    bassKey: 'key',
    bassQuality: 'quality',
    bassProgression: 'progressionId',
    bassLevel: 'level',
    bassTimeSignature: 'timeSignature'
  };
  Object.entries(configSelects).forEach(([id, field]) => {
    $(`#${id}`)?.addEventListener('change', event => {
      const value = field === 'key' ? Number(event.currentTarget.value) : event.currentTarget.value;
      updateBassAndRebuild({
        [field]: value,
        ...(field === 'key' ? { transpose: 0 } : {}),
        ...(field === 'progressionId' ? { customChords: null } : {})
      });
    });
  });

  $('#bassBpm')?.addEventListener('change', event => {
    event.currentTarget.value = String(Math.max(40, Math.min(180, Number(event.currentTarget.value) || 90)));
  });

  $('#bassSubstyle')?.addEventListener('change', () => {
    scheduler.stop();
    audioEngine.stopAllSources();
    variation++;
    rebuildPattern();
  });

  $('#bassTranspose')?.addEventListener('click', () => {
    const current = store.get('bass').transpose || 0;
    updateBassAndRebuild({ transpose: (current + 1) % 12 });
  });

  $('#bassLoop')?.addEventListener('change', () => {
    syncSpeedTrainerControls();
    drawHighway(0);
  });
  ['bassLoopStart', 'bassLoopEnd'].forEach(id => {
    $(`#${id}`)?.addEventListener('change', () => drawHighway(0));
  });
  $('#bassSpeedTrainer')?.addEventListener('change', () => {
    loopsSinceSpeedStep = 0;
    syncSpeedTrainerControls();
  });
  $('#bassSpeedIncrement')?.addEventListener('change', () => { loopsSinceSpeedStep = 0; });
  $('#bassSpeedRepeats')?.addEventListener('change', event => {
    event.currentTarget.value = String(Math.max(1, Math.min(16, Number(event.currentTarget.value) || 2)));
    loopsSinceSpeedStep = 0;
  });
  $('#bassNoteDisplay')?.addEventListener('change', event => {
    store.updateBass({ noteDisplayMode: event.currentTarget.value });
  });

  container.querySelectorAll('#bassModuleBar .bass-mod-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      scheduler.stop();
      audioEngine.stopAllSources();
      variation++;
      loopsSinceSpeedStep = 0;
      const currentBass = store.get('bass');
      store.updateBass({
        module: btn.dataset.mod,
        customChords: btn.dataset.mod === 'custom_progression' ? currentBass.customChords : null
      });
    });
  });

  $('#bassTabViewMode')?.addEventListener('change', () => drawHighway(0));
  $('#bassHighwayLookahead')?.addEventListener('change', () => drawHighway(0));

  // Reage quando o usuário envia uma progressão ou troca o tema
  const unsub = store.subscribe(['bass', 'theme'], (_state, key) => {
    if (key === 'theme') {
      highway?.invalidatePalette();
      drawHighway(0);
    } else if (key === 'bass') {
      syncModuleButtons();
      syncExerciseControls();
      syncSubstyles();
      rebuildPattern();
    }
  });

  const unsubTab = store.subscribe('activeTab', state => {
    if (state.activeTab !== 'baixo5') return;
    requestAnimationFrame(() => {
      highway?.resize();
      drawHighway(scheduler.tickIndex);
    });
  });

  syncModuleButtons();
  syncSubstyles();
  syncExerciseControls();
  rebuildPattern();

  return {
    destroy: () => {
      scheduler.stop();
      unsub();
      unsubTab();
    }
  };
}