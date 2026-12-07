import './styles.css';
import terrainUrl from '../.world/terrain.bin?url';
import layout from '../.world/layout.json';
import { loadSharedWorld } from './shared-world.js';

const loadingScreen = document.querySelector('#loading-screen');
const loadingStatus = document.querySelector('#loading-status');
const loadingTrack = document.querySelector('#loading-track');
const retry = document.querySelector('#loading-retry');
const app = document.querySelector('#app');

let english = false;
try { english = localStorage.getItem('rust-mesa-language') === 'en'; } catch { /* Use the default language. */ }
if (english) {
  document.documentElement.lang = 'en';
  loadingStatus.textContent = 'Loading game …';
  retry.textContent = 'Try again';
}
retry.addEventListener('click', () => location.reload());

let started = false;
async function loadGame() {
  if (started) return;
  started = true;
  clearTimeout(fallback);
  try {
    await loadSharedWorld(terrainUrl, layout);
    await import('./main.js');
    for (const button of document.querySelectorAll('#start-button, #split-screen-start, #load-button, #online-play')) {
      button.disabled = false;
    }
    app.inert = false;
    app.removeAttribute('aria-busy');
    loadingScreen.hidden = true;
  } catch (error) {
    console.error(error);
    app.removeAttribute('aria-busy');
    loadingTrack.hidden = true;
    loadingStatus.textContent = english ? 'The game could not load.' : 'Das Spiel konnte nicht geladen werden.';
    retry.hidden = false;
  }
}

// Let the loading screen paint before world generation begins.
const fallback = setTimeout(loadGame, 150);
requestAnimationFrame(() => requestAnimationFrame(loadGame));
