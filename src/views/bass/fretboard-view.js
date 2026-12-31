import { getBassStrings, MAX_BASS_FRET } from '../../generators/bass-gen.js';
import { getVisibleFretCount, getNoteLabel } from '../../domains/bass/bass-exercise.js';

export function createBassFretboardView(container, { onNoteClick } = {}) {
  const $ = sel => container.querySelector(sel);

  let lastPattern = null;
  let lastOptions = {};
  let currentOrientation = 'horizontal';

  function ensureOrientationControl() {
    let orientSel = $('#bassFretboardOrientation');
    if (!orientSel) {
      const board = $('#bassFretboard');
      const hint = $('#bassFretboardHint');
      const anchor = hint || board;
      if (anchor?.parentElement) {
        const wrap = document.createElement('div');
        wrap.className = 'bass-orient-bar';
        wrap.style.cssText = 'display:flex;align-items:center;gap:8px;margin:6px 0 8px;flex-wrap:wrap;';
        wrap.innerHTML = `
          <label for="bassFretboardOrientation" style="font-size:12px;font-weight:700;letter-spacing:.04em;opacity:.85;">ORIENTAÇÃO</label>
          <select id="bassFretboardOrientation" aria-label="Orientação do braço do baixo" style="font-size:13px;padding:4px 8px;">
            <option value="horizontal">Horizontal (padrão)</option>
            <option value="vertical">Vertical</option>
            <option value="lefty">Espelho canhoto</option>
          </select>`;
        anchor.insertAdjacentElement('beforebegin', wrap);
        orientSel = wrap.querySelector('#bassFretboardOrientation');
        orientSel.addEventListener('change', () => {
          currentOrientation = orientSel.value || 'horizontal';
          if (lastPattern) render(lastPattern, { ...lastOptions, orientation: currentOrientation });
        });
      }
    }
    return orientSel;
  }

  function highlight(events = []) {
    container.querySelectorAll('#bassFretboard .bass-dot.active').forEach(el => el.classList.remove('active'));
    const seen = new Set();
    events.forEach(ev => {
      const k = `${ev.string}:${ev.fret}`;
      if (seen.has(k)) return;
      seen.add(k);
      const dot = $(`#bassFretboard .bass-cell[data-string="${ev.string}"][data-fret="${ev.fret}"] .bass-dot`);
      if (dot) dot.classList.add('active');
    });
  }

  function render(pattern, { displayMode = 'notes', stringCount, orientation } = {}) {
    const board = $('#bassFretboard');
    if (!board || !pattern) return;

    const orientSel = ensureOrientationControl();
    if (orientation) {
      currentOrientation = orientation;
      if (orientSel) orientSel.value = orientation;
    } else if (orientSel) {
      currentOrientation = orientSel.value || 'horizontal';
    }

    lastPattern = pattern;
    lastOptions = { displayMode, stringCount };

    const strings = getBassStrings(stringCount || pattern.stringCount || 5);
    const labelList = strings.map(s => s.name).join(', ');
    const tuningLabel = strings.length === 4 ? 'E1–A1–D2–G2' : 'B0–E1–A1–D2–G2';

    const visibleFretCount = getVisibleFretCount(pattern, MAX_BASS_FRET, 5);
    const marks = new Set([3, 5, 7, 9, 12, MAX_BASS_FRET]);
    const eventsByPos = new Map();
    pattern.notes.forEach(ev => {
      const k = `${ev.string}:${ev.fret}`;
      if (!eventsByPos.has(k)) eventsByPos.set(k, []);
      eventsByPos.get(k).push(ev);
    });

    const isVertical = currentOrientation === 'vertical';
    const isLefty = currentOrientation === 'lefty';

    board.innerHTML = '';
    board.dataset.orientation = currentOrientation;
    board.style.setProperty('--visible-frets', String(visibleFretCount));
    board.style.gridTemplateColumns = '';
    board.setAttribute(
      'aria-label',
      `Braço do baixo (${currentOrientation}): cordas ${labelList}; corda solta e casas 1 a ${visibleFretCount}`
    );

    const hint = $('#bassFretboardHint');
    if (hint) {
      const orientText = isVertical ? ' · Vertical' : isLefty ? ' · Espelho canhoto' : '';
      hint.textContent = `Afinação ${tuningLabel}${orientText} · corda solta + casas 1 a ${visibleFretCount} · clique em qualquer nota para ouvir.`;
    }

    const createCell = (s, sNum, f, open = false) => {
      const cell = document.createElement('div');
      cell.className = `bass-cell${open ? ' open' : ''}`;
      cell.style.setProperty('--str-h', `${s.thick}px`);
      cell.dataset.string = String(sNum);
      cell.dataset.fret = String(f);

      const evs = eventsByPos.get(`${sNum}:${f}`) || [];
      if (evs.length) {
        const primary = evs[0];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `bass-dot ${primary.role} exercise-note${open ? ' open-string-note' : ''}`;
        btn.dataset.role = primary.role;
        btn.textContent = getNoteLabel(primary, displayMode);
        btn.setAttribute('aria-label', `${primary.noteName}, corda ${s.name}, casa ${f}`);
        btn.addEventListener('click', () => {
          onNoteClick?.({ midi: s.midi + f, string: sNum, fret: f });
          highlight([{ string: sNum, fret: f }]);
        });
        cell.append(btn);
      }
      return cell;
    };

    if (isVertical) {
      // Cordas em colunas (grave à esquerda -> aguda à direita) e trastes em linhas (0 em cima)
      const cols = strings.length;
      board.style.minWidth = `${46 + cols * 52}px`;
      board.style.gridTemplateColumns = `44px repeat(${cols}, minmax(44px, 1fr))`;

      const corner = document.createElement('div');
      corner.className = 'fret-head';
      corner.textContent = 'CASA';
      board.append(corner);

      for (let i = strings.length - 1; i >= 0; i--) {
        const lbl = document.createElement('div');
        lbl.className = 'fret-head';
        lbl.textContent = strings[i].name;
        board.append(lbl);
      }

      for (let f = 0; f <= visibleFretCount; f++) {
        const isOpen = f === 0;
        const h = document.createElement('div');
        h.className = `fret-head${isOpen ? ' open-string-head' : ''}${marks.has(f) ? ' marker' : ''}`;
        h.textContent = String(f);
        if (isOpen) h.setAttribute('aria-label', 'Corda solta');
        board.append(h);

        for (let i = strings.length - 1; i >= 0; i--) {
          board.append(createCell(strings[i], i + 1, f, isOpen));
        }
      }
      return;
    }

    // Horizontal (padrão) e Espelho canhoto
    board.style.minWidth = `${46 + 18 + visibleFretCount * 42 + 16}px`;
    const frets = isLefty
      ? Array.from({ length: visibleFretCount }, (_, i) => visibleFretCount - i).concat([0])
      : [0].concat(Array.from({ length: visibleFretCount }, (_, i) => i + 1));

    if (isLefty) {
      board.style.gridTemplateColumns = `repeat(${visibleFretCount}, minmax(38px, 1fr)) 36px 46px`;
    } else {
      board.style.gridTemplateColumns = `46px 36px repeat(${visibleFretCount}, minmax(38px, 1fr))`;
    }

    const head = document.createElement('div');
    head.className = 'fret-head';
    head.textContent = 'CORDA';

    const fretHeads = frets.map(f => {
      const h = document.createElement('div');
      h.className = `fret-head${f === 0 ? ' open-string-head' : ''}${marks.has(f) ? ' marker' : ''}`;
      if (f === 0) h.setAttribute('aria-label', 'Corda solta');
      h.textContent = String(f);
      return h;
    });

    if (isLefty) {
      fretHeads.forEach(h => board.append(h));
      board.append(head);
    } else {
      board.append(head);
      fretHeads.forEach(h => board.append(h));
    }

    strings.forEach((s, idx) => {
      const sNum = idx + 1;
      const lbl = document.createElement('div');
      lbl.className = 'string-name';
      lbl.textContent = s.name;

      const cells = frets.map(f => createCell(s, sNum, f, f === 0));

      if (isLefty) {
        cells.forEach(c => board.append(c));
        board.append(lbl);
      } else {
        board.append(lbl);
        cells.forEach(c => board.append(c));
      }
    });
  }

  return { render, highlight };
}