import { describe, it, expect, vi } from 'vitest';
import { Store, STORAGE_KEY, createInitialState } from '../src/core/state/store.js';
import { selectHarmonyContext, selectProgression } from '../src/core/state/selectors.js';
import { setHarmonyContext, updateProgression, sendProgressionToBass } from '../src/core/state/actions.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v))
  };
}

describe('state store', () => {
  it('isola referências de estado na leitura e escrita', () => {
    const s = new Store(createInitialState({}), { storage: createMemoryStorage() });
    const prog = [{ root: 0, quality: 'maj', name: 'C', degree: 'I' }];
    updateProgression(s, prog);

    prog[0].name = 'MUTATED';
    expect(selectProgression(s)[0].name).toBe('C');

    const read = selectProgression(s);
    read[0].name = 'MUTATED_AGAIN';
    expect(selectProgression(s)[0].name).toBe('C');
  });

  it('notifica assinantes apenas das chaves alteradas e permite cancelar assinatura', () => {
    const s = new Store(createInitialState({}), { storage: createMemoryStorage() });
    const onKey = vi.fn();
    const unsub = s.subscribe('key', onKey);

    setHarmonyContext(s, { key: 7 });
    expect(onKey).toHaveBeenCalledTimes(1);
    expect(selectHarmonyContext(s).key).toBe(7);

    unsub();
    setHarmonyContext(s, { key: 2 });
    expect(onKey).toHaveBeenCalledTimes(1);
  });

  it('persiste preferências, contexto musical, progressão e presets', () => {
    const storage = createMemoryStorage();
    const s = new Store(createInitialState({}), { storage });
    s.set({ theme: 'midnight', globalVoice: 'nylon', key: 5 });

    const saved = JSON.parse(storage.getItem(STORAGE_KEY));
    expect(saved).toEqual({
      theme: 'midnight',
      globalVoice: 'nylon',
      key: 5,
      mode: 'major',
      accidental: 'sharp',
      bpm: 100,
      progression: [],
      manualMelody: [],
      presets: []
    });
  });

  it('envia progressão para o treino de baixo e muda a aba ativa', () => {
    const s = new Store(createInitialState({}), { storage: createMemoryStorage() });
    expect(sendProgressionToBass(s)).toBe(false);

    updateProgression(s, [{ root: 9, quality: 'min', name: 'Am', degree: 'vi' }]);
    setHarmonyContext(s, { key: 9, mode: 'minor' });

    expect(sendProgressionToBass(s)).toBe(true);
    expect(s.get('activeTab')).toBe('baixo5');
    expect(s.get('bass').module).toBe('custom_progression');
    expect(s.get('bass').quality).toBe('minor');
    expect(s.get('bass').customChords).toHaveLength(1);
  });
});