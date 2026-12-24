export const STORAGE_KEY = 'harmoniaLab.state.v3';
export const VALID_VOICES = ['grand-piano', 'steel', 'nylon', 'bass'];

function loadPersisted() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

export function createInitialState(persisted = loadPersisted()) {
  const persistedVoice = VALID_VOICES.includes(persisted.globalVoice)
    ? persisted.globalVoice
    : 'grand-piano';

  const persistedKey = Number.isInteger(persisted.key) && persisted.key >= 0 && persisted.key <= 11
    ? persisted.key
    : 0;

  const persistedBpm = Number.isFinite(Number(persisted.bpm))
    ? Math.max(40, Math.min(240, Number(persisted.bpm)))
    : 100;

  return {
    // Contexto musical global
    key: persistedKey,
    mode: typeof persisted.mode === 'string' ? persisted.mode : 'major',
    accidental: persisted.accidental === 'flat' ? 'flat' : 'sharp',
    bpm: persistedBpm,

    // Preferências visuais e áudio
    theme: persisted.theme || 'studio-dark',
    globalVoice: persistedVoice,
    globalLoop: false,
    activeTab: 'harmonia',

    // Progressão compartilhada (pode ser enviada para o Treino de Baixo)
    progression: Array.isArray(persisted.progression) ? persisted.progression : [],

    // Melodia manual persistida entre recarregamentos (EX-01)
    manualMelody: Array.isArray(persisted.manualMelody) ? persisted.manualMelody : [],

    // Presets / histórico salvo localmente
    presets: Array.isArray(persisted.presets) ? persisted.presets : [],

    // Escalas nos instrumentos (foco em shapes de contrabaixo)
    scaleInstrument: 'bass5',
    scaleStrategy: 'box', // 'box' | '3nps' | 'two_octaves'
    scaleAnchorString: 0,
    scalePosition: 'auto',
    scaleLabelMode: 'notes', // 'notes' | 'degrees' | 'none'
    showScaleFingers: true,

    // Estúdio de Contrabaixo 4/5 cordas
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
}

export class Store {
  #state;
  #listeners = new Map(); // key -> Set<fn>
  #storage;

  constructor(state = createInitialState(), { storage = null } = {}) {
    this.#state = structuredClone(state);
    this.#storage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  }

  get(key) {
    return structuredClone(this.#state[key]);
  }

  getAll() {
    return structuredClone(this.#state);
  }

  set(patch) {
    if (!patch || typeof patch !== 'object') return;
    const changedKeys = [];

    for (const [k, v] of Object.entries(patch)) {
      if (this.#state[k] !== v) {
        this.#state[k] = structuredClone(v);
        changedKeys.push(k);
      }
    }

    if (!changedKeys.length) return;

    this.#persist();
    changedKeys.forEach(k => this.#emit(k));
    this.#emit('*');
  }

  updateBass(patch) {
    if (!patch || typeof patch !== 'object') return;
    this.#state.bass = { ...this.#state.bass, ...structuredClone(patch) };
    this.#emit('bass');
    this.#emit('*');
  }

  /**
   * Ponte direta: envia a progressão atual para o Treino de Contrabaixo.
   */
  sendProgressionToBass() {
    if (!this.#state.progression.length) return false;
    this.updateBass({
      module: 'custom_progression',
      key: this.#state.key,
      quality: ['minor', 'harmonic', 'melodic', 'dorian'].includes(this.#state.mode) ? 'minor' : 'major',
      customChords: structuredClone(this.#state.progression)
    });
    this.set({ activeTab: 'baixo5' });
    return true;
  }

  subscribe(keys, listener) {
    const list = Array.isArray(keys) ? keys : [keys];
    list.forEach(k => {
      if (!this.#listeners.has(k)) this.#listeners.set(k, new Set());
      this.#listeners.get(k).add(listener);
    });
    return () => list.forEach(k => this.#listeners.get(k)?.delete(listener));
  }

  #emit(key) {
    const snapshot = this.getAll();
    this.#listeners.get(key)?.forEach(fn => fn(snapshot, key));
  }

  #persist() {
    if (!this.#storage) return;
    try {
      this.#storage.setItem(STORAGE_KEY, JSON.stringify({
        theme: this.#state.theme,
        globalVoice: this.#state.globalVoice,
        key: this.#state.key,
        mode: this.#state.mode,
        accidental: this.#state.accidental,
        bpm: this.#state.bpm,
        progression: this.#state.progression,
        manualMelody: this.#state.manualMelody,
        presets: this.#state.presets
      }));
    } catch {
      // Ignora erro de quota / modo privado
    }
  }
}

export const store = new Store(createInitialState());