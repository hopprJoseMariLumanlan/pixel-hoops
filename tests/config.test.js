import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, LEVELS, levelConfig } from '../src/config.js';
import { hoopGeometry } from '../src/entities.js';

test('levelConfig returns the right level and clamps out-of-range', () => {
  assert.equal(levelConfig(1).rimY, 74);
  assert.equal(levelConfig(5).rimY, 54);
  assert.equal(levelConfig(99), LEVELS[LEVELS.length - 1]);
  assert.equal(levelConfig(0), LEVELS[0]);
});

test('hoopGeometry rises with level and keeps board behind the rim', () => {
  for (let lvl = 1; lvl <= LEVELS.length; lvl++) {
    const h = hoopGeometry(lvl);
    assert.equal(h.rimY, LEVELS[lvl - 1].rimY);
    assert.equal(h.boardX, CONFIG.rimRight + 2);
    assert.equal(h.boardY, h.rimY - CONFIG.boardH);
    assert.ok(h.rimLeft < h.rimRight);
  }
  assert.ok(hoopGeometry(2).rimY < hoopGeometry(1).rimY);
});

test('CONFIG is the single source of tuning values', () => {
  assert.equal(CONFIG.width, 256);
  assert.equal(CONFIG.height, 240);
  assert.equal(CONFIG.gameDuration, 60);
  assert.ok(CONFIG.gravity > 0 && CONFIG.gravity < 1);
});
