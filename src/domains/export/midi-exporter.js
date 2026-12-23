import { applyVoiceLeadingToProgression } from '../composition/voice-leading.js';

const TICKS_PER_BEAT = 480;
const BEATS_PER_BAR = 4;

/**
 * Codifica um inteiro não negativo em Variable-Length Quantity (VLQ) do padrão MIDI.
 */
export function encodeVLQ(value) {
  let v = Math.max(0, Math.floor(Number(value) || 0));
  const bytes = [v & 0x7f];
  v >>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function uint32BE(n) {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function uint16BE(n) {
  return [(n >>> 8) & 0xff, n & 0xff];
}

function stringBytes(str) {
  return Array.from(str, ch => ch.charCodeAt(0) & 0x7f);
}

function wrapTrack(eventsBytes) {
  const withEnd = [...eventsBytes, 0x00, 0xff, 0x2f, 0x00];
  return [...stringBytes('MTrk'), ...uint32BE(withEnd.length), ...withEnd];
}

function buildTempoTrack(bpm = 100) {
  const safeBpm = Math.max(40, Math.min(240, Number(bpm) || 100));
  const usPerBeat = Math.round(60_000_000 / safeBpm);
  return wrapTrack([
    0x00, 0xff, 0x51, 0x03,
    (usPerBeat >>> 16) & 0xff,
    (usPerBeat >>> 8) & 0xff,
    usPerBeat & 0xff
  ]);
}

/**
 * Converte uma lista de eventos absolutos { tick, type: 'on'|'off', note, velocity, channel }
 * em bytes de uma faixa MIDI.
 */
function encodeNoteEvents(events = [], trackName = '') {
  const bytes = [];

  if (trackName) {
    const nameData = stringBytes(trackName);
    bytes.push(0x00, 0xff, 0x03, ...encodeVLQ(nameData.length), ...nameData);
  }

  // Note Off antes de Note On quando ocorrem no mesmo tick
  events.sort((a, b) => a.tick - b.tick || (a.type === 'off' ? -1 : 1));

  let lastTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, Math.round(ev.tick - lastTick));
    lastTick = Math.round(ev.tick);
    const ch = ev.channel & 0x0f;
    const status = ev.type === 'on' ? 0x90 | ch : 0x80 | ch;
    const note = Math.max(0, Math.min(127, Math.round(ev.note)));
    const vel = ev.type === 'on' ? Math.max(1, Math.min(127, Math.round(ev.velocity || 96))) : 0;
    bytes.push(...encodeVLQ(delta), status, note, vel);
  }

  return wrapTrack(bytes);
}

/**
 * Serializa progressão e melodia para um Uint8Array no formato Standard MIDI File (SMF Tipo 1).
 */
export function buildMidiFile({
  progression = [],
  melody = [],
  bpm = 100,
  voiceLeading = true
} = {}) {
  const tracks = [buildTempoTrack(bpm)];

  if (Array.isArray(progression) && progression.length) {
    const voiced = voiceLeading
      ? applyVoiceLeadingToProgression(progression, 60)
      : progression;

    const harmonyEvents = [];
    voiced.forEach((chord, barIndex) => {
      const startTick = barIndex * BEATS_PER_BAR * TICKS_PER_BEAT;
      const endTick = startTick + BEATS_PER_BAR * TICKS_PER_BEAT;
      const midis = Array.isArray(chord.midis) ? chord.midis : [];
      midis.forEach(note => {
        harmonyEvents.push({ tick: startTick, type: 'on', note, velocity: 82, channel: 0 });
        harmonyEvents.push({ tick: endTick, type: 'off', note, velocity: 0, channel: 0 });
      });
    });

    if (harmonyEvents.length) {
      tracks.push(encodeNoteEvents(harmonyEvents, 'Harmonia'));
    }
  }

  if (Array.isArray(melody) && melody.length) {
    const melodyEvents = [];
    melody.forEach(item => {
      if (item.type === 'rest' || !Number.isFinite(Number(item.pitch))) return;
      const startBeat = (Math.max(0, Number(item.bar) || 0) * BEATS_PER_BAR) + Math.max(0, Number(item.beat) || 0);
      const durationBeats = Math.max(0.125, Number(item.duration) || 1);
      const startTick = Math.round(startBeat * TICKS_PER_BEAT);
      const endTick = Math.round((startBeat + durationBeats) * TICKS_PER_BEAT);

      melodyEvents.push({ tick: startTick, type: 'on', note: Number(item.pitch), velocity: 100, channel: 1 });
      melodyEvents.push({ tick: endTick, type: 'off', note: Number(item.pitch), velocity: 0, channel: 1 });
    });

    if (melodyEvents.length) {
      tracks.push(encodeNoteEvents(melodyEvents, 'Melodia'));
    }
  }

  const header = [
    ...stringBytes('MThd'),
    ...uint32BE(6),
    ...uint16BE(1), // SMF Format 1 (múltiplas faixas)
    ...uint16BE(tracks.length),
    ...uint16BE(TICKS_PER_BEAT)
  ];

  const out = [...header];
  tracks.forEach(t => out.push(...t));
  return new Uint8Array(out);
}

/**
 * Dispara o download do arquivo `.mid` no navegador.
 */
export function downloadMidi(options = {}, filename = 'harmonia-lab.mid') {
  const bytes = buildMidiFile(options);
  const blob = new Blob([bytes], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}