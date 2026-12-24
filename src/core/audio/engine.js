class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.buses = {
      bass: null,
      drums: null,
      click: null,
      global: null
    };
    this.scheduledSources = new Set();
    this.stopHandlers = new Set();
    this.onStateSuspend = null;
  }

  /**
   * Inicializa e/ou desbloqueia o AudioContext (necessário no iPad/Safari).
   */
  async ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;

    if (!this.ctx) {
      this.ctx = new AC();
      this.ctx.addEventListener?.('statechange', () => {
        if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
          this.onStateSuspend?.(this.ctx.state);
        }
      });
    }

    if (this.ctx.state !== 'running') {
      try {
        await this.ctx.resume();
      } catch {
        // Navegador pode bloquear até interação direta do usuário
      }
    }

    if (!this.master) {
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);

      for (const name of Object.keys(this.buses)) {
        const g = this.ctx.createGain();
        g.connect(this.master);
        this.buses[name] = g;
      }

      // Valores iniciais seguros
      this.setMix({ bass: 0.8, drums: 0.55, click: 0.4, global: 0.9 });
    }

    return this.ctx;
  }

  getContext() {
    return this.ctx;
  }

  isRunning() {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  getBus(name) {
    return this.buses[name] || this.master || this.ctx?.destination;
  }

  setMix({ bass, drums, click, global } = {}) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    if (typeof bass === 'number') this.buses.bass.gain.setTargetAtTime(bass * 0.78, t, 0.02);
    if (typeof drums === 'number') this.buses.drums.gain.setTargetAtTime(drums * 0.65, t, 0.02);
    if (typeof click === 'number') this.buses.click.gain.setTargetAtTime(click * 0.45, t, 0.02);
    if (typeof global === 'number') this.buses.global.gain.setTargetAtTime(global, t, 0.02);
  }

  /**
   * Registra um callback de parada para sincronizar qualquer player com o botão global Parar áudio.
   */
  registerStopHandler(handler) {
    if (typeof handler !== 'function') return () => {};
    this.stopHandlers.add(handler);
    return () => this.stopHandlers.delete(handler);
  }

  unregisterStopHandler(handler) {
    this.stopHandlers.delete(handler);
  }

  /**
   * Rastreia qualquer OscillatorNode ou AudioBufferSourceNode para Stop limpo.
   */
  track(node) {
    if (!node) return node;
    this.scheduledSources.add(node);
    const prev = node.onended;
    node.onended = () => {
      this.scheduledSources.delete(node);
      if (typeof prev === 'function') prev();
    };
    return node;
  }

  stopSources(sources) {
    for (const node of sources) {
      if (!this.scheduledSources.has(node)) continue;
      try {
        node.onended = null;
        node.stop();
      } catch {
        // Nó já finalizado
      }
      this.scheduledSources.delete(node);
    }
  }

  stopAllSources() {
    for (const node of [...this.scheduledSources]) {
      try {
        node.onended = null;
        node.stop();
      } catch {
        // Nó já finalizado
      }
    }
    this.scheduledSources.clear();
  }

  /**
   * Parada global unificada: interrompe todas as fontes de áudio e notifica players registrados.
   */
  stopAll() {
    this.stopAllSources();
    for (const handler of [...this.stopHandlers]) {
      try {
        handler();
      } catch {
        // Não interrompe os demais handlers
      }
    }
  }

  async suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      try {
        await this.ctx.suspend();
      } catch {
        // Ignora erro de suspensão
      }
    }
  }
}

export const audioEngine = new AudioEngine();