import './styles/tokens.css';
import './styles/base.css';
import './styles/modules/wheel.css';
import './styles/modules/diagrams.css';
import './styles/modules/melody.css';
import './styles/modules/bass-studio.css';
import { bootstrap } from './app/bootstrap.js';

document.addEventListener('DOMContentLoaded', () => {
  window.__harmoniaApp = bootstrap();

  if (import.meta.env.DEV) {
    const devToolPath = '/src/dev/viewport-switcher.js';
    import(/* @vite-ignore */ devToolPath)
      .then(mod => mod.mountViewportSwitcher?.())
      .catch(() => {
        // Silencioso se o arquivo local não existir
      });
  }
});