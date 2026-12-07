import './styles.css';
import terrainUrl from '../.world/terrain.bin?url';
import layout from '../.world/layout.json';
import { loadSharedWorld } from './shared-world.js';

async function startGame() {
  await loadSharedWorld(terrainUrl, layout);
  await import('./main.js');
  for (const button of document.querySelectorAll('#start-button, #split-screen-start, #load-button, #online-play')) {
    button.disabled = false;
  }
}

startGame().catch(error => {
  console.error(error);
  document.querySelector('#app').replaceChildren(
    'The game world could not load. Reload the page to try again.',
  );
});
