import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../server/room.js';

const IDLE = { left: false, right: false, jumpPressed: false, shoot: false };

test('join and remove players', () => {
  const room = new Room('ABC');
  assert.equal(room.addPlayer(), 'p1');
  assert.equal(room.addPlayer(), 'p2');
  assert.equal(room.players.length, 2);
  assert.equal(room.players[0].id, 'p1');
  assert.deepEqual(room.scores, [0, 0]);
  assert.equal(room.owner, 0);

  assert.equal(room.removePlayer('p1'), true);
  assert.equal(room.players.length, 1);
  assert.equal(room.players[0].id, 'p2');
  assert.equal(room.owner, 0, 'ownership transfers to the remaining player');
  assert.equal(room.removePlayer('nobody'), false);

  // Ids keep counting up after a removal; a full room refuses joins.
  const small = new Room('FULL', 2);
  assert.equal(small.addPlayer(), 'p1');
  assert.equal(small.addPlayer(), 'p2');
  assert.equal(small.addPlayer(), null);
});

test('stepping moves a player and advances the tick', () => {
  const room = new Room('MOVE');
  const id = room.addPlayer();
  const startX = room.players[0].x;

  room.step({ [id]: { ...IDLE, right: true } });
  assert.equal(room.tick, 1);
  assert.ok(room.players[0].x > startX, 'player moved right');
  assert.equal(room.players[0].facing, 1);

  const xBeforeLeft = room.players[0].x;
  room.step(new Map([[id, { ...IDLE, left: true }]]));
  assert.ok(room.players[0].x < xBeforeLeft, 'player moved left');
  assert.equal(room.players[0].facing, -1);

  // Missing inputs are idle: no drift, tick still advances.
  const x = room.players[0].x;
  room.step({});
  assert.equal(room.players[0].x, x);
  assert.equal(room.tick, 3);
});

test('snapshot is JSON-safe with the documented shape', () => {
  const room = new Room('SNAP');
  const id = room.addPlayer();
  room.addPlayer();
  room.step({ [id]: { ...IDLE, right: true } });

  const snap = room.snapshot();
  assert.equal(snap.tick, 1);
  assert.equal(snap.room, 'SNAP');
  assert.equal(snap.level, 1);
  assert.deepEqual(snap.scores, [0, 0]);
  assert.deepEqual(Object.keys(snap.players[0]).sort(),
    ['facing', 'id', 'onGround', 'x', 'y']);
  assert.equal(snap.players[0].id, 'p1');
  assert.deepEqual(Object.keys(snap.ball).sort(),
    ['hasBall', 'owner', 'vx', 'vy', 'x', 'y']);
  assert.equal(snap.ball.hasBall, true);
  assert.equal(snap.ball.owner, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
});

test('only the ball owner can shoot', () => {
  const room = new Room('OWN');
  room.addPlayer(); // p1 owns the ball
  room.addPlayer(); // p2
  room.step({ p2: { ...IDLE, shoot: true } });
  assert.equal(room.ball.hasBall, true, 'non-owner shoot is ignored');
});

test('a shot by the owner scores and increments only that player', () => {
  const room = new Room('SHOT');
  room.addPlayer(); // p1, owns the ball, spawns at x=40 (three-point range)
  room.addPlayer(); // p2

  room.step({ p1: { ...IDLE, shoot: true } });
  assert.equal(room.ball.hasBall, false, 'shot launched the ball');

  for (let i = 0; i < 200 && room.scores[0] === 0; i++) room.step({});

  assert.ok(room.scores[0] >= 2, `owner scored, got scores=${room.scores}`);
  assert.equal(room.scores[1], 0, 'other player did not score');
  assert.deepEqual(room.snapshot().scores, room.scores);
});
