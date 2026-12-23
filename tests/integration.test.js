// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Store, createInitialState } from '../src/core/state/store.js';
import { setHarmonyContext, updateProgression } from '../src/core/state/actions.js';
import { selectProgression, selectBassConfig } from '../src/core/state/selectors.js';
import { mountProgressionsView } from '../src/views/progressions-view.js';
import { mountChordsView } from '../src/views/chords-view.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v))
  };
}

function createStore() {
  return new Store(createInitialState({}), { storage: createMemoryStorage() });
}

function createProgressionsFixture() {
  const container = document.createElement('div');
  container.innerHTML = `
    <select id="preset">
      <option value="pop">Pop</option>
      <option value="classic">Clássica</option>
    </select>
    <button id="loadPreset" type="button"></button>
    <button id="clearProg" type="button"></button>
    <button id="sendProgToBass" type="button"></button>
    <div id="sequence"></div>
    <div id="progChords"></div>
    <p id="progStatus"></p>
  `;
  return container;
}

function createChordsFixture() {
  const container = document.createElement('div');
  container.innerHTML = `
    <select id="chRoot"></select>
    <select id="quality">
      <option value="maj">Maior</option>
      <option value="min">Menor</option>
      <option value="7">7</option>
    </select>
    <select id="inversion">
      <option value="0">0</option>
      <option value="1">1</option>
      <option value="2">2</option>
      <option value="3">3</option>
    </select>
    <select id="shapeProfile">
      <option value="traditional">Tradicional</option>
    </select>
    <select id="chInstrument">
      <option value="guitar">Violão</option>
      <option value="keyboard">Teclado</option>
    </select>
    <select id="arpeggioMode">
      <option value="heights">Alturas</option>
    </select>
    <div id="chordDisplay"></div>
    <div id="qualityInfo"></div>
    <div id="chordDiagram"></div>
    <button id="playChord" type="button"></button>
    <button id="arpeggio" type="button"></button>
  `;
  return container;
}

describe('integração entre módulos e ciclo de vida', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('envia progressão da view de progressões para o treino de baixo e bloqueia envio vazio', () => {
    const store = createStore();
    const container = createProgressionsFixture();
    const view = mountProgressionsView(container, { store });

    // Carrega o preset padrão automaticamente na montagem
    expect(selectProgression(store).length).toBe(4);

    // Limpa e tenta enviar vazia -> deve exibir aviso e não trocar de aba
    container.querySelector('#clearProg').click();
    expect(selectProgression(store)).toHaveLength(0);

    container.querySelector('#sendProgToBass').click();
    expect(store.get('activeTab')).not.toBe('baixo5');
    expect(container.querySelector('#progStatus').textContent).toContain('Adicione pelo menos um acorde');

    // Carrega preset e envia para o baixo -> atualiza módulo, acordes e aba
    container.querySelector('#loadPreset').click();
    container.querySelector('#sendProgToBass').click();

    expect(store.get('activeTab')).toBe('baixo5');
    expect(selectBassConfig(store).module).toBe('custom_progression');
    expect(selectBassConfig(store).customChords).toHaveLength(4);

    view.destroy();
  });

  it('re-mapeia os acordes da progressão preservando os graus ao mudar tom ou escala', () => {
    const store = createStore();
    const container = createProgressionsFixture();
    const view = mountProgressionsView(container, { store });

    // Progressão inicial em Dó maior: I (C), V (G), vi (Am), IV (F)
    const before = selectProgression(store);
    expect(before.map(c => c.degreeIndex)).toEqual([0, 4, 5, 3]);

    // Muda para Sol maior (key = 7)
    setHarmonyContext(store, { key: 7, mode: 'major' });
    const after = selectProgression(store);

    expect(after.map(c => c.degreeIndex)).toEqual([0, 4, 5, 3]);
    expect(after[0].root).toBe(7); // G

    view.destroy();
  });

  it('não duplica listeners ao desmontar e remontar a view de progressões', () => {
    const store = createStore();
    const container = createProgressionsFixture();

    const first = mountProgressionsView(container, { store });
    first.destroy();

    const second = mountProgressionsView(container, { store });
    const spy = vi.fn();
    store.subscribe('progression', spy);

    updateProgression(store, []);
    spy.mockClear();

    // Um único clique em "Carregar sugestão" deve disparar apenas 1 atualização
    container.querySelector('#loadPreset').click();
    expect(spy).toHaveBeenCalledTimes(1);

    second.destroy();
  });

  it('monta, desmonta e remonta chords-view preservando renderização sem erros', () => {
    const store = createStore();
    const container = createChordsFixture();

    const first = mountChordsView(container, { store });
    expect(container.querySelector('#chordDiagram').innerHTML).toContain('svg');
    first.destroy();

    const second = mountChordsView(container, { store });
    setHarmonyContext(store, { accidental: 'flat' });
    expect(container.querySelector('#chordDisplay').textContent.length).toBeGreaterThan(0);
    second.destroy();
  });
});