import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/config.js';
import { createPlayer, createDefender, createBall } from '../src/entities.js';

test('createPlayer starts on the ground, facing right', () => {
  const p = createPlayer();
  assert.equal(p.x, 40);
  assert.equal(p.y, CONFIG.groundY - p.h);
  assert.equal(p.onGround, true);
  assert.equal(p.facing, 1);
  assert.equal(p.vx, 0);
});

test('createDefender starts on the ground with a jump timer', () => {
  const d = createDefender();
  assert.equal(d.y, CONFIG.groundY - d.h);
  assert.equal(d.onGround, true);
  assert.equal(d.jumpTimer, 90);
});

test('createBall starts held by the player', () => {
  const b = createBall();
  assert.equal(b.hasBall, true);
  assert.equal(b.r, CONFIG.ballRadius);
  assert.equal(b.scored, false);
  assert.equal(b.age, 0);
});
