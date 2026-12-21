import { audioEngine } from '../core/audio/engine.js';
import { playKeyboardNote } from '../core/audio/synths.js';
import { getScaleNotes, noteName } from '../core/music-theory.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CENTER = 260;

function createSvgElement(tag, className, attrs = {}) {
  const element = document.createElementNS(SVG_NS, tag);
  if (className) element.setAttribute('class', className);
  Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, String(value)));
  return element;
}

function sectorPath(outerRadius, innerRadius, startAngle, endAngle) {
  const point = (radius, angle) => [
    CENTER + radius * Math.cos(angle),
    CENTER + radius * Math.sin(angle)
  ];
  const [x1, y1] = point(outerRadius, startAngle);
  const [x2, y2] = point(outerRadius, endAngle);
  const [x3, y3] = point(innerRadius, endAngle);
  const [x4, y4] = point(innerRadius, startAngle);

  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${outerRadius} ${outerRadius} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${innerRadius} ${innerRadius} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
}

export function renderTonalWheel(container, {
  rootPc,
  mode,
  accidental,
  voice,
  octave,
  melodyMidis = [],
  onSelectNote
} = {}) {
  if (!container) return;

  const root = ((Number(rootPc) % 12) + 12) % 12;
  const scalePcs = new Set(getScaleNotes(root, mode).map(note => note.pc));
  const melodyPcs = new Set(melodyMidis.map(midi => ((midi % 12) + 12) % 12));
  const svg = createSvgElement('svg', 'tonal-wheel-svg', {
    viewBox: '0 0 520 520',
    role: 'group',
    'aria-label': `Roda tonal de ${noteName(root, accidental)} ${mode}`
  });

  for (let step = 0; step < 12; step++) {
    const pitch = (root + step) % 12;
    const inScale = scalePcs.has(pitch);
    const isRoot = pitch === root;
    const inMelody = melodyPcs.has(pitch);
    const startAngle = (-105 + step * 30) * Math.PI / 180;
    const endAngle = startAngle + 30 * Math.PI / 180;
    const midAngle = (startAngle + endAngle) / 2;
    const classes = [
      'tonal-wheel-segment',
      inScale ? 'in-scale' : '',
      isRoot ? 'root' : '',
      inMelody ? 'in-melody' : ''
    ].filter(Boolean).join(' ');
    const path = createSvgElement('path', classes, {
      d: sectorPath(224, 132, startAngle, endAngle),
      role: 'button',
      tabindex: '0',
      'data-pc': pitch,
      'aria-label': `${noteName(pitch, accidental)}${inScale ? ', nota da escala' : ', nota cromática'}`
    });
    const midi = Number(octave) * 12 + pitch;

    const selectNote = async () => {
      await audioEngine.ensure();
      playKeyboardNote(midi, { duration: 0.55, voice });
      onSelectNote?.({ midi, pitchClass: pitch });
    };

    path.addEventListener('click', selectNote);
    path.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        selectNote();
      }
    });
    svg.append(path);

    const labelRadius = 177;
    const label = createSvgElement('text', `tonal-wheel-label${isRoot ? ' root-label' : ''}`, {
      x: CENTER + labelRadius * Math.cos(midAngle),
      y: CENTER + labelRadius * Math.sin(midAngle),
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
      'pointer-events': 'none'
    });
    label.textContent = noteName(pitch, accidental);
    svg.append(label);
  }

  svg.append(createSvgElement('circle', 'tonal-wheel-center', {
    cx: CENTER,
    cy: CENTER,
    r: 96
  }));
  const rootLabel = createSvgElement('text', 'tonal-wheel-root', {
    x: CENTER,
    y: CENTER - 8,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
    'pointer-events': 'none'
  });
  rootLabel.textContent = noteName(root, accidental);
  svg.append(rootLabel);

  const modeLabel = createSvgElement('text', 'tonal-wheel-mode', {
    x: CENTER,
    y: CENTER + 28,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
    'pointer-events': 'none'
  });
  modeLabel.textContent = mode;
  svg.append(modeLabel);
  container.replaceChildren(svg);
}
