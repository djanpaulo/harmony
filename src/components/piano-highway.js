const WHITE_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);
const BEATS_PER_BAR = 4;

/**
 * Piano Roll vertical estilo PianoGo / Synthesia com teclado fixo na base,
 * notas caindo de cima para baixo, cores por mão (MD/ME) e modo estudo.
 */
export class PianoHighwayRenderer {
  constructor(canvas, {
    octaveStart = 3,
    octaveSpan = 2,
    splitMidi = 60,
    onNoteClick = null
  } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.octaveStart = octaveStart;
    this.octaveSpan = octaveSpan;
    this.splitMidi = splitMidi;
    this.onNoteClick = onNoteClick;

    this.melody = [];
    this.activeIndex = null;
    this.studyMode = false;
    this.waitingIndex = null;
    this.keys = [];
    this.width = 600;
    this.height = 280;
    this.keyboardHeight = 84;
    this.beatsVisible = 4;

    this._handleClick = this._handleClick.bind(this);
    this.canvas.addEventListener('click', this._handleClick);
    this.resize();
  }

  getMidiRange() {
    const startMidi = (this.octaveStart + 1) * 12;
    const endMidi = startMidi + this.octaveSpan * 12;
    return { startMidi, endMidi };
  }

  setWindow({ octaveStart, octaveSpan } = {}) {
    if (Number.isFinite(Number(octaveStart))) this.octaveStart = Number(octaveStart);
    if (Number.isFinite(Number(octaveSpan))) this.octaveSpan = Math.max(1, Math.min(5, Number(octaveSpan)));
    this._buildKeys();
    this.draw();
  }

  setStudyMode(enabled) {
    this.studyMode = Boolean(enabled);
    if (!this.studyMode) this.waitingIndex = null;
    else this.advanceStudyToNextNote(0);
    this.draw();
  }

  fitToMelody(melody = this.melody) {
    const pitches = (melody || [])
      .filter(n => n && n.type !== 'rest' && Number.isFinite(n.pitch))
      .map(n => Number(n.pitch));
    if (!pitches.length) return;

    const minPitch = Math.min(...pitches);
    const maxPitch = Math.max(...pitches);
    const { startMidi, endMidi } = this.getMidiRange();

    // Só reposiciona se alguma nota estiver fora da janela atual
    if (minPitch < startMidi || maxPitch >= endMidi) {
      const centerMidi = Math.round((minPitch + maxPitch) / 2);
      const targetStartOct = Math.floor(centerMidi / 12) - 1 - Math.floor(this.octaveSpan / 2);
      this.octaveStart = Math.max(1, Math.min(6, targetStartOct));
      this._buildKeys();
    }
  }

  setData(melody = [], { activeIndex = null, splitMidi, autoFit = false } = {}) {
    this.melody = Array.isArray(melody) ? melody : [];
    this.activeIndex = activeIndex;
    if (Number.isFinite(Number(splitMidi))) this.splitMidi = Number(splitMidi);
    if (autoFit) this.fitToMelody(this.melody);
    if (this.studyMode) {
      if (this.waitingIndex === null || this.waitingIndex >= this.melody.length) {
        this.advanceStudyToNextNote(0);
      }
    }
    this.draw();
  }

  advanceStudyToNextNote(fromIndex = 0) {
    for (let i = Math.max(0, fromIndex); i < this.melody.length; i++) {
      if (this.melody[i]?.type !== 'rest' && Number.isFinite(this.melody[i]?.pitch)) {
        this.waitingIndex = i;
        return this.waitingIndex;
      }
    }
    this.waitingIndex = null;
    return null;
  }

  checkStudyInput(midi) {
    if (!this.studyMode || this.waitingIndex === null) return { matched: false, finished: false };
    const target = this.melody[this.waitingIndex];
    if (!target || target.type === 'rest') return { matched: false, finished: false };

    if (Number(target.pitch) === Number(midi)) {
      const next = this.advanceStudyToNextNote(this.waitingIndex + 1);
      this.draw();
      return { matched: true, finished: next === null, nextIndex: next };
    }
    return { matched: false, finished: false };
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    this.width = Math.max(280, Math.floor(rect.width || 600));
    this.height = this.width < 460 ? 230 : 280;
    this.keyboardHeight = this.width < 460 ? 70 : 84;

    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this._buildKeys();
    this.draw();
  }

  _buildKeys() {
    const { startMidi, endMidi } = this.getMidiRange();
    const whiteList = [];
    for (let m = startMidi; m < endMidi; m++) {
      if (WHITE_PCS.has(m % 12)) whiteList.push(m);
    }

    const whiteW = this.width / Math.max(1, whiteList.length);
    const blackW = whiteW * 0.62;
    const blackH = this.keyboardHeight * 0.62;
    const topY = this.height - this.keyboardHeight;

    const whiteKeys = whiteList.map((midi, i) => ({
      midi,
      isBlack: false,
      x: i * whiteW,
      y: topY,
      w: whiteW,
      h: this.keyboardHeight
    }));

    const blackKeys = [];
    for (let i = 0; i < whiteList.length; i++) {
      const m = whiteList[i];
      const next = m + 1;
      if (next < endMidi && !WHITE_PCS.has(next % 12)) {
        blackKeys.push({
          midi: next,
          isBlack: true,
          x: (i + 1) * whiteW - blackW / 2,
          y: topY,
          w: blackW,
          h: blackH
        });
      }
    }

    this.keys = [...whiteKeys, ...blackKeys];
  }

  _findKey(midi) {
    return this.keys.find(k => k.midi === midi) || null;
  }

  _handleClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (y < this.height - this.keyboardHeight) return;

    // Prioriza teclas pretas (sobrepostas)
    const hitBlack = this.keys.find(k => k.isBlack && x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h);
    const hit = hitBlack || this.keys.find(k => !k.isBlack && x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h);
    if (!hit) return;

    const studyResult = this.checkStudyInput(hit.midi);
    this.onNoteClick?.({ midi: hit.midi, studyResult });
  }

  _noteStartBeat(note) {
    return (Math.max(0, Number(note.bar) || 0) * BEATS_PER_BAR) + Math.max(0, Number(note.beat) || 0);
  }

  draw() {
    const ctx = this.ctx;
    if (!ctx) return;

    const highwayH = this.height - this.keyboardHeight;
    ctx.clearRect(0, 0, this.width, this.height);

    // Fundo da pista vertical
    ctx.fillStyle = '#0f1623';
    ctx.fillRect(0, 0, this.width, highwayH);

    // Linhas de grade verticais (guias das teclas brancas)
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    this.keys.filter(k => !k.isBlack).forEach(k => {
      ctx.beginPath();
      ctx.moveTo(k.x, 0);
      ctx.lineTo(k.x, highwayH);
      ctx.stroke();
    });

    // Referência temporal (tempo atual = nota em reprodução ou nota esperada no modo estudo)
    const refIndex = this.studyMode && this.waitingIndex !== null
      ? this.waitingIndex
      : (this.activeIndex ?? 0);
    const refNote = this.melody[refIndex];
    const nowBeat = refNote ? this._noteStartBeat(refNote) : 0;

    // Notas caindo de cima para baixo
    const pxPerBeat = highwayH / this.beatsVisible;
    const { startMidi, endMidi } = this.getMidiRange();

    // Destaque vertical descendo até a tecla da nota alvo/ativa
    const focusIndex = this.studyMode && this.waitingIndex !== null
      ? this.waitingIndex
      : this.activeIndex;
    if (focusIndex !== null && this.melody[focusIndex]) {
      const focusNote = this.melody[focusIndex];
      if (focusNote.type !== 'rest' && Number.isFinite(focusNote.pitch)) {
        const fk = this._findKey(focusNote.pitch);
        if (fk) {
          const isStudyTarget = this.studyMode && focusIndex === this.waitingIndex;
          const hand = focusNote.hand || (focusNote.pitch < this.splitMidi ? 'lh' : 'rh');
          const grad = ctx.createLinearGradient(0, 0, 0, highwayH);
          if (isStudyTarget || hand === 'lh') {
            grad.addColorStop(0, 'rgba(251, 191, 36, 0.04)');
            grad.addColorStop(1, 'rgba(251, 191, 36, 0.32)');
          } else {
            grad.addColorStop(0, 'rgba(34, 211, 238, 0.04)');
            grad.addColorStop(1, 'rgba(34, 211, 238, 0.28)');
          }
          ctx.fillStyle = grad;
          ctx.fillRect(fk.x, 0, fk.w, highwayH);
        }
      }
    }

    this.melody.forEach((n, idx) => {
      if (!n || n.type === 'rest' || !Number.isFinite(n.pitch)) return;
      if (n.pitch < startMidi || n.pitch >= endMidi) return;

      const key = this._findKey(n.pitch);
      if (!key) return;

      const startBeat = this._noteStartBeat(n);
      const dur = Math.max(0.25, Number(n.duration) || 1);
      const relStart = startBeat - nowBeat;
      const bottomY = highwayH - relStart * pxPerBeat;
      const blockH = Math.max(12, dur * pxPerBeat - 3);
      const topY = bottomY - blockH;

      if (bottomY < 0 || topY > highwayH) return;

      const hand = n.hand || (n.pitch < this.splitMidi ? 'lh' : 'rh');
      const isTarget = this.studyMode && idx === this.waitingIndex;
      const isActive = idx === this.activeIndex || isTarget;

      // MD = ciano, ME = âmbar
      ctx.fillStyle = hand === 'lh'
        ? (isActive ? '#fbbf24' : 'rgba(245, 158, 11, 0.78)')
        : (isActive ? '#22d3ee' : 'rgba(6, 182, 212, 0.78)');

      const bx = key.x + 1.5;
      const bw = Math.max(4, key.w - 3);
      ctx.beginPath();
      ctx.roundRect(bx, topY, bw, blockH, 4);
      ctx.fill();

      if (isActive) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });

    // Linha de acerto (strike line)
    ctx.strokeStyle = this.studyMode ? '#fbbf24' : '#22d3ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, highwayH);
    ctx.lineTo(this.width, highwayH);
    ctx.stroke();

    // Teclado fixo na base
    const activeMidi = this.activeIndex !== null ? this.melody[this.activeIndex]?.pitch : null;
    const waitMidi = this.studyMode && this.waitingIndex !== null ? this.melody[this.waitingIndex]?.pitch : null;

    const drawKey = k => {
      const isWait = k.midi === waitMidi;
      const isOn = k.midi === activeMidi || isWait;
      const hand = k.midi < this.splitMidi ? 'lh' : 'rh';

      if (isOn) {
        ctx.fillStyle = isWait ? '#fbbf24' : (hand === 'lh' ? '#f59e0b' : '#22d3ee');
      } else {
        ctx.fillStyle = k.isBlack ? '#111827' : '#f8fafc';
      }

      ctx.fillRect(k.x, k.y, k.w, k.h);
      ctx.strokeStyle = k.isBlack ? '#0b1220' : '#94a3b8';
      ctx.lineWidth = 1;
      ctx.strokeRect(k.x, k.y, k.w, k.h);
    };

    this.keys.filter(k => !k.isBlack).forEach(drawKey);
    this.keys.filter(k => k.isBlack).forEach(drawKey);
  }

  destroy() {
    this.canvas.removeEventListener('click', this._handleClick);
  }
}