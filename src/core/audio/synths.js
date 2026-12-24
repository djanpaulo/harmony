import { audioEngine } from './engine.js';

const KEYBOARD_VOICES = {
  'grand-piano': {
    parts: [
      [1, 1.0, 'triangle', 0],
      [2, 0.56, 'sine', 0.4],
      [3, 0.34, 'sine', -0.5],
      [4, 0.22, 'sine', 0.8],
      [5, 0.14, 'sine', -0.9],
      [6, 0.08, 'sine', 1.2]
    ],
    attack: 0.004,
    decay: 0.28,
    sustainLevel: 0.34,
    release: 1.45,
    level: 0.30,
    cutoffStart: 5200,
    cutoffEnd: 1100,
    filterQ: 0.7,
    hammerNoise: 0.022
  }
};

const PLUCKED_VOICES = {
  steel: {
    parts: [[1, 1], [2, 0.78], [3, 0.56], [4, 0.42], [5, 0.28], [6, 0.19], [7, 0.12], [8, 0.08]],
    attack: 0.003,
    release: 1.55,
    level: 0.24,
    cutoffStart: 4200,
    cutoffEnd: 950,
    pickNoise: 0.045,
    wave: 'sawtooth'
  },
  nylon: {
    parts: [[1, 1], [2, 0.52], [3, 0.24], [4, 0.10], [5, 0.04]],
    attack: 0.011,
    release: 1.25,
    level: 0.26,
    cutoffStart: 1650,
    cutoffEnd: 460,
    pickNoise: 0.014,
    wave: 'triangle'
  }
};

/**
 * Toca uma nota melódica / harmônica.
 * No TO-BE v1.1 o timbre global padrão é Grand Piano fixo.
 */
export function playKeyboardNote(midi, { duration = 0.45, when = 0, voice = 'grand-piano' } = {}) {
  const ctx = audioEngine.getContext();
  if (!ctx) return [];

  if (voice === 'bass') {
    return playBassTone(midi, { duration, when, outputBus: 'global' });
  }

  const t = when || ctx.currentTime;
  const end = t + Math.max(0.15, duration);
  const nyquist = ctx.sampleRate / 2;
  const sources = [];

  // Preset global padrão: Grand Piano
  if (voice === 'grand-piano' || !PLUCKED_VOICES[voice]) {
    const piano = KEYBOARD_VOICES['grand-piano'];
    const baseFreq = 440 * Math.pow(2, (midi - 69) / 12);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = piano.filterQ;
    filter.frequency.setValueAtTime(Math.min(nyquist * 0.88, piano.cutoffStart), t);
    filter.frequency.exponentialRampToValueAtTime(
      Math.min(nyquist * 0.88, piano.cutoffEnd),
      end + piano.release * 0.55
    );

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(piano.level, t + piano.attack);
    amp.gain.exponentialRampToValueAtTime(
      Math.max(0.01, piano.level * piano.sustainLevel),
      Math.max(t + piano.attack, Math.min(t + piano.decay, end - 0.01))
    );
    amp.gain.setTargetAtTime(0.0001, end, piano.release / 4.2);

    filter.connect(amp);
    amp.connect(audioEngine.getBus('global'));

    piano.parts.forEach(([ratio, gain, wave, detune]) => {
      const osc = ctx.createOscillator();
      const partialGain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(baseFreq * ratio, t);
      if (osc.detune && typeof osc.detune.setValueAtTime === 'function') {
        osc.detune.setValueAtTime(detune, t);
      }
      partialGain.gain.value = gain / piano.parts.length;
      osc.connect(partialGain);
      partialGain.connect(filter);
      sources.push(audioEngine.track(osc));
      osc.start(t);
      osc.stop(end + piano.release * 1.4);
    });

    // Transiente suave de ataque do martelo
    const nFrames = Math.max(24, Math.floor(ctx.sampleRate * 0.01));
    const buffer = ctx.createBuffer(1, nFrames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < nFrames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / nFrames);

    const hammer = ctx.createBufferSource();
    const hammerGain = ctx.createGain();
    hammer.buffer = buffer;
    hammerGain.gain.setValueAtTime(piano.hammerNoise, t);
    hammerGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.01);
    hammer.connect(hammerGain);
    hammerGain.connect(filter);
    sources.push(audioEngine.track(hammer));
    hammer.start(t);
    hammer.stop(t + 0.012);
    return sources;
  }

  // Presets de cordas dedilhadas (legado/compatibilidade)
  const plucked = PLUCKED_VOICES[voice];

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(Math.min(nyquist * 0.88, plucked.cutoffStart), t);
  filter.frequency.exponentialRampToValueAtTime(
    Math.min(nyquist * 0.88, plucked.cutoffEnd),
    end + plucked.release * 0.6
  );

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(plucked.level, t + plucked.attack);
  amp.gain.exponentialRampToValueAtTime(
    Math.max(0.008, plucked.level * 0.28),
    Math.max(t + plucked.attack, Math.min(t + 0.18, end - 0.01))
  );
  amp.gain.setTargetAtTime(0.0001, end, plucked.release / 4.5);
  filter.connect(amp);
  amp.connect(audioEngine.getBus('global'));

  plucked.parts.forEach(([ratio, gain]) => {
    const osc = ctx.createOscillator();
    const partialGain = ctx.createGain();
    osc.type = plucked.wave;
    osc.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12) * ratio, t);
    partialGain.gain.value = gain / plucked.parts.length;
    osc.connect(partialGain);
    partialGain.connect(filter);
    sources.push(audioEngine.track(osc));
    osc.start(t);
    osc.stop(end + plucked.release * 1.5);
  });

  const nFrames = Math.max(24, Math.floor(ctx.sampleRate * 0.012));
  const buffer = ctx.createBuffer(1, nFrames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < nFrames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / nFrames);

  const noise = ctx.createBufferSource();
  const noiseGain = ctx.createGain();
  noise.buffer = buffer;
  noiseGain.gain.setValueAtTime(plucked.pickNoise, t);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);
  noise.connect(noiseGain);
  noiseGain.connect(filter);
  sources.push(audioEngine.track(noise));
  noise.start(t);
  noise.stop(t + 0.015);
  return sources;
}

/**
 * Síntese procedural de contrabaixo 4/5 cordas (PeriodicWave + ataque + ghost).
 */
export function playBassTone(midi, {
  duration = 0.35,
  when = 0,
  technique = 'normal',
  tone = 0.45,
  sustain = 0.55,
  outputBus = 'bass'
} = {}) {
  const ctx = audioEngine.getContext();
  const bus = audioEngine.getBus(outputBus);
  if (!ctx || !bus) return [];

  const t = when || ctx.currentTime;

  if (technique === 'ghost') {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    o.type = 'triangle';
    o.frequency.setValueAtTime(92, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.035);
    f.type = 'bandpass';
    f.frequency.value = 780;
    f.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.19, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.052);
    o.connect(f);
    f.connect(g);
    g.connect(bus);
    audioEngine.track(o);
    o.start(t);
    o.stop(t + 0.06);
    return [o];
  }

  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const noteDur = Math.max(0.075, duration);
  const isSlap = technique === 'slap' || technique === 'pop';
  const nyquist = ctx.sampleRate / 2;

  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.Q.setValueAtTime(0.55 + tone * 0.8, t);
  const cutoff = (isSlap ? 1250 : 430) + tone * (isSlap ? 3300 : 2100);
  filt.frequency.setValueAtTime(Math.min(nyquist * 0.88, cutoff), t);

  const real = new Float32Array(13);
  const imag = new Float32Array(13);
  let norm = 0;
  for (let h = 1; h < 13; h++) norm += Math.pow(1 / h, 1.35) * (h % 2 ? 1 : 0.78);
  for (let h = 1; h < 13; h++) {
    const pluckNull = Math.abs(Math.sin(Math.PI * h * (isSlap ? 0.34 : 0.22)));
    const weight = (Math.pow(1 / h, 1.35) * (h % 2 ? 1 : 0.78) * (0.42 + 0.58 * pluckNull)) / norm;
    imag[h] = weight * (h % 3 === 0 ? -0.92 : 1);
  }

  const osc = ctx.createOscillator();
  osc.setPeriodicWave(ctx.createPeriodicWave(real, imag, { disableNormalization: false }));
  osc.frequency.setValueAtTime(freq, t);

  const peak = technique === 'pop' ? 0.48 : isSlap ? 0.46 : 0.42;
  const susLevel = 0.30 + tone * 0.12;
  const release = Math.max(0.055, Math.min(0.34, sustain * 0.32));
  const rel = t + noteDur;
  const end = rel + release;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.008);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.012, peak * susLevel), t + 0.075);
  amp.gain.setValueAtTime(Math.max(0.012, peak * susLevel), Math.max(t + 0.076, rel));
  amp.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(filt);
  filt.connect(amp);
  amp.connect(bus);
  const sources = [audioEngine.track(osc)];
  osc.start(t);
  osc.stop(end + 0.012);

  if (technique === 'vibrato') {
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 5.2;
    lg.gain.value = freq * 0.009;
    lfo.connect(lg);
    lg.connect(osc.frequency);
    sources.push(audioEngine.track(lfo));
    lfo.start(t + 0.1);
    lfo.stop(end);
  }

  // Transiente de ataque de dedo/slap
  const attackLen = isSlap ? 0.018 : 0.011;
  const nFrames = Math.max(32, Math.floor(ctx.sampleRate * attackLen));
  const buf = ctx.createBuffer(1, nFrames, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < nFrames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / nFrames);

  const noise = ctx.createBufferSource();
  const nf = ctx.createBiquadFilter();
  const ng = ctx.createGain();
  noise.buffer = buf;
  nf.type = 'bandpass';
  nf.frequency.value = isSlap ? 2100 : 1050;
  nf.Q.value = 0.7;
  ng.gain.setValueAtTime(isSlap ? 0.095 : 0.038, t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + attackLen);
  noise.connect(nf);
  nf.connect(ng);
  ng.connect(bus);
  sources.push(audioEngine.track(noise));
  noise.start(t);
  noise.stop(t + nFrames / ctx.sampleRate + 0.002);
  return sources;
}

/**
 * Bateria procedural (kick, snare, hat).
 */
export function playDrum(type, when = 0) {
  const ctx = audioEngine.getContext();
  const bus = audioEngine.getBus('drums');
  if (!ctx || !bus) return;
  const t = when || ctx.currentTime;

  if (type === 'kick') {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(145, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g);
    g.connect(bus);
    audioEngine.track(o);
    o.start(t);
    o.stop(t + 0.2);
    return;
  }

  const dur = type === 'snare' ? 0.12 : 0.04;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  const s = ctx.createBufferSource();
  s.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = type === 'snare' ? 1100 : 6500;
  const g = ctx.createGain();
  g.gain.setValueAtTime(type === 'snare' ? 0.32 : 0.11, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + (type === 'snare' ? 0.11 : 0.035));

  s.connect(hp);
  hp.connect(g);
  g.connect(bus);
  audioEngine.track(s);
  s.start(t);
}

/**
 * Click de metrônomo.
 */
export function playClick(accent = false, when = 0) {
  const ctx = audioEngine.getContext();
  const bus = audioEngine.getBus('click');
  if (!ctx || !bus) return;
  const t = when || ctx.currentTime;

  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'square';
  o.frequency.setValueAtTime(accent ? 1680 : 1200, t);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(accent ? 0.25 : 0.14, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

  o.connect(g);
  g.connect(bus);
  audioEngine.track(o);
  o.start(t);
  o.stop(t + 0.04);
}