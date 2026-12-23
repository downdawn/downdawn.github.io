import { initIsland } from './island.js';
import { initOracle } from './oracle.js';
import { initPelicanGame } from './pelican.js';

const THEME_KEY = 'ever_dawn_theme_v1';

function initTheme() {
  const html = document.documentElement;
  const btn = document.getElementById('themeToggle');
  const iconEl = btn.querySelector('.theme-icon');
  const labelEl = btn.querySelector('.theme-label');

  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {}
  const initial = saved || 'dark';

  function apply(theme) {
    html.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      iconEl.textContent = '☀';
      labelEl.textContent = '海盐亮';
    } else {
      iconEl.textContent = '☾';
      labelEl.textContent = '深海暗';
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {}
  }

  apply(initial);

  btn.addEventListener('click', () => {
    const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    apply(next);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  const game = initPelicanGame();
  initIsland({
    onPelicanClick: () => game.focusAndReady()
  });
  initOracle();
});
