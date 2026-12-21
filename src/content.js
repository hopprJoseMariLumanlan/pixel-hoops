import { PAL } from './palette.js';

// Playable modes. `duration` is the clock length in seconds, or null
// for no clock. `winScore` is the score that ends the game, or null
// for no target score. `suddenDeath` ends the game on the first miss.
export const MODES = [
  { id: 'shootout',    name: 'Shootout',     duration: 60,  winScore: null, suddenDeath: false },
  { id: 'first-to-10', name: 'First to 10',  duration: null, winScore: 10,  suddenDeath: false },
  { id: 'sudden-death', name: 'Sudden Death', duration: 60,  winScore: null, suddenDeath: true },
  { id: 'endless',     name: 'Endless',      duration: null, winScore: null, suddenDeath: false },
];

// Player skins. Palette keys are the sprite letters used in
// PLAYER_SPRITE_MAP: K outline, S skin, J jersey, P shorts, W socks,
// E eyes. Colours are reused from PAL so skins stay on-palette.
export const SKINS = [
  { id: 'classic', name: 'Classic', palette: { K: PAL.black, S: PAL.skin, J: PAL.red,   P: PAL.blue,   W: PAL.white, E: PAL.black } },
  { id: 'emerald', name: 'Emerald', palette: { K: PAL.black, S: PAL.skin, J: PAL.green, P: PAL.yellow, W: PAL.white, E: PAL.black } },
  { id: 'sunset',  name: 'Sunset',  palette: { K: PAL.black, S: PAL.skin, J: PAL.court, P: PAL.pink,   W: PAL.yellow, E: PAL.black } },
  { id: 'royal',   name: 'Royal',   palette: { K: PAL.black, S: PAL.skin, J: PAL.sky,   P: PAL.yellow, W: PAL.white, E: PAL.black } },
];

export function getMode(id) {
  return MODES.find((mode) => mode.id === id) || MODES.find((mode) => mode.id === 'shootout') || MODES[0];
}

export function getSkin(id) {
  return SKINS.find((skin) => skin.id === id) || SKINS[0];
}
