const STORAGE_KEY = 'harmoniaLab.state.v3';

function loadPersisted() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

const persisted = loadPersisted();
const persistedVoice = ['steel', 'nylon', 'bass'].includes(persisted.globalVoice)
  ? persisted.globalVoice
  : 'steel';

const initialState = {
  // Contexto musical global
  key: 0,
  mode: 'major',
  accidental: 'sharp',
  bpm: 100,

  // Preferências visuais e áudio
  theme: persisted.theme || 'studio-dark',
  globalVoice: persistedVoice,
  globalLoop: false,
  activeTab: 'harmonia',

  // Progressão compartilhada (pode ser enviada para o Treino de Baixo)
  progression: [],

  // Escalas nos instrumentos (foco em shapes de contrabaixo)
  scaleInstrument: 'bass5',
  scaleStrategy: 'box', // 'box' | '3nps' | 'two_octaves'
  scaleAnchorString: 0,
  scalePosition: 'auto',
  scaleLabelMode: 'notes', // 'notes' | 'degrees' | 'none'
  showScaleFingers: true,

  // Estúdio de Contrabaixo 5 cordas
  bass: {
    module: 'fifths_octaves',
    key: 0,
    quality: 'major',
    progressionId: 'I-V-vi-IV',
    level: 'intermediate',
    timeSignature: '4/4',
    transpose: 0,
    noteDisplayMode: 'notes',
    tabViewMode: 'study',
    lookaheadSec: 3.0,
    customChords: null // preenchido ao enviar da aba Progressões
  }
};

class Store {
  constructor(state) {
    this.state = structuredClone(state);
    this.listeners = new Map(); // key -> Set<fn>
  }

  get(key) {
    return this.state[key];
  }

  getAll() {
    return this.state;
  }

  set(patch) {
    const changedKeys = [];
    for (const [k, v] of Object.entries(patch)) {
      if (this.state[k] !== v) {
        this.state[k] = v;
        changedKeys.push(k);
      }
    }
    if (!changedKeys.length) return;

    this.#persist();
    changedKeys.forEach(k => this.#emit(k));
    this.#emit('*');
  }

  updateBass(patch) {
    this.state.bass = { ...this.state.bass, ...patch };
    this.#emit('bass');
    this.#emit('*');
  }

  /**
   * Ponte direta: envia a progressão atual para o Treino de Contrabaixo.
   */
  sendProgressionToBass() {
    if (!this.state.progression.length) return false;
    this.updateBass({
      module: 'custom_progression',
      key: this.state.key,
      quality: ['minor', 'harmonic', 'melodic', 'dorian'].includes(this.state.mode) ? 'minor' : 'major',
      customChords: structuredClone(this.state.progression)
    });
    this.set({ activeTab: 'baixo5' });
    return true;
  }

  subscribe(keys, listener) {
    const list = Array.isArray(keys) ? keys : [keys];
    list.forEach(k => {
      if (!this.listeners.has(k)) this.listeners.set(k, new Set());
      this.listeners.get(k).add(listener);
    });
    return () => list.forEach(k => this.listeners.get(k)?.delete(listener));
  }

  #emit(key) {
    this.listeners.get(key)?.forEach(fn => fn(this.state, key));
  }

  #persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        theme: this.state.theme,
        globalVoice: this.state.globalVoice
      }));
    } catch {
      // Ignora erro de quota / modo privado
    }
  }
}

export const store = new Store(initialState);