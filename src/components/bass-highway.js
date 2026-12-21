import { TICKS_PER_BEAT } from '../core/audio/scheduler.js';

export const TECH_LABEL = {
  ghost: 'x', hammer: 'h', pull: 'p', slide: '/',
  slap: 'T', pop: 'P', vibrato: '~', normal: ''
};

export class BassHighwayRenderer {
  constructor(canvas, strings) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.strings = strings; // [{ name:'G', thick:1.4 }, ...]
    this.palette = null;
    this.logicalWidth = 960;
    this.logicalHeight = 248;

    this.invalidatePalette();
    this.resize();
  }

  /**
   * Deve ser chamado apenas ao inicializar ou quando o usuário trocar o tema visual.
   */
  invalidatePalette() {
    const css = getComputedStyle(document.body);
    const read = (k, fb) => css.getPropertyValue(k).trim() || fb;
    this.palette = {
      root:      { bg: read('--hl-root', '#f2bd4b'),      ink: read('--hl-root-ink', '#2d2105') },
      chord:     { bg: read('--hl-chord', '#78aef5'),     ink: read('--hl-chord-ink', '#102a4a') },
      scale:     { bg: read('--hl-scale', '#48c6a0'),     ink: read('--hl-scale-ink', '#063b2c') },
      chromatic: { bg: read('--hl-chromatic', '#f39a55'), ink: read('--hl-chromatic-ink', '#452008') },
      ghost:     { bg: read('--hl-ghost', '#a5adb8'),     ink: read('--hl-ghost-ink', '#20252c') }
    };
  }

  /**
   * Ajusta a resolução real do canvas para window.devicePixelRatio (Retina/iPad).
   */
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.logicalWidth = rect.width;
    this.logicalHeight = rect.height;

    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw({
    curTick = 0,
    pattern,
    mode = 'study',
    bpm = 90,
    aheadSec = 3.0,
    ticksPerBar = 48,
    pulseTicks = 12,
    loopEnabled = true,
    loopStart = 0,
    loopEnd = 191,
    isPlaying = false
  }) {
    if (!this.ctx || !pattern || mode === 'grid') return;

    const c = this.ctx;
    const W = this.logicalWidth;
    const H = this.logicalHeight;
    const secPerTick = 60 / bpm / TICKS_PER_BEAT;
    const behindSec = 0.8;

    const leftLabelW = 52;
    const hitX = Math.round(W * 0.28);
    const topY = mode === 'study' ? 56 : 44;
    const bottomY = H - 24;
    const rowH = (bottomY - topY) / (this.strings.length - 1);
    const pxPerSec = (W - 24 - hitX) / aheadSec;

    c.fillStyle = '#0d1015';
    c.fillRect(0, 0, W, H);

    // Grade de compasso e cifras no Modo Estudo
    if (mode === 'study') {
      const startTickVis = curTick - behindSec / secPerTick;
      const endTickVis = curTick + (aheadSec + 0.5) / secPerTick;
      const firstPulse = Math.floor(startTickVis / pulseTicks) * pulseTicks;
      const totalMeasures = Math.max(1, pattern.measures || 1);

      for (let t = firstPulse; t <= endTickVis; t += pulseTicks) {
        const dt = (t - curTick) * secPerTick;
        const x = hitX + dt * pxPerSec;
        if (x < leftLabelW || x > W) continue;

        const modBar = ((t % ticksPerBar) + ticksPerBar) % ticksPerBar;
        const isMeasure = modBar === 0;
        const beatNum = Math.floor(modBar / pulseTicks) + 1;

        c.strokeStyle = isMeasure ? 'rgba(184,242,216,0.40)' : 'rgba(255,255,255,0.09)';
        c.lineWidth = isMeasure ? 2 : 1;
        c.beginPath();
        c.moveTo(x, topY - 14);
        c.lineTo(x, bottomY + 12);
        c.stroke();

        c.fillStyle = isMeasure ? '#b8f2d8' : '#7a8494';
        c.font = isMeasure ? '700 12px system-ui, sans-serif' : '600 10px system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(String(beatNum), x, topY - 20);

        if (isMeasure) {
          const absBar = Math.floor(t / ticksPerBar);
          const mIdx = ((absBar % totalMeasures) + totalMeasures) % totalMeasures;
          const sym = pattern.chords[mIdx]?.symbol || '';
          if (sym) {
            c.fillStyle = '#ffdc8e';
            c.font = '800 13px system-ui, sans-serif';
            c.textAlign = 'left';
            c.fillText(sym, x + 6, 20);
          }
        }
      }
    }

    // Cordas horizontais
    this.strings.forEach((str, i) => {
      const y = topY + i * rowH;
      c.strokeStyle = mode === 'highway' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.18)';
      c.lineWidth = Math.max(1.1, str.thick * 0.65);
      c.beginPath();
      c.moveTo(leftLabelW, y);
      c.lineTo(W - 14, y);
      c.stroke();
    });

    // Linha de ataque dourada
    c.strokeStyle = mode === 'highway' ? 'rgba(255,220,142,0.58)' : 'rgba(255,220,142,0.45)';
    c.lineWidth = mode === 'highway' ? 3 : 2;
    c.beginPath();
    c.moveTo(hitX, topY - 18);
    c.lineTo(hitX, bottomY + 14);
    c.stroke();

    c.fillStyle = '#ffbe42';
    c.fillRect(hitX - 2, topY - 28, 4, 12);

    // Eventos musicais
    const loopLen = Math.max(1, loopEnd - loopStart + 1);
    const offsets = loopEnabled ? [-loopLen, 0, loopLen] : [0];
    const hitStrings = new Set();

    offsets.forEach(off => {
      pattern.notes.forEach(ev => {
        const rawTick = (ev.measure - 1) * ticksPerBar + ev.tick;
        if (loopEnabled && (rawTick < loopStart || rawTick > loopEnd)) return;

        const dt = (rawTick + off - curTick) * secPerTick;
        if (dt < -behindSec || dt > aheadSec + 0.45) return;

        const x = hitX + dt * pxPerSec;
        const y = topY + (ev.string - 1) * rowH;
        const durPx = Math.max(10, ev.duration * TICKS_PER_BEAT * secPerTick * pxPerSec);
        const isHit = Math.abs(dt) < 0.085 && isPlaying;
        const passed = dt < -0.085;
        const alpha = passed ? Math.max(0.14, 1 + dt / behindSec) : 1;

        if (isHit) hitStrings.add(ev.string - 1);

        const pal = this.palette[ev.role] || this.palette.chord;
        const label = ev.technique === 'ghost' ? TECH_LABEL.ghost : String(ev.fret);
        const tech = TECH_LABEL[ev.technique] || '';

        c.save();
        c.globalAlpha = alpha;

        if (tech && ev.technique !== 'ghost') {
          c.fillStyle = isHit ? '#ffdc8e' : '#9aa4b2';
          c.font = '700 10px system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(tech, x, mode === 'highway' ? y - 18 : topY - 8);
        }

        if (mode === 'highway') {
          if (ev.role !== 'ghost') {
            c.fillStyle = pal.bg;
            c.globalAlpha = alpha * 0.34;
            c.fillRect(x, y - 5, durPx, 10);
            c.globalAlpha = alpha;
          }
          c.fillStyle = pal.bg;
          c.beginPath();
          if (c.roundRect) c.roundRect(x - 15, y - 12, 30, 24, 8);
          else c.rect(x - 15, y - 12, 30, 24);
          c.fill();
          if (isHit) {
            c.strokeStyle = '#ffffff';
            c.lineWidth = 2.5;
            c.stroke();
          }
          c.fillStyle = pal.ink;
          c.font = '800 13px system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(label, x, y + 0.5);
        } else {
          c.fillStyle = pal.bg;
          c.beginPath();
          if (c.roundRect) c.roundRect(x - 12, y - 10, 24, 20, 5);
          else c.rect(x - 12, y - 10, 24, 20);
          c.fill();
          c.fillStyle = pal.ink;
          c.font = '800 15px system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(label, x, y + 0.5);
        }
        c.restore();
      });
    });

    // Pulso de impacto nas cordas
    hitStrings.forEach(idx => {
      const y = topY + idx * rowH;
      c.strokeStyle = 'rgba(255,220,142,0.85)';
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(hitX, y, 17, 0, Math.PI * 2);
      c.stroke();
    });

    // Fade-out e rótulos fixos das cordas
    const fade = c.createLinearGradient(leftLabelW, 0, hitX, 0);
    fade.addColorStop(0, 'rgba(13,16,21,0.92)');
    fade.addColorStop(1, 'rgba(13,16,21,0)');
    c.fillStyle = fade;
    c.fillRect(leftLabelW, 0, Math.max(0, hitX - leftLabelW - 18), H);

    c.fillStyle = '#0d1015';
    c.fillRect(0, 0, leftLabelW, H);
    this.strings.forEach((str, i) => {
      const y = topY + i * rowH;
      c.fillStyle = '#cbd5e1';
      c.font = '700 14px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(str.name, leftLabelW / 2, y);
    });
  }
}