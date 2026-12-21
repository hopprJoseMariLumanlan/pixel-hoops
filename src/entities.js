import { CONFIG, levelConfig } from './config.js';

export function hoopGeometry(level) {
  const rimY = levelConfig(level).rimY;
  return {
    rimY,
    rimLeft: CONFIG.rimLeft,
    rimRight: CONFIG.rimRight,
    boardX: CONFIG.rimRight + 2,
    boardY: rimY - CONFIG.boardH,
    boardW: CONFIG.boardW,
    boardH: CONFIG.boardH,
  };
}

// Entity factories: one place defines what a player/defender/ball
// is. Adding a second player (2P mode) becomes createPlayer(2) with
// a different palette/spawn instead of copying object literals.
export function createPlayer(x = 40) {
  return { x, y: CONFIG.groundY - 20, vx: 0, vy: 0, w: 12, h: 20, onGround: true, facing: 1, anim: 0 };
}

export function createDefender(x = 130) {
  return { x, y: CONFIG.groundY - 20, vx: 1.4, vy: 0, w: 12, h: 20, onGround: true, dir: 1, jumpTimer: 90 };
}

export function createBall() {
  return {
    x: 0, y: 0, vx: 0, vy: 0, r: CONFIG.ballRadius,
    hasBall: true, scored: false, isThree: false,
    age: 0, blocked: false, groundFrames: 0, spin: 0,
  };
}
