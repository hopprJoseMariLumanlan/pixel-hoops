import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { Game } from '../src/game.js';

// Minimal stand-ins: Game only needs input getters + an sfx surface.
function fakeInput() {
  return {
    left: false, right: false, moveDir: 0,
    consumeJumpEdge: () => false,
  };
}
function fakeSfx() {
  return {
    muted: false, ensure() {}, start() {}, jump() {}, shoot() {},
    bounce() {}, board() {}, score() {}, three() {}, buzzer() {}, block() {},
  };
}

function playShot(game, px, moveDir = 0) {
  game.startGame();
  game.player.x = px;
  game.player.y = CONFIG.groundY - 20;
  game.player.vx = 0; game.player.vy = 0;
  game.player.facing = 1;
  game.input.moveDir = moveDir;
  game.attachBall();
  game.doShoot();
  for (let i = 0; i < 200 && !game.ball.hasBall; i++) game.update();
}

test('standing shot from the arc scores 3 and retrieves the ball', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx() });
  playShot(game, 40);
  assert.equal(game.makes, 1);
  assert.equal(game.score, 3, 'px=40 is beyond the 3-point line');
  assert.equal(game.ball.hasBall, true);
});

test('streak survives a make and resets on a miss', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx() });
  playShot(game, 40);
  assert.equal(game.streak, 1);
  playShot(game, 40, 1); // moving shot misses
  assert.equal(game.makes, 0);
  assert.equal(game.streak, 0);
});

test('level-up is deferred until the ball is back in hand', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx() });
  game.startGame();
  game.score = 9;
  game.player.x = 40; game.player.y = CONFIG.groundY - 20;
  game.attachBall();
  game.doShoot();
  for (let i = 0; i < 60; i++) game.update();
  assert.equal(game.level, 1, 'hoop must not move mid-flight');
  for (let i = 0; i < 200 && !game.ball.hasBall; i++) game.update();
  assert.equal(game.level, 2);
});

test('actions are state-aware: shoot is ignored on the title screen', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx() });
  assert.equal(game.state, 'title');
  game.handleAction('shoot');
  assert.equal(game.shots, 0);
  game.handleAction('start');
  assert.equal(game.state, 'playing');
  game.handleAction('pause');
  assert.equal(game.state, 'paused');
  game.handleAction('pause');
  assert.equal(game.state, 'playing');
});

test('timer expiry ends the game and records a new best', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx() });
  game.startGame();
  game.score = 10;
  game.timer = 0.01;
  game.update();
  assert.equal(game.state, 'gameover');
  assert.equal(game.newRecord, true);
  assert.equal(game.best, 10);
});
