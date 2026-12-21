import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { Renderer } from './render.js';
import { createSpriteAssets } from './sprites.js';
import { getMode, getSkin } from './content.js';

// Wiring only: construct the modules, connect them, run the fixed-
// timestep loop. No game logic lives here.
const sfx = new AudioEngine();
const input = new Input({ left: 'arrowleft', right: 'arrowright', jump: 'arrowup', shoot: 'x' }); // P1
const input2 = new Input({ left: 'a', right: 'd', jump: 'w', shoot: 'k' }); // P2
input.attach(window);
input2.attach(window);

const params = new URLSearchParams(window.location.search);
const mode = getMode(params.get('mode'));
const skin = getSkin(params.get('skin'));

const game = new Game({ input, sfx, input2, mode: mode.id, skin: skin.id });
input.onAction = (action) => game.handleAction(action);
// P2 only contributes its own shoot key ('k'); jump is polled via
// consumeJumpEdge() in Game.update(). Routing global actions
// (Enter/Space/P/M) through both instances would toggle pause/mute
// twice and double-fire start/jump, so they stay with P1 only.
input2.onAction = (action) => { if (action === 'shoot') game.handleAction(action); };

const renderer = new Renderer(document.getElementById('game'), createSpriteAssets(skin.palette));

// Touch controls (P1 only)
input.bindHold(document.getElementById('btnLeft'), 'left');
input.bindHold(document.getElementById('btnRight'), 'right');
document.getElementById('btnJump').addEventListener('click', () => {
  sfx.ensure();
  if (game.state === 'playing') game.doJump(0);
  else if (game.state === 'title' || game.state === 'gameover') game.startGame();
});
document.getElementById('btnShoot').addEventListener('click', () => {
  sfx.ensure();
  if (game.state === 'playing') game.doShoot();
});
document.getElementById('btnStart').addEventListener('click', () => {
  sfx.ensure();
  if (game.state === 'paused') game.state = 'playing';
  else if (game.state !== 'playing') game.startGame();
});

// Fixed 60 Hz simulation, decoupled from display refresh rate.
let last = performance.now();
let acc = 0;
function loop(now) {
  const dt = Math.min(33, now - last);
  last = now;
  acc += dt;
  while (acc >= 16.67) {
    game.update();
    acc -= 16.67;
    if (game.state !== 'playing' && acc > 33) acc = 0;
  }
  renderer.draw(game);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
