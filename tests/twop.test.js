import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { Game } from '../src/game.js';
import { Input } from '../src/input.js';

// Minimal stand-ins: Game only needs input getters + an sfx surface.
// _jumpQueued lets a test simulate a fresh jump-key edge.
function fakeInput() {
  return {
    left: false, right: false, moveDir: 0,
    _jumpQueued: false,
    consumeJumpEdge() { const v = this._jumpQueued; this._jumpQueued = false; return v; },
  };
}
function fakeSfx() {
  return {
    muted: false, ensure() {}, start() {}, jump() {}, shoot() {},
    bounce() {}, board() {}, score() {}, three() {}, buzzer() {}, block() {},
  };
}

function twoPlayerGame() {
  return new Game({ input: fakeInput(), sfx: fakeSfx(), input2: fakeInput() });
}

function playShot(game, shooterIndex, px, moveDir = 0) {
  game.startGame();
  game.owner = shooterIndex;
  const shooter = game.players[shooterIndex];
  shooter.x = px;
  shooter.y = CONFIG.groundY - 20;
  shooter.vx = 0; shooter.vy = 0;
  shooter.facing = 1;
  game._inputFor(shooterIndex).moveDir = moveDir;
  game.attachBall();
  game.doShoot();
  for (let i = 0; i < 200 && !game.ball.hasBall; i++) game.update();
}

test('2P setup: two players, separate scores, owner 0, no defender', () => {
  const game = twoPlayerGame();
  assert.equal(game.twoPlayer, true);
  assert.equal(game.players.length, 2);
  assert.equal(game.players[0].x, 40);
  assert.equal(game.players[1].x, 200);
  assert.equal(game.players[1].facing, -1);
  assert.deepEqual(game.scores, [0, 0]);
  assert.equal(game.owner, 0);
  assert.equal(game.defender, null);
});

test('P2 moves right with input2 only', () => {
  const game = twoPlayerGame();
  game.startGame();
  const p1X = game.players[0].x;
  const p2X = game.players[1].x;
  game.input2.right = true;
  game.input2.moveDir = 1;
  for (let i = 0; i < 10; i++) game.update();
  assert.ok(game.players[1].x > p2X, 'P2 should move right');
  assert.equal(game.players[0].x, p1X, 'P1 should not move');
});

test('P1 shoots and scores[0] increments; ball returns to the shooter', () => {
  const game = twoPlayerGame();
  playShot(game, 0, 40);
  assert.equal(game.makes, 1);
  assert.equal(game.scores[0], 3, 'px=40 is beyond the 3-point line');
  assert.equal(game.scores[1], 0);
  assert.equal(game.ball.hasBall, true);
  assert.equal(game.owner, 0);
  // attachBall() parks the ball beside the owner (facing +1 → +12).
  assert.equal(game.ball.x, game.players[0].x + 12);
});

test('owner 1 shoots and scores[1] increments', () => {
  const game = twoPlayerGame();
  playShot(game, 1, 40);
  assert.equal(game.scores[1], 3);
  assert.equal(game.scores[0], 0);
  assert.equal(game.ball.hasBall, true);
  assert.equal(game.owner, 1);
});

test('timer expiry sets winner: higher score wins, tie is -1', () => {
  const p1Wins = twoPlayerGame();
  p1Wins.startGame();
  p1Wins.scores = [5, 2];
  p1Wins.timer = 0.01;
  p1Wins.update();
  assert.equal(p1Wins.state, 'gameover');
  assert.equal(p1Wins.winner, 0);

  const p2Wins = twoPlayerGame();
  p2Wins.startGame();
  p2Wins.scores = [2, 5];
  p2Wins.timer = 0.01;
  p2Wins.update();
  assert.equal(p2Wins.state, 'gameover');
  assert.equal(p2Wins.winner, 1);

  const tie = twoPlayerGame();
  tie.startGame();
  tie.scores = [3, 3];
  tie.timer = 0.01;
  tie.update();
  assert.equal(tie.state, 'gameover');
  assert.equal(tie.winner, -1);
});

// --- Input scheme separation -------------------------------------------

function fakeTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      listeners.set(type, (listeners.get(type) || []).filter((f) => f !== fn));
    },
    fire(type, event) {
      (listeners.get(type) || []).forEach((fn) => fn(event));
    },
  };
}

function key(target, type, k) {
  target.fire(type, { key: k, preventDefault() {}, repeat: false });
}

test('default Input is arrows + X only (no A/D, no Z/K shoot)', () => {
  const input = new Input();
  const target = fakeTarget();
  const actions = [];
  input.onAction = (a) => actions.push(a);
  input.attach(target);

  key(target, 'keydown', 'a');
  assert.equal(input.left, false, "'a' must not move the default scheme");
  key(target, 'keyup', 'a');
  key(target, 'keydown', 'z');
  key(target, 'keydown', 'k');
  assert.deepEqual(actions, [], 'z/k must not shoot on the default scheme');
  key(target, 'keydown', 'x');
  assert.deepEqual(actions, ['shoot']);
  key(target, 'keydown', 'ArrowLeft');
  assert.equal(input.left, true);
  assert.equal(input.moveDir, -1);
});

test('WASD+K Input uses w/k and rejects arrows/x', () => {
  const input = new Input({ left: 'a', right: 'd', jump: 'w', shoot: 'k' });
  const target = fakeTarget();
  const actions = [];
  input.onAction = (a) => actions.push(a);
  input.attach(target);

  key(target, 'keydown', 'ArrowRight');
  assert.equal(input.right, false);
  key(target, 'keydown', 'x');
  assert.deepEqual(actions, [], 'x must not shoot on the WASD scheme');
  key(target, 'keydown', 'd');
  assert.equal(input.right, true);
  assert.equal(input.moveDir, 1);
  key(target, 'keydown', 'w');
  assert.equal(input.jumpHeld, true);
  assert.equal(input.consumeJumpEdge(), true);
  assert.equal(input.consumeJumpEdge(), false, 'jump edge fires exactly once');
  key(target, 'keydown', 'k');
  assert.deepEqual(actions, ['shoot']);
});

test('Enter/Space/P/M dispatch globally from either scheme', () => {
  const input = new Input({ left: 'a', right: 'd', jump: 'w', shoot: 'k' });
  const target = fakeTarget();
  const actions = [];
  input.onAction = (a) => actions.push(a);
  input.attach(target);
  key(target, 'keydown', 'Enter');
  key(target, 'keydown', ' ');
  key(target, 'keydown', 'p');
  key(target, 'keydown', 'm');
  assert.deepEqual(actions, ['start', 'jump', 'pause', 'mute']);
});
