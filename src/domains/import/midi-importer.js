const BEATS_PER_BAR = 4;

function readUint32BE(bytes, offset) {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readUint16BE(bytes, offset) {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readVLQ(bytes, offset) {
  let value = 0;
  let pos = offset;
  while (pos < bytes.length) {
    const byte = bytes[pos++];
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) break;
  }
  return { value, nextOffset: pos };
}

function readAscii(bytes, offset, length) {
  let out = '';
  for (let i = 0; i < length && offset + i < bytes.length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

/**
 * Faz o parse de um Standard MIDI File (SMF 0 ou 1) em JS puro.
 * Retorna { format, ticksPerBeat, bpm, tracks, notes }.
 */
export function parseMidiFile(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 14 || readAscii(bytes, 0, 4) !== 'MThd') {
    throw new Error('Arquivo MIDI inválido (cabeçalho MThd ausente).');
  }

  const headerLength = readUint32BE(bytes, 4);
  const format = readUint16BE(bytes, 8);
  const trackCount = readUint16BE(bytes, 10);
  const ticksPerBeat = readUint16BE(bytes, 12) || 480;

  let offset = 8 + headerLength;
  let bpm = 100;
  const tracks = [];

  for (let t = 0; t < trackCount && offset + 8 <= bytes.length; t++) {
    const chunkId = readAscii(bytes, offset, 4);
    const chunkLen = readUint32BE(bytes, offset + 4);
    offset += 8;

    const trackEnd = Math.min(bytes.length, offset + chunkLen);
    if (chunkId !== 'MTrk') {
      offset = trackEnd;
      continue;
    }

    let pos = offset;
    let absTick = 0;
    let runningStatus = 0;
    let name = '';
    const activeNotes = new Map();
    const notes = [];

    while (pos < trackEnd) {
      const vlq = readVLQ(bytes, pos);
      absTick += vlq.value;
      pos = vlq.nextOffset;
      if (pos >= trackEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        // Meta-event
        const metaType = bytes[pos++];
        const lenInfo = readVLQ(bytes, pos);
        pos = lenInfo.nextOffset;
        const dataEnd = Math.min(trackEnd, pos + lenInfo.value);

        if (metaType === 0x03) {
          name = readAscii(bytes, pos, dataEnd - pos);
        } else if (metaType === 0x51 && dataEnd - pos >= 3) {
          const usPerBeat = (bytes[pos] << 16) | (bytes[pos + 1] << 8) | bytes[pos + 2];
          if (usPerBeat > 0) bpm = Math.round(60_000_000 / usPerBeat);
        } else if (metaType === 0x2f) {
          break;
        }
        pos = dataEnd;
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        // SysEx
        const lenInfo = readVLQ(bytes, pos);
        pos = Math.min(trackEnd, lenInfo.nextOffset + lenInfo.value);
        continue;
      }

      const eventType = status & 0xf0;
      const channel = status & 0x0f;

      if (eventType === 0x90 || eventType === 0x80) {
        const note = bytes[pos++];
        const velocity = bytes[pos++];
        const key = `${channel}:${note}`;

        if (eventType === 0x90 && velocity > 0) {
          activeNotes.set(key, { startTick: absTick, velocity, channel, pitch: note });
        } else if (activeNotes.has(key)) {
          const start = activeNotes.get(key);
          activeNotes.delete(key);
          const durationTicks = Math.max(1, absTick - start.startTick);
          notes.push({
            pitch: start.pitch,
            velocity: start.velocity,
            channel: start.channel,
            startBeat: start.startTick / ticksPerBeat,
            duration: Number((durationTicks / ticksPerBeat).toFixed(3))
          });
        }
      } else if (eventType === 0xc0 || eventType === 0xd0) {
        pos += 1;
      } else {
        pos += 2;
      }
    }

    notes.sort((a, b) => a.startBeat - b.startBeat || a.pitch - b.pitch);
    tracks.push({ name, notes });
    offset = trackEnd;
  }

  // Converte a melhor faixa de melodia (prefere "Melodia", senão a primeira com notas)
  const melodyTrack =
    tracks.find(tr => /melod/i.test(tr.name) && tr.notes.length) ||
    tracks.find(tr => tr.notes.length) ||
    { notes: [] };

  const melody = melodyTrack.notes.map(n => ({
    pitch: n.pitch,
    bar: Math.floor(n.startBeat / BEATS_PER_BAR),
    beat: Number((n.startBeat % BEATS_PER_BAR).toFixed(2)),
    duration: Math.max(0.125, n.duration)
  }));

  return { format, ticksPerBeat, bpm, tracks, melody };
}

/**
 * Abre o seletor de arquivos do navegador e importa um `.mid`.
 */
export function promptMidiImport() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.mid,.midi,audio/midi';
    input.style.display = 'none';

    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) {
        resolve(null);
        return;
      }
      try {
        const buffer = await file.arrayBuffer();
        const parsed = parseMidiFile(buffer);
        resolve({ ...parsed, filename: file.name });
      } catch (err) {
        reject(err);
      }
    });

    document.body.appendChild(input);
    input.click();
  });
}