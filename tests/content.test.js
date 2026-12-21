import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, LEVELS } from '../src/config.js';
import { PAL } from '../src/palette.js';
import { MODES, SKINS, getMode, getSkin } from '../src/content.js';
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

function shootFrom(game, px, moveDir = 0, presetScore = 0) {
  game.startGame();
  game.score = presetScore;
  game.player.x = px;
  game.player.y = CONFIG.groundY - 20;
  game.player.vx = 0; game.player.vy = 0;
  game.player.facing = 1;
  game.input.moveDir = moveDir;
  game.attachBall();
  game.doShoot();
}

test('MODES has the four expected modes with valid shapes', () => {
  assert.equal(MODES.length, 4);
  assert.deepEqual(MODES.map((m) => m.id), ['shootout', 'first-to-10', 'sudden-death', 'endless']);
  for (const mode of MODES) {
    assert.equal(typeof mode.name, 'string');
    assert.ok(mode.name.length > 0);
    assert.ok(mode.duration === 60 || mode.duration === null);
    assert.ok(mode.winScore === null || mode.winScore === 10);
    assert.equal(typeof mode.suddenDeath, 'boolean');
  }
  assert.deepEqual(
    { duration: getMode('shootout').duration, winScore: getMode('shootout').winScore, suddenDeath: getMode('shootout').suddenDeath },
    { duration: 60, winScore: null, suddenDeath: false },
  );
  assert.deepEqual(
    { duration: getMode('first-to-10').duration, winScore: getMode('first-to-10').winScore, suddenDeath: getMode('first-to-10').suddenDeath },
    { duration: null, winScore: 10, suddenDeath: false },
  );
  assert.deepEqual(
    { duration: getMode('sudden-death').duration, winScore: getMode('sudden-death').winScore, suddenDeath: getMode('sudden-death').suddenDeath },
    { duration: 60, winScore: null, suddenDeath: true },
  );
  assert.deepEqual(
    { duration: getMode('endless').duration, winScore: getMode('endless').winScore, suddenDeath: getMode('endless').suddenDeath },
    { duration: null, winScore: null, suddenDeath: false },
  );
});

test('getMode falls back to shootout for unknown ids', () => {
  assert.equal(getMode('nope').id, 'shootout');
  assert.equal(getMode(undefined).id, 'shootout');
  assert.equal(getMode(null).id, 'shootout');
  assert.equal(getMode('endless').id, 'endless');
});

test('SKINS has at least 4 skins with complete PAL-based palettes', () => {
  assert.ok(SKINS.length >= 4);
  assert.equal(SKINS[0].id, 'classic');
  const palValues = Object.values(PAL);
  for (const skin of SKINS) {
    assert.equal(typeof skin.id, 'string');
    assert.equal(typeof skin.name, 'string');
    assert.ok(skin.name.length > 0);
    assert.deepEqual(Object.keys(skin.palette).sort(), ['E', 'J', 'K', 'P', 'S', 'W']);
    for (const colour of Object.values(skin.palette)) {
      assert.match(colour, /^#[0-9A-Fa-f]{6}$/);
      assert.ok(palValues.includes(colour), `${skin.id} palette colour ${colour} should come from PAL`);
    }
  }
});

test('getSkin falls back to the first skin for unknown ids', () => {
  assert.equal(getSkin('nope'), SKINS[0]);
  assert.equal(getSkin(undefined), SKINS[0]);
  assert.equal(getSkin(null), SKINS[0]);
  assert.equal(getSkin('emerald').id, 'emerald');
});

test('LEVELS expanded to 7 with strictly decreasing rimY and exact new levels', () => {
  assert.equal(LEVELS.length, 7);
  assert.deepEqual(LEVELS.slice(0, 5).map((l) => l.rimY), [74, 69, 64, 59, 54]);
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i].rimY < LEVELS[i - 1].rimY, `rimY should strictly decrease at index ${i}`);
  }
  assert.deepEqual(
    { rimY: LEVELS[5].rimY, defenderSpeed: LEVELS[5].defenderSpeed, defenderJumpBase: LEVELS[5].defenderJumpBase },
    { rimY: 49, defenderSpeed: 2.60, defenderJumpBase: 62 },
  );
  assert.deepEqual(
    { rimY: LEVELS[6].rimY, defenderSpeed: LEVELS[6].defenderSpeed, defenderJumpBase: LEVELS[6].defenderJumpBase },
    { rimY: 46, defenderSpeed: 2.85, defenderJumpBase: 55 },
  );
  // Levels 6-7 need distinct themes (levels 1 and 3 already share a sky).
  assert.ok(!LEVELS.slice(0, 5).some((l) => l.sky === LEVELS[5].sky || l.sky === LEVELS[6].sky));
  assert.notEqual(LEVELS[5].sky, LEVELS[6].sky);
  assert.ok(!LEVELS.slice(0, 5).some((l) => l.court === LEVELS[5].court || l.court === LEVELS[6].court));
  assert.notEqual(LEVELS[5].court, LEVELS[6].court);
});

test('Game defaults to shootout/classic and resolves unknown mode/skin', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx() });
  assert.equal(game.mode.id, 'shootout');
  assert.equal(game.skin.id, 'classic');
  const custom = new Game({ input: fakeInput(), sfx: fakeSfx(), mode: 'endless', skin: 'royal' });
  assert.equal(custom.mode.id, 'endless');
  assert.equal(custom.skin.id, 'royal');
  const unknown = new Game({ input: fakeInput(), sfx: fakeSfx(), mode: 'nope', skin: 'nope' });
  assert.equal(unknown.mode.id, 'shootout');
  assert.equal(unknown.skin.id, 'classic');
});

test('first-to-10 ends the game when the score reaches 10', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx(), mode: 'first-to-10' });
  shootFrom(game, 40, 0, 9); // 3-point make: 9 + 3 = 12 >= 10
  for (let i = 0; i < 200; i++) game.update();
  assert.equal(game.makes, 1);
  assert.equal(game.score, 12);
  assert.equal(game.state, 'gameover');
});

test('endless never ticks the timer down', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx(), mode: 'endless' });
  assert.equal(game.mode.duration, null);
  game.startGame();
  const initialTimer = game.timer;
  for (let i = 0; i < 120; i++) game.update();
  assert.equal(game.timer, initialTimer);
  assert.equal(game.state, 'playing');
});

test('first-to-10 never ticks the timer down', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx(), mode: 'first-to-10' });
  game.startGame();
  const initialTimer = game.timer;
  for (let i = 0; i < 60; i++) game.update();
  assert.equal(game.timer, initialTimer);
});

test('sudden-death ends on a miss (retrieve after a miss)', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx(), mode: 'sudden-death' });
  shootFrom(game, 40, 1); // moving shot misses, as in game.test.js
  for (let i = 0; i < 200 && game.state === 'playing'; i++) game.update();
  assert.equal(game.makes, 0);
  assert.equal(game.state, 'gameover');
});

test('sudden-death does not end on a make', () => {
  const game = new Game({ input: fakeInput(), sfx: fakeSfx(), mode: 'sudden-death' });
  shootFrom(game, 40); // standing shot scores and retrieves
  for (let i = 0; i < 200 && !game.ball.hasBall; i++) game.update();
  assert.equal(game.makes, 1);
  assert.equal(game.ball.hasBall, true);
  assert.equal(game.state, 'playing');
});
