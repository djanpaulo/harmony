/**
 * Controle reutilizável de tela cheia para diagramas (braço, tablatura e piano roll).
 * Usa Fullscreen API quando disponível e faz fallback para overlay CSS (ideal para iPad/iOS Safari).
 */
export function attachFullscreenToggle(targetEl, {
  label = 'Tela cheia',
  exitLabel = 'Sair da tela cheia',
  onToggle = null
} = {}) {
  if (!targetEl) return { destroy: () => {}, isFullscreen: () => false };

  let active = false;
  let usingNative = false;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fs-toggle-btn';
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.textContent = '⛶';

  const host = targetEl.parentElement || targetEl;
  host.classList.add('fs-target-wrap');
  targetEl.classList.add('fs-target');
  targetEl.append(btn);

  function syncUi(isOn) {
    active = isOn;
    targetEl.classList.toggle('is-fullscreen-overlay', isOn);
    document.body.classList.toggle('has-fs-overlay', isOn);
    btn.setAttribute('aria-pressed', String(isOn));
    btn.setAttribute('aria-label', isOn ? exitLabel : label);
    btn.title = isOn ? exitLabel : label;
    btn.textContent = isOn ? '✕' : '⛶';
    if (typeof onToggle === 'function') {
      requestAnimationFrame(() => onToggle(isOn));
    }
  }

  async function enter() {
    syncUi(true);
    if (typeof targetEl.requestFullscreen === 'function') {
      try {
        await targetEl.requestFullscreen();
        usingNative = true;
      } catch {
        // Fallback CSS já está ativo
        usingNative = false;
      }
    }
  }

  async function exit() {
    if (usingNative && document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignora erro ao sair
      }
    }
    usingNative = false;
    syncUi(false);
  }

  const handleClick = () => {
    if (active) exit();
    else enter();
  };

  const handleKeydown = e => {
    if (e.key === 'Escape' && active) exit();
  };

  const handleNativeChange = () => {
    if (usingNative && !document.fullscreenElement) {
      usingNative = false;
      syncUi(false);
    }
  };

  btn.addEventListener('click', handleClick);
  document.addEventListener('keydown', handleKeydown);
  document.addEventListener('fullscreenchange', handleNativeChange);

  return {
    isFullscreen: () => active,
    exit,
    destroy: () => {
      if (active) exit();
      btn.removeEventListener('click', handleClick);
      document.removeEventListener('keydown', handleKeydown);
      document.removeEventListener('fullscreenchange', handleNativeChange);
      btn.remove();
      targetEl.classList.remove('fs-target', 'is-fullscreen-overlay');
    }
  };
}