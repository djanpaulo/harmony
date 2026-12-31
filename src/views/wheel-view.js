import { store as defaultStore } from '../core/store.js';
import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import { setHarmonyContext, setActiveTab } from '../core/state/actions.js';
import { selectHarmonyContext, selectPreferences } from '../core/state/selectors.js';
import {
  CIRCLE_OF_FIFTHS,
  RELATIVE_MINORS,
  CHORD_QUALITIES,
  getScaleNotes,
  getDiatonicChords,
  getChordPcs,
  classifyHarmonicFunction,
  noteName,
  pc
} from '../core/music-theory.js';

function wheelSectorPath(rOuter, rInner, a0, a1) {
  const cx = 260;
  const cy = 260;
  const pt = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x1, y1] = pt(rOuter, a0);
  const [x2, y2] = pt(rOuter, a1);
  const [x3, y3] = pt(rInner, a1);
  const [x4, y4] = pt(rInner, a0);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOuter} ${rOuter} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rInner} ${rInner} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
}

export function mountWheelView(container, { store = defaultStore } = {}) {
  const $ = sel => container.querySelector(sel);

  const nodesGroup = $('#wheelNodes');
  const rootText = $('#wheelRoot');
  const accSel = $('#wheelAccidental');
  const scaleSel = $('#scale');
  const bpmInput = $('#bpm');
  const keyTitle = $('#keyTitle');
  const scaleNotesEl = $('#scaleNotes');
  const diatonicEl = $('#diatonic');
  const relativeEl = $('#relative');
  const playWheelRootBtn = $('#playWheelRoot');
  const playScaleBtn = $('#playScale');
  const playScaleDownBtn = $('#playScaleDown');

  // Navegação contextual a partir do Círculo de Quintas (EX-10)
  let navBar = $('#wheelNavBar');
  let wheelToChordsBtn = $('#wheelToChords');
  let wheelToScalesBtn = $('#wheelToScales');
  let wheelToBassBtn = $('#wheelToBass');
  if (!navBar && diatonicEl?.parentElement) {
    navBar = document.createElement('div');
    navBar.id = 'wheelNavBar';
    navBar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px;';

    wheelToChordsBtn = document.createElement('button');
    wheelToChordsBtn.id = 'wheelToChords';
    wheelToChordsBtn.type = 'button';
    wheelToChordsBtn.textContent = '↗ Ver acordes';

    wheelToScalesBtn = document.createElement('button');
    wheelToScalesBtn.id = 'wheelToScales';
    wheelToScalesBtn.type = 'button';
    wheelToScalesBtn.textContent = '↗ Ver escalas';

    wheelToBassBtn = document.createElement('button');
    wheelToBassBtn.id = 'wheelToBass';
    wheelToBassBtn.type = 'button';
    wheelToBassBtn.textContent = '↗ Praticar no Baixo';

    navBar.append(wheelToChordsBtn, wheelToScalesBtn, wheelToBassBtn);
    diatonicEl.insertAdjacentElement('afterend', navBar);
  }

  let pitchNodes = [];
  let playTimers = [];

  function clearTimers() {
    playTimers.forEach(clearTimeout);
    playTimers = [];
  }

  function activeRing(mode) {
    return ['minor', 'harmonic', 'melodic', 'dorian', 'pentMinor', 'blues'].includes(mode)
      ? 'minor'
      : 'major';
  }

  function setWheelHighlight(pitches = []) {
    const active = new Set(pitches.map(n => ((n % 12) + 12) % 12));
    const ring = activeRing(selectHarmonyContext(store).mode);
    pitchNodes.forEach(({ el, pitch, ring: nr }) => {
      el.classList.toggle('playing', nr === ring && active.has(pitch));
    });
  }

  function highlightChip(pitches = []) {
    if (!scaleNotesEl) return;
    const active = new Set(pitches.map(n => ((n % 12) + 12) % 12));
    scaleNotesEl.querySelectorAll('.note[data-pc]').forEach(el => {
      el.classList.toggle('playing', active.has(Number(el.dataset.pc)));
    });
  }

  async function playSelectionRoot(pitch) {
    await audioEngine.ensure();
    clearTimers();
    const { globalVoice: voice } = selectPreferences(store);
    playKeyboardNote(60 + pitch, { duration: 0.85, voice });
    setWheelHighlight([pitch]);
    playTimers.push(setTimeout(() => setWheelHighlight([]), 900));
  }

  async function playScale(descending = false) {
    await audioEngine.ensure();
    clearTimers();

    const harmony = selectHarmonyContext(store);
    const { globalVoice: voice } = selectPreferences(store);
    const notes = getScaleNotes(harmony.key, harmony.mode).map(n => n.pc);
    const seq = descending ? notes.slice().reverse() : notes;
    const stepMs = (60 / Math.max(40, Math.min(240, Number(harmony.bpm) || 100))) * 0.85 * 1000;

    seq.forEach((p, idx) => {
      const id = setTimeout(() => {
        playKeyboardNote(60 + p, { duration: stepMs / 1000, voice });
        setWheelHighlight([p]);
        highlightChip([p]);
      }, idx * stepMs);
      playTimers.push(id);
    });

    playTimers.push(
      setTimeout(() => {
        setWheelHighlight([]);
        highlightChip([]);
      }, seq.length * stepMs + 100)
    );
  }

  function renderWheel() {
    if (!nodesGroup) return;
    const harmony = selectHarmonyContext(store);
    const ringSelected = activeRing(harmony.mode);

    nodesGroup.innerHTML = '';
    pitchNodes = [];

    for (let i = 0; i < 12; i++) {
      const a0 = (-105 + i * 30) * Math.PI / 180;
      const a1 = (-105 + (i + 1) * 30) * Math.PI / 180;
      const am = (a0 + a1) / 2;

      const addSector = (ring, pitch, outer, inner, label, cls, onSelect) => {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', wheelSectorPath(outer, inner, a0, a1));
        path.setAttribute('class', `${cls}${harmony.key === pitch && ringSelected === ring ? ' sel' : ''}`);
        path.setAttribute('role', 'button');
        path.setAttribute('tabindex', '0');
        path.addEventListener('click', onSelect);
        path.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        });
        nodesGroup.append(path);
        pitchNodes.push({ el: path, pitch, ring });

        const r = (outer + inner) / 2;
        const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        t.setAttribute('x', 260 + r * Math.cos(am));
        t.setAttribute('y', 260 + r * Math.sin(am));
        t.setAttribute('class', ring === 'major' ? 'major-txt' : 'minor-txt');
        t.textContent = label;
        nodesGroup.append(t);
      };

      const majPitch = CIRCLE_OF_FIFTHS[i];
      const minPitch = RELATIVE_MINORS[i];

      addSector('major', majPitch, 226, 151, noteName(majPitch, harmony.accidental), 'major', () => {
        setHarmonyContext(store, { key: majPitch, mode: 'major' });
        playSelectionRoot(majPitch);
      });

      addSector('minor', minPitch, 151, 88, `${noteName(minPitch, harmony.accidental)}m`, 'minor', () => {
        setHarmonyContext(store, { key: minPitch, mode: 'minor' });
        playSelectionRoot(minPitch);
      });
    }

    if (rootText) rootText.textContent = noteName(harmony.key, harmony.accidental);
  }

  function renderDetails() {
    const harmony = selectHarmonyContext(store);
    if (scaleSel && scaleSel.value !== harmony.mode) scaleSel.value = harmony.mode;
    if (accSel && accSel.value !== harmony.accidental) accSel.value = harmony.accidental;
    if (bpmInput && Number(bpmInput.value) !== harmony.bpm) bpmInput.value = String(harmony.bpm);

    const modeLabel = scaleSel?.selectedOptions[0]?.textContent || harmony.mode;
    if (keyTitle) keyTitle.textContent = `${noteName(harmony.key, harmony.accidental)} · ${modeLabel}`;

    if (scaleNotesEl) {
      scaleNotesEl.innerHTML = getScaleNotes(harmony.key, harmony.mode)
        .map(n => `<span class="note" data-pc="${n.pc}">${noteName(n.pc, harmony.accidental)} <small>${n.degree}º</small></span>`)
        .join('');
    }

    if (relativeEl) {
      const rel = harmony.mode === 'minor'
        ? noteName(pc(harmony.key, 3), harmony.accidental)
        : `${noteName(pc(harmony.key, 9), harmony.accidental)}m`;
      relativeEl.textContent = `Tonalidade relativa: ${rel}`;
    }

    if (diatonicEl) {
      const chords = getDiatonicChords(harmony.key, harmony.mode, harmony.accidental);
      diatonicEl.innerHTML = chords
        .map((c, i) => {
          const fn = classifyHarmonicFunction({ ...c, degreeIndex: i }, harmony.key, harmony.mode);
          return `
          <div class="chord" data-i="${i}" role="button" tabindex="0" title="Função tonal: ${fn.label}">
            <b>${c.name}</b>
            <small>${c.degree} · <strong>${fn.code}</strong> · ${CHORD_QUALITIES[c.quality]?.label || c.quality}</small>
          </div>`;
        })
        .join('');

      diatonicEl.querySelectorAll('.chord').forEach((el, i) => {
        const play = async () => {
          await audioEngine.ensure();
          const pcs = getChordPcs(chords[i].root, chords[i].quality);
          const { globalVoice: voice } = selectPreferences(store);
          pcs.forEach(p => playKeyboardNote(60 + p, { duration: 0.8, voice }));
          setWheelHighlight(pcs);
          playTimers.push(setTimeout(() => setWheelHighlight([]), 850));
        };
        el.addEventListener('click', play);
        el.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            play();
          }
        });
      });
    }
  }

  function render() {
    renderWheel();
    renderDetails();
  }

  // Bindings
  const handleAccChange = e => setHarmonyContext(store, { accidental: e.target.value });
  const handleScaleChange = e => setHarmonyContext(store, { mode: e.target.value });
  const handleBpmChange = e => {
    const bpm = Math.max(40, Math.min(240, Number(e.target.value) || 100));
    setHarmonyContext(store, { bpm });
  };
  const handlePlayRoot = () => playSelectionRoot(selectHarmonyContext(store).key);
  const handlePlayScale = () => playScale(false);
  const handlePlayScaleDown = () => playScale(true);
  const handleToChords = () => setActiveTab(store, 'acordes');
  const handleToScales = () => setActiveTab(store, 'escalas-instrumentos');
  const handleToBass = () => setActiveTab(store, 'baixo5');

  accSel?.addEventListener('change', handleAccChange);
  scaleSel?.addEventListener('change', handleScaleChange);
  bpmInput?.addEventListener('change', handleBpmChange);
  playWheelRootBtn?.addEventListener('click', handlePlayRoot);
  playScaleBtn?.addEventListener('click', handlePlayScale);
  playScaleDownBtn?.addEventListener('click', handlePlayScaleDown);
  wheelToChordsBtn?.addEventListener('click', handleToChords);
  wheelToScalesBtn?.addEventListener('click', handleToScales);
  wheelToBassBtn?.addEventListener('click', handleToBass);

  const unsub = store.subscribe(['key', 'mode', 'accidental', 'bpm'], render);
  render();

  return {
    destroy: () => {
      clearTimers();
      unsub();
      accSel?.removeEventListener('change', handleAccChange);
      scaleSel?.removeEventListener('change', handleScaleChange);
      bpmInput?.removeEventListener('change', handleBpmChange);
      playWheelRootBtn?.removeEventListener('click', handlePlayRoot);
      playScaleBtn?.removeEventListener('click', handlePlayScale);
      playScaleDownBtn?.removeEventListener('click', handlePlayScaleDown);
      wheelToChordsBtn?.removeEventListener('click', handleToChords);
      wheelToScalesBtn?.removeEventListener('click', handleToScales);
      wheelToBassBtn?.removeEventListener('click', handleToBass);
    }
  };
}