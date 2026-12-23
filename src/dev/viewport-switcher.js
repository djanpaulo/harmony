const PRESETS = [
  { id: 'mobile', label: 'Celular', width: 390, height: 844 },
  { id: 'ipad',   label: 'iPad',    width: 768, height: 1024 },
  { id: 'pc',     label: 'PC',      width: null, height: null }
];

export function mountViewportSwitcher() {
  // Evita loop infinito quando a própria página é carregada dentro do iframe
  if (window.self !== window.top) return;
  if (document.getElementById('dev-viewport-bar')) return;

  let activePreset = PRESETS[2]; // PC
  let orientation = 'portrait';  // 'portrait' | 'landscape'
  let overlay = null;
  let frame = null;

  const bar = document.createElement('div');
  bar.id = 'dev-viewport-bar';
  Object.assign(bar.style, {
    position: 'fixed',
    bottom: '12px',
    right: '12px',
    zIndex: '99999',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px',
    borderRadius: '999px',
    background: 'rgba(18, 19, 24, 0.92)',
    border: '1px solid rgba(0, 245, 255, 0.35)',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
    backdropFilter: 'blur(8px)',
    fontFamily: 'system-ui, sans-serif'
  });

  const badge = document.createElement('span');
  Object.assign(badge.style, {
    fontSize: '11px',
    fontWeight: '600',
    color: '#94A3B8',
    padding: '0 6px',
    display: 'none',
    fontVariantNumeric: 'tabular-nums'
  });

  const rotateBtn = document.createElement('button');
  rotateBtn.type = 'button';
  rotateBtn.title = 'Alternar orientação (Vertical / Horizontal)';
  Object.assign(rotateBtn.style, {
    border: '1px solid rgba(0, 245, 255, 0.35)',
    borderRadius: '999px',
    padding: '6px 10px',
    fontSize: '12px',
    fontWeight: '700',
    cursor: 'pointer',
    color: '#00F5FF',
    background: 'transparent',
    display: 'none'
  });

  function applyDimensions() {
    bar.querySelectorAll('button[data-preset]').forEach(btn => {
      const active = btn.dataset.preset === activePreset.id;
      btn.style.background = active ? '#00F5FF' : 'transparent';
      btn.style.color = active ? '#121318' : '#E2E8F0';
    });

    if (activePreset.id === 'pc') {
      overlay?.remove();
      overlay = null;
      frame = null;
      rotateBtn.style.display = 'none';
      badge.style.display = 'none';
      document.body.style.overflow = '';
      return;
    }

    if (!overlay) {
      overlay = document.createElement('div');
      Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        zIndex: '99998',
        background: '#0b0d12',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        boxSizing: 'border-box'
      });

      frame = document.createElement('iframe');
      frame.src = window.location.href;
      Object.assign(frame.style, {
        border: '2px solid rgba(0, 245, 255, 0.45)',
        borderRadius: '18px',
        background: '#121318',
        boxShadow: '0 20px 60px rgba(0, 0, 0, 0.7)',
        transition: 'width 0.2s ease, height 0.2s ease',
        maxWidth: '100%',
        maxHeight: 'calc(100vh - 76px)'
      });

      overlay.append(frame);
      document.body.append(overlay);
      document.body.style.overflow = 'hidden';
    }

    const isLandscape = orientation === 'landscape';
    const w = isLandscape ? activePreset.height : activePreset.width;
    const h = isLandscape ? activePreset.width : activePreset.height;

    frame.style.width = `${w}px`;
    frame.style.height = `${h}px`;

    rotateBtn.style.display = 'inline-flex';
    rotateBtn.textContent = isLandscape ? '↔ Horizontal' : '↕ Vertical';
    badge.style.display = 'inline';
    badge.textContent = `${w}×${h}`;
  }

  rotateBtn.addEventListener('click', () => {
    orientation = orientation === 'portrait' ? 'landscape' : 'portrait';
    applyDimensions();
  });

  PRESETS.forEach(preset => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.preset = preset.id;
    btn.textContent = preset.label;
    Object.assign(btn.style, {
      border: 'none',
      borderRadius: '999px',
      padding: '6px 12px',
      fontSize: '12px',
      fontWeight: '700',
      cursor: 'pointer',
      color: preset.id === 'pc' ? '#121318' : '#E2E8F0',
      background: preset.id === 'pc' ? '#00F5FF' : 'transparent'
    });

    btn.addEventListener('click', () => {
      activePreset = preset;
      applyDimensions();
    });
    bar.append(btn);
  });

  bar.append(rotateBtn, badge);
  document.body.append(bar);
}