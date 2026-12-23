export function bindTabs(store, { onLeaveComposition = () => {} } = {}) {
  const tabs = Array.from(document.querySelectorAll('.tab[data-tab]'));
  const sections = Array.from(document.querySelectorAll('main > section[id]'));
  const stepButtons = Array.from(document.querySelectorAll('[data-composition-step]'));
  const continueBtn = document.getElementById('continueToMelody');
  const backBtn = document.getElementById('backToHarmony');

  let compositionStage = 'harmonia';
  const cleanups = [];

  const sync = () => {
    const active = store.get('activeTab');
    tabs.forEach(btn => {
      const isAct = btn.dataset.tab === active;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    sections.forEach(sec => {
      const isCompositionStage = sec.id === 'harmonia' || sec.id === 'melodias';
      const isVisible = isCompositionStage
        ? active === 'harmonia' && sec.id === compositionStage
        : sec.id === active;
      sec.classList.toggle('hide', !isVisible);
    });
    stepButtons.forEach(button => {
      const isCurrent = button.dataset.compositionStep === compositionStage;
      button.classList.toggle('active', isCurrent);
      if (isCurrent) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  };

  const setCompositionStage = stage => {
    if (stage === 'harmonia') onLeaveComposition();
    compositionStage = stage;
    sync();
    document.getElementById(stage)?.querySelector('h2')?.focus({ preventScroll: true });
    document.getElementById(stage)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const listen = (el, type, fn) => {
    if (!el) return;
    el.addEventListener(type, fn);
    cleanups.push(() => el.removeEventListener(type, fn));
  };

  tabs.forEach(btn => listen(btn, 'click', () => store.set({ activeTab: btn.dataset.tab })));
  stepButtons.forEach(button => listen(button, 'click', () => setCompositionStage(button.dataset.compositionStep)));
  listen(continueBtn, 'click', () => setCompositionStage('melodias'));
  listen(backBtn, 'click', () => setCompositionStage('harmonia'));

  const unsub = store.subscribe('activeTab', state => {
    if (state.activeTab !== 'harmonia') onLeaveComposition();
    sync();
  });

  sync();

  return {
    destroy: () => {
      cleanups.forEach(fn => fn());
      unsub();
    }
  };
}