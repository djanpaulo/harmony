export const TICKS_PER_BEAT = 12;

export class LookaheadScheduler {
  /**
   * @param {Object} opts
   * @param {() => AudioContext|null} opts.getContext
   * @param {number} [opts.lookaheadSec=0.12]
   * @param {number} [opts.intervalMs=25]
   */
  constructor({ getContext, lookaheadSec = 0.12, intervalMs = 25 }) {
    this.getContext = getContext;
    this.lookaheadSec = lookaheadSec;
    this.intervalMs = intervalMs;

    this.timerId = null;
    this.rafId = null;
    this.playing = false;
    this.paused = false;

    this.bpm = 90;
    this.tickIndex = 0;
    this.loopStart = 0;
    this.loopEnd = 191;
    this.loopEnabled = true;
    this.countInRemaining = 0;
    this.nextStepTime = 0;

    this.visualQueue = [];
    this.visualActive = null;

    this.onScheduleTick = () => {};
    this.onVisualTick = () => {};
    this.onVisualFrame = () => {};
    this.onComplete = () => {};
  }

  start({ bpm, loopStart, loopEnd, loopEnabled, countInTicks = 0 }) {
    const ctx = this.getContext();
    if (!ctx) return;

    this.bpm = Math.max(40, Math.min(240, Number(bpm) || 90));
    this.loopStart = loopStart;
    this.loopEnd = Math.max(loopStart, loopEnd);
    this.loopEnabled = !!loopEnabled;

    if (this.paused) {
      this.paused = false;
      this.playing = true;
      if (this.nextStepTime < ctx.currentTime + 0.015) {
        this.nextStepTime = ctx.currentTime + 0.025;
      }
      this.#startLoops();
      return;
    }

    this.stop();
    this.playing = true;
    this.tickIndex = this.loopStart;
    this.countInRemaining = countInTicks;
    this.nextStepTime = ctx.currentTime + 0.05;
    this.#startLoops();
  }

  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.paused = true;
    this.#clearLoops();
  }

  stop() {
    this.playing = false;
    this.paused = false;
    this.#clearLoops();
    this.visualQueue = [];
    this.visualActive = null;
    this.countInRemaining = 0;
    this.tickIndex = this.loopStart;
  }

  #clearLoops() {
    if (this.timerId !== null) clearInterval(this.timerId);
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.timerId = null;
    this.rafId = null;
  }

  #startLoops() {
    this.timerId = setInterval(() => this.#tickAudio(), this.intervalMs);
    this.rafId = requestAnimationFrame(() => this.#tickVisual());
  }

  #tickAudio() {
    const ctx = this.getContext();
    if (!this.playing || !ctx || ctx.state !== 'running') return;

    let guard = 0;
    while (this.nextStepTime < ctx.currentTime + this.lookaheadSec && guard++ < 64) {
      const when = this.nextStepTime;
      const tickDur = 60 / this.bpm / TICKS_PER_BEAT;

      if (this.countInRemaining > 0) {
        const countTick = this.countInRemaining;
        this.onScheduleTick({ tick: -1, when, duration: tickDur, countIn: true, countTick });
        this.visualQueue.push({ tick: -1, when, duration: tickDur, countIn: true });
        this.countInRemaining--;
      } else {
        const currentTick = this.tickIndex;
        const payload = this.onScheduleTick({ tick: currentTick, when, duration: tickDur, countIn: false }) || {};
        this.visualQueue.push({ tick: currentTick, when, duration: tickDur, countIn: false, payload });

        if (currentTick >= this.loopEnd) {
          if (this.loopEnabled) {
            this.tickIndex = this.loopStart;
          } else {
            this.playing = false;
            this.visualQueue.push({ when: when + tickDur, complete: true });
            break;
          }
        } else {
          this.tickIndex++;
        }
      }

      this.nextStepTime = when + tickDur;
    }
  }

  #tickVisual() {
    const ctx = this.getContext();
    if (!this.playing || !ctx) {
      this.rafId = null;
      return;
    }

    const now = ctx.currentTime;
    while (this.visualQueue.length && this.visualQueue[0].when <= now) {
      const item = this.visualQueue.shift();
      if (item.complete) {
        this.stop();
        this.onComplete();
        return;
      }
      this.visualActive = item;
      this.onVisualTick(item);
    }

    if (this.visualActive && !this.visualActive.countIn) {
      const progress = Math.max(0, Math.min(1, (now - this.visualActive.when) / Math.max(0.0001, this.visualActive.duration)));
      this.onVisualFrame({
        tick: this.visualActive.tick,
        progress,
        payload: this.visualActive.payload
      });
    }

    this.rafId = requestAnimationFrame(() => this.#tickVisual());
  }
}