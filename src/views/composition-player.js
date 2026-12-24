import { store } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import { getChordPcs } from '../core/music-theory.js';
import { applyVoiceLeadingToProgression } from '../domains/composition/voice-leading.js';
import { downloadMidi } from '../domains/export/midi-exporter.js';

const BEATS_PER_BAR = 4;

export function buildCompositionTimeline({
  mode,
  progression,
  melody,
  bpm,
  bars,
  voiceLeading = true
}) {
  const safeBpm = Math.max(40, Math.min(240, Number(bpm) || 100));
  const beatMs = 60_000 / safeBpm;
  const melodyNotes = Array.isArray(melody) ? melody : [];
  const melodyEndBeat = Math.max(
    Math.max(1, Number(bars) || 4) * BEATS_PER_BAR,
    ...melodyNotes.map(note => {
      const bar = Math.max(0, Number(note.bar) || 0);
      const beat = Math.max(0, Number(note.beat) || 0);
      const duration = Math.max(0.125, Number(note.duration) || 0.5);
      return bar * BEATS_PER_BAR + beat + duration;
    })
  );
  const totalBeats = mode === 'harmony'
    ? progression.length * BEATS_PER_BAR
    : melodyEndBeat;
  const events = [];

  if (mode !== 'melody' && progression.length) {
    const barCount = Math.ceil(totalBeats / BEATS_PER_BAR);
    const voicedProgression = voiceLeading
      ? applyVoiceLeadingToProgression(progression, 60)
      : progression.map(chord => ({
          ...chord,
          midis: getChordPcs(chord.root, chord.quality).map(pitch => 60 + pitch)
        }));

    for (let bar = 0; bar < barCount; bar++) {
      const chord = voicedProgression[bar % voicedProgression.length];
      const durationBeats = Math.min(BEATS_PER_BAR, totalBeats - bar * BEATS_PER_BAR);
      events.push({
        atMs: bar * BEATS_PER_BAR * beatMs,
        durationMs: durationBeats * beatMs,
        type: 'harmony',
        index: bar % voicedProgression.length,
        midis: chord.midis
      });
    }
  }

  if (mode !== 'harmony') {
    const groups = new Map();
    melodyNotes.forEach((note, index) => {
      if (note.type === 'rest' || !Number.isFinite(Number(note.pitch))) return;
      const bar = Math.max(0, Number(note.bar) || 0);
      const beat = Math.max(0, Number(note.beat) || 0);
      const startBeat = bar * BEATS_PER_BAR + beat;
      const key = startBeat.toFixed(3);
      if (!groups.has(key)) {
        groups.set(key, { startBeat, durationBeats: 0, midis: [], index });
      }

      const group = groups.get(key);
      group.midis.push(Number(note.pitch));
      group.durationBeats = Math.max(group.durationBeats, Math.max(0.125, Number(note.duration) || 0.5));
    });

    groups.forEach(group => {
      events.push({
        atMs: group.startBeat * beatMs,
        durationMs: group.durationBeats * beatMs,
        type: 'melody',
        index: group.index,
        midis: group.midis
      });
    });
  }

  events.sort((a, b) => a.atMs - b.atMs || (a.type === 'harmony' ? -1 : 1));

  return {
    events,
    durationMs: totalBeats * beatMs,
    bpm: safeBpm
  };
}

export function mountCompositionPlayer(container, { getMelody, onHighlightMelody }) {
  const modeSelect = container.querySelector('#compositionPlaybackMode');
  const playButton = container.querySelector('#playComposition');
  const playLabel = container.querySelector('#compositionPlayLabel');
  const pauseButton = container.querySelector('#pauseComposition');
  const stopButton = container.querySelector('#stopComposition');
  const statusEl = container.querySelector('#compositionPlayerStatus');
  const sequenceEl = document.getElementById('sequence');

  // Botão Exportar .mid inserido junto ao botão Parar (sem precisar alterar o HTML)
  let exportButton = container.querySelector('#exportCompositionMidi');
  if (!exportButton && stopButton?.parentElement) {
    exportButton = document.createElement('button');
    exportButton.id = 'exportCompositionMidi';
    exportButton.type = 'button';
    exportButton.textContent = '⬇ Exportar .mid';
    stopButton.insertAdjacentElement('afterend', exportButton);
  }

  let state = 'stopped';
  let startRequest = 0;
  let mode = 'both';
  let events = [];
  let durationMs = 0;
  let positionMs = 0;
  let startedAt = 0;
  let voice = store.get('globalVoice');
  let timers = [];
  let activeSources = new Set();
  let harmonyHighlightVersion = 0;
  let melodyHighlightVersion = 0;

  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function stopActiveSources() {
    audioEngine.stopSources([...activeSources]);
    activeSources.clear();
  }

  function setHarmonyHighlight(index = null, duration = 0) {
    if (!sequenceEl) return;
    harmonyHighlightVersion++;
    const version = harmonyHighlightVersion;
    sequenceEl.querySelectorAll('.seqitem').forEach((el, i) => {
      el.classList.toggle('playing', index !== null && i === index);
    });
    if (index !== null && duration > 0) {
      timers.push(setTimeout(() => {
        if (version === harmonyHighlightVersion) setHarmonyHighlight(null);
      }, duration));
    }
  }

  function clearHighlights() {
    setHarmonyHighlight(null);
    melodyHighlightVersion++;
    onHighlightMelody?.(null);
  }

  function syncControls() {
    if (playButton) playButton.disabled = state === 'playing' || state === 'starting';
    if (playLabel) playLabel.textContent = state === 'paused' ? 'Continuar' : 'Tocar';
    if (pauseButton) pauseButton.disabled = state !== 'playing';
    if (stopButton) stopButton.disabled = state === 'stopped';
    if (modeSelect) modeSelect.disabled = state !== 'stopped';
  }

  function finishPlayback() {
    clearTimers();
    state = 'stopped';
    positionMs = 0;
    clearHighlights();
    if (statusEl) statusEl.textContent = 'Reprodução concluída.';
    syncControls();
  }

  function playEvent(event, remainingMs) {
    event.midis.forEach(midi => {
      const sources = playKeyboardNote(midi, {
        duration: Math.max(0.075, remainingMs / 1000),
        voice
      });
      sources?.forEach(source => activeSources.add(source));
    });

    if (event.type === 'harmony') {
      setHarmonyHighlight(event.index, remainingMs);
    } else {
      melodyHighlightVersion++;
      const version = melodyHighlightVersion;
      onHighlightMelody?.(event.index);
      timers.push(setTimeout(() => {
        if (version === melodyHighlightVersion) onHighlightMelody?.(null);
      }, remainingMs));
    }
  }

  function scheduleFrom(offsetMs) {
    startedAt = performance.now();
    events.forEach(event => {
      const eventEnd = event.atMs + event.durationMs;
      if (eventEnd <= offsetMs) return;

      const eventStart = Math.max(event.atMs, offsetMs);
      timers.push(setTimeout(() => {
        if (state !== 'playing') return;
        const elapsed = offsetMs + performance.now() - startedAt;
        const remainingMs = eventEnd - elapsed;
        if (remainingMs > 0) playEvent(event, remainingMs);
      }, Math.max(0, eventStart - offsetMs)));
    });

    timers.push(setTimeout(finishPlayback, Math.max(0, durationMs - offsetMs)));
  }

  async function startPlayback() {
    if (state === 'playing' || state === 'starting') return;

    const isResuming = state === 'paused';
    const request = ++startRequest;
    state = 'starting';
    if (statusEl) statusEl.textContent = 'Preparando áudio…';
    syncControls();

    let timeoutId;
    const context = await Promise.race([
      audioEngine.ensure(),
      new Promise(resolve => {
        timeoutId = setTimeout(() => resolve(null), 2000);
      })
    ]).finally(() => clearTimeout(timeoutId));

    if (request !== startRequest || state !== 'starting') return;

    if (!context || context.state !== 'running') {
      if (statusEl) statusEl.textContent = 'Áudio indisponível. Verifique a saída de áudio do navegador.';
      state = isResuming ? 'paused' : 'stopped';
      syncControls();
      return;
    }

    if (isResuming) {
      state = 'playing';
      voice = store.get('globalVoice');
      scheduleFrom(positionMs);
      if (statusEl) statusEl.textContent = 'Reprodução retomada.';
      syncControls();
      return;
    }

    mode = modeSelect?.value || 'both';
    const progression = store.get('progression');
    if (mode !== 'melody' && !progression.length) {
      if (statusEl) statusEl.textContent = 'Adicione acordes na etapa Harmonia antes de reproduzir.';
      state = 'stopped';
      syncControls();
      return;
    }

    const timeline = buildCompositionTimeline({
      mode,
      progression,
      melody: getMelody(),
      bpm: store.get('bpm'),
      bars: container.querySelector('#bars')?.value
    });
    if (!timeline.events.length || timeline.durationMs <= 0) {
      if (statusEl) statusEl.textContent = 'Crie uma melodia antes de reproduzir.';
      state = 'stopped';
      syncControls();
      return;
    }

    clearTimers();
    stopActiveSources();
    clearHighlights();
    events = timeline.events;
    durationMs = timeline.durationMs;
    positionMs = 0;
    voice = store.get('globalVoice');
    state = 'playing';
    scheduleFrom(0);
    if (statusEl) {
      const label = { harmony: 'a harmonia', melody: 'a melodia', both: 'harmonia e melodia' }[mode];
      statusEl.textContent = `Reproduzindo ${label} a ${timeline.bpm} BPM.`;
    }
    syncControls();
  }

  function pausePlayback() {
    if (state !== 'playing') return;
    positionMs = Math.min(durationMs, positionMs + performance.now() - startedAt);
    clearTimers();
    stopActiveSources();
    clearHighlights();
    state = 'paused';
    if (statusEl) statusEl.textContent = 'Reprodução pausada.';
    syncControls();
  }

  function stopPlayback() {
    const wasActive = state !== 'stopped';
    startRequest++;
    clearTimers();
    stopActiveSources();
    audioEngine.stopAllSources();
    clearHighlights();
    state = 'stopped';
    positionMs = 0;
    durationMs = 0;
    events = [];
    if (wasActive && statusEl) statusEl.textContent = 'Reprodução parada.';
    syncControls();
  }

  function handleExportMidi() {
    const selectedMode = modeSelect?.value || 'both';
    const progression = selectedMode === 'melody' ? [] : store.get('progression');
    const melody = selectedMode === 'harmony' ? [] : (getMelody() || []);

    if (!progression.length && !melody.length) {
      if (statusEl) statusEl.textContent = 'Adicione acordes ou notas antes de exportar.';
      return;
    }

    downloadMidi({
      progression,
      melody,
      bpm: store.get('bpm'),
      voiceLeading: true
    }, 'harmonia-lab-composicao.mid');

    if (statusEl) statusEl.textContent = 'Arquivo MIDI exportado.';
  }

  playButton?.addEventListener('click', startPlayback);
  pauseButton?.addEventListener('click', pausePlayback);
  stopButton?.addEventListener('click', stopPlayback);
  exportButton?.addEventListener('click', handleExportMidi);

  const unregisterStop = audioEngine.registerStopHandler(() => {
    if (state !== 'stopped') stopPlayback();
  });

  const unsubscribe = store.subscribe(['key', 'mode', 'progression', 'bpm', 'globalVoice'], () => {
    if (state !== 'stopped') stopPlayback();
  });
  syncControls();

  return {
    stopPlayback,
    destroy: () => {
      stopPlayback();
      unregisterStop();
      unsubscribe();
      playButton?.removeEventListener('click', startPlayback);
      pauseButton?.removeEventListener('click', pausePlayback);
      stopButton?.removeEventListener('click', stopPlayback);
      exportButton?.removeEventListener('click', handleExportMidi);
    }
  };
}