const VALID_THEMES = ['studio-dark', 'studio-light', 'midnight', 'high-contrast'];

export function applyTheme(theme, selectEl = document.getElementById('themeSelect')) {
  const valid = VALID_THEMES.includes(theme) ? theme : 'studio-dark';
  const isLight = valid === 'studio-light';

  document.body.dataset.theme = isLight ? 'light' : 'dark';
  document.body.dataset.visualTheme = valid;
  document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';

  if (selectEl && selectEl.value !== valid) {
    selectEl.value = valid;
  }

  return valid;
}

export function bindTheme(store) {
  const selectEl = document.getElementById('themeSelect');
  applyTheme(store.get('theme'), selectEl);

  const onChange = e => store.set({ theme: e.target.value });
  selectEl?.addEventListener('change', onChange);

  const unsub = store.subscribe('theme', state => applyTheme(state.theme, selectEl));

  return {
    destroy: () => {
      selectEl?.removeEventListener('change', onChange);
      unsub();
    }
  };
}