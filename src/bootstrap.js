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
    await import('./main.js');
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
