import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, LEVELS, levelConfig } from '../src/config.js';
import { createPlayer, createDefender, createBall } from '../src/entities.js';
import { stepPlayer, stepDefender, computeShot, stepBall } from '../src/physics.js';

// Simulate a shot with physics only (defender parked away from the arc).
function simulateShot(px, py, moveDir = 0) {
  const ball = createBall();
  ball.x = px + 12; ball.y = py; ball.hasBall = false;
  const shot = computeShot(ball, 1, moveDir);
  ball.vx = shot.vx; ball.vy = shot.vy;
  const defender = createDefender(200);
  const events = [];
  for (let i = 0; i < 200; i++) {
    events.push(...stepBall(ball, defender, 1));
    if (events.some((e) => e.type === 'retrieve')) break; // Game would attach the ball here
  }
  return { ball, events };
}

test('stepPlayer moves right/left and clamps to the court', () => {
  const p = createPlayer();
  stepPlayer(p, { left: false, right: true, jumpJustPressed: false });
  assert.ok(p.x > 40 && p.facing === 1);
  p.x = CONFIG.width - CONFIG.playerMaxInset;
  stepPlayer(p, { left: false, right: true, jumpJustPressed: false });
  assert.equal(p.x, CONFIG.width - CONFIG.playerMaxInset);
});

test('stepPlayer jumps only on a fresh press and lands again', () => {
  const p = createPlayer();
  const { jumped } = stepPlayer(p, { left: false, right: false, jumpJustPressed: true });
  assert.equal(jumped, true);
  assert.equal(p.onGround, false);
  assert.ok(p.vy < 0);
  for (let i = 0; i < 120; i++) stepPlayer(p, { left: false, right: false, jumpJustPressed: false });
  assert.equal(p.onGround, true);
  assert.equal(p.y, CONFIG.groundY - p.h);
});

test('stepDefender speed comes from level data', () => {
  const d = createDefender(130);
  const ball = createBall(); ball.hasBall = true; ball.x = 200;
  const player = createPlayer(40);
  stepDefender(d, ball, player, 1, () => 0);
  assert.equal(Math.abs(d.vx), levelConfig(1).defenderSpeed);
  const d5 = createDefender(130);
  stepDefender(d5, ball, player, 5, () => 0);
  assert.ok(Math.abs(d5.vx) > Math.abs(d.vx), 'level 5 defender is faster than level 1');
});

test('a standing ground shot scores from every position', () => {
  for (const px of [20, 40, 80, 120, 160, 200, 220]) {
    const { events } = simulateShot(px, CONFIG.groundY - 20 + 7);
    assert.ok(events.some((e) => e.type === 'score'), `px=${px} should score`);
  }
});

test('a jump shot scores from mid-air heights', () => {
  for (const py of [170, 140, 110]) {
    const { events } = simulateShot(60, py);
    assert.ok(events.some((e) => e.type === 'score'), `py=${py} should score`);
  }
});

test('shooting while moving throws the aim off (miss)', () => {
  const { events } = simulateShot(40, CONFIG.groundY - 20 + 7, 1);
  assert.ok(!events.some((e) => e.type === 'score'), 'moving shot should miss');
});

test('defender blocks at most once per shot', () => {
  const ball = createBall();
  ball.x = 52; ball.y = CONFIG.groundY - 20 + 7; ball.hasBall = false;
  const shot = computeShot(ball, 1, 0);
  ball.vx = shot.vx; ball.vy = shot.vy;
  const defender = createDefender(170);
  defender.jumpTimer = 1; // jump immediately, into the arc's peak
  const player = createPlayer(40);
  const events = [];
  for (let i = 0; i < 120; i++) {
    stepDefender(defender, ball, player, 1, () => 0); // defender must jump to contest
    events.push(...stepBall(ball, defender, 1));
    if (events.some((e) => e.type === 'retrieve')) break;
  }
  const blocks = events.filter((e) => e.type === 'block');
  assert.equal(blocks.length, 1, 'exactly one block event');
  assert.equal(ball.blocked, true);
});

test('a missed ball is eventually retrieved', () => {
  const { ball, events } = simulateShot(40, CONFIG.groundY - 20 + 7, 1);
  assert.ok(events.some((e) => e.type === 'retrieve'), 'ball should return to the player');
  assert.ok(ball.age <= CONFIG.ballMaxAge + 1);
});

test('levels beyond the table clamp instead of crashing', () => {
  assert.equal(LEVELS.length, 7);
  const d = createDefender();
  assert.doesNotThrow(() => stepDefender(d, createBall(), createPlayer(), 99, () => 0));
});
