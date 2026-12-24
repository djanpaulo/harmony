import { audioEngine } from '../../core/audio/engine.js';
import { playBassTone, playDrum, playClick } from '../../core/audio/synths.js';
import { LookaheadScheduler, TICKS_PER_BEAT } from '../../core/audio/scheduler.js';
import { BASS_STRINGS } from '../../generators/bass-gen.js';
import { clampBpm, computeLoopRange } from '../../domains/bass/bass-exercise.js';

export function createBassPlaybackControls(container, {
  getPattern,
  getTimeSignature,
  onHighlightFret,
  onDrawHighway,
  onStatus
}) {
  const $ = sel => container.querySelector(sel);
  const scheduler = new LookaheadScheduler({ getContext: () => audioEngine.getContext() });

  let loopsSinceSpeedStep = 0;

  function readControls() {
    const loopEnabled = !!$('#bassLoop')?.checked;
    const toneValue = Number($('#bassTone')?.value);
    const sustainValue = Number($('#bassSustain')?.value);
    return {
      bpm: clampBpm($('#bassBpm')?.value, 90),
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

  function getLoopRange() {
    const pattern = getPattern();
    return computeLoopRange({
      pattern,
      loopEnabled: !!$('#bassLoop')?.checked,
      startMeasure: $('#bassLoopStart')?.value,
      endMeasure: $('#bassLoopEnd')?.value
    });
  }

  function syncSpeedTrainerControls() {
    const loopEnabled = !!$('#bassLoop')?.checked;
    const speedTrainer = $('#bassSpeedTrainer');
    if (!loopEnabled && speedTrainer) speedTrainer.checked = false;
    if (speedTrainer) speedTrainer.disabled = !loopEnabled;
    const inc = $('#bassSpeedIncrement');
    const rep = $('#bassSpeedRepeats');
    if (inc) inc.disabled = !loopEnabled;
    if (rep) rep.disabled = !loopEnabled;
  }

  function syncMix() {
    audioEngine.setMix({
      bass: (Number($('#bassVolume')?.value) || 0) / 100,
      drums: (Number($('#bassDrumVol')?.value) || 0) / 100,
      click: (Number($('#bassClickVol')?.value) || 0) / 100
    });
  }

  function resetLoops() {
    loopsSinceSpeedStep = 0;
  }

  function stop({ redraw = true } = {}) {
    scheduler.stop();
    audioEngine.stopAllSources();
    loopsSinceSpeedStep = 0;
    onHighlightFret?.([]);
    if (redraw) onDrawHighway?.(0);
  }

  async function playPreviewNote(midi) {
    await audioEngine.ensure();
    const c = readControls();
    playBassTone(midi, { duration: 0.5, tone: c.tone, sustain: c.sustain });
  }

  scheduler.onScheduleTick = ({ tick, when, countIn, countTick }) => {
    const pattern = getPattern();
    if (!pattern) return {};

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
    const ts = getTimeSignature?.() || '4/4';
    if (c.metronome && (ts !== '4/4' ? isPulseStart : pos % TICKS_PER_BEAT === 0)) {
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
        const bpmEl = $('#bassBpm');
        if (bpmEl) bpmEl.value = String(nextBpm);
        onStatus?.(`Speed Trainer · ${nextBpm} BPM`);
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
      onHighlightFret?.([]);
      return;
    }
    const evs = payload?.evs || [];
    if (evs.length) onHighlightFret?.(evs);
  };

  scheduler.onVisualFrame = ({ tick, progress }) => {
    onDrawHighway?.(tick + progress);
  };

  scheduler.onComplete = () => {
    onHighlightFret?.([]);
    onStatus?.('Concluído');
  };

  // Bindings de transporte e áudio
  $('#bassPlay')?.addEventListener('click', async () => {
    await audioEngine.ensure();
    const pattern = getPattern();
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
    onStatus?.('Reproduzindo');
  });

  $('#bassPause')?.addEventListener('click', async () => {
    scheduler.pause();
    await audioEngine.suspend();
    onStatus?.('Pausado');
  });

  $('#bassStop')?.addEventListener('click', () => {
    stop({ redraw: true });
    onStatus?.('Parado');
  });

  ['bassVolume', 'bassDrumVol', 'bassClickVol'].forEach(id => {
    $(`#${id}`)?.addEventListener('input', syncMix);
  });

  $('#bassTestAudio')?.addEventListener('click', async () => {
    const ctx = await audioEngine.ensure();
    if (!ctx || ctx.state !== 'running') {
      onStatus?.('Áudio indisponível: verifique as permissões do navegador.');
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

  $('#bassBpm')?.addEventListener('change', event => {
    event.currentTarget.value = String(clampBpm(event.currentTarget.value, 90));
  });

  $('#bassLoop')?.addEventListener('change', () => {
    syncSpeedTrainerControls();
    onDrawHighway?.(0);
  });

  ['bassLoopStart', 'bassLoopEnd'].forEach(id => {
    $(`#${id}`)?.addEventListener('change', () => onDrawHighway?.(0));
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

  $('#bassTabViewMode')?.addEventListener('change', () => onDrawHighway?.(0));
  $('#bassHighwayLookahead')?.addEventListener('change', () => onDrawHighway?.(0));

  const unregisterStop = audioEngine.registerStopHandler(() => {
    stop({ redraw: true });
    onStatus?.('Parado');
  });

  return {
    scheduler,
    readControls,
    getLoopRange,
    syncSpeedTrainerControls,
    syncMix,
    resetLoops,
    stop,
    playPreviewNote,
    destroy: () => {
      unregisterStop();
      stop({ redraw: false });
    }
  };
}