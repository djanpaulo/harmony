import { getBassStrings, MAX_BASS_FRET } from '../../generators/bass-gen.js';
import { getVisibleFretCount, getNoteLabel } from '../../domains/bass/bass-exercise.js';

export function createBassFretboardView(container, { onNoteClick } = {}) {
  const $ = sel => container.querySelector(sel);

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

  function render(pattern, { displayMode = 'notes', stringCount } = {}) {
    const board = $('#bassFretboard');
    if (!board || !pattern) return;

    const strings = getBassStrings(stringCount || pattern.stringCount || 5);
    const labelList = strings.map(s => s.name).join(', ');
    const tuningLabel = strings.length === 4 ? 'E1–A1–D2–G2' : 'B0–E1–A1–D2–G2';

    board.innerHTML = '';
    const visibleFretCount = getVisibleFretCount(pattern, MAX_BASS_FRET, 5);
    board.style.setProperty('--visible-frets', String(visibleFretCount));
    board.style.minWidth = `${46 + 18 + visibleFretCount * 42 + 16}px`;
    board.setAttribute('aria-label', `Braço do baixo: cordas ${labelList}; corda solta e casas 1 a ${visibleFretCount}`);

    const hint = $('#bassFretboardHint');
    if (hint) {
      hint.textContent = `Afinação ${tuningLabel} · corda solta + casas 1 a ${visibleFretCount} · clique em qualquer nota para ouvir.`;
    }

    const head = document.createElement('div');
    head.className = 'fret-head';
    head.textContent = 'CORDA';
    board.append(head);

    const openHead = document.createElement('div');
    openHead.className = 'fret-head open-string-head';
    openHead.setAttribute('aria-label', 'Corda solta');
    openHead.textContent = '0';
    board.append(openHead);

    const marks = new Set([3, 5, 7, 9, 12, MAX_BASS_FRET]);
    for (let f = 1; f <= visibleFretCount; f++) {
      const h = document.createElement('div');
      h.className = 'fret-head' + (marks.has(f) ? ' marker' : '');
      h.textContent = String(f);
      board.append(h);
    }

    const eventsByPos = new Map();
    pattern.notes.forEach(ev => {
      const k = `${ev.string}:${ev.fret}`;
      if (!eventsByPos.has(k)) eventsByPos.set(k, []);
      eventsByPos.get(k).push(ev);
    });

    strings.forEach((s, idx) => {
      const sNum = idx + 1;
      const lbl = document.createElement('div');
      lbl.className = 'string-name';
      lbl.textContent = s.name;
      board.append(lbl);

      const renderCell = (f, open = false) => {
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
        board.append(cell);
      };

      renderCell(0, true);
      for (let f = 1; f <= visibleFretCount; f++) renderCell(f);
    });
  }

  return { render, highlight };
}