import { CONFIG } from '../src/config.js';
import { createPlayer, createDefender, createBall } from '../src/entities.js';
import { stepPlayer, computeShot, stepBall } from '../src/physics.js';

// Pure, dependency-free authoritative room simulation.
//
// This module imports only the shared simulation (src/config.js,
// src/entities.js, src/physics.js) — the exact same code the client
// game uses. It has no WebSocket, timer, or I/O knowledge: a host
// (server/index.js) feeds it one input batch per tick and broadcasts
// snapshot() results. Clients never send positions or scores; the
// server derives everything from inputs here.
//
// State invariants:
//   - players[] is in join order; each entry is a createPlayer()
//     entity augmented with an `id` ('p1', 'p2', ...).
//   - scores[i] is the score of players[i] (so scores[owner] is the
//     ball holder's score). Removing a player splices both arrays
//     together so the index pairing is preserved.
//   - owner is an index into players[], or -1 when nobody is in the
//     room. While ball.hasBall, the ball is attached to players[owner]
//     and only that player's `shoot` input can launch it.

const IDLE = Object.freeze({ left: false, right: false, jumpPressed: false, shoot: false });

function normalizeInput(raw) {
  if (!raw || typeof raw !== 'object') return IDLE;
  return {
    left: !!raw.left,
    right: !!raw.right,
    // Accept the wire name `jump` as well as the Room name `jumpPressed`.
    jumpPressed: !!(raw.jumpPressed ?? raw.jump ?? raw.jumpJustPressed),
    shoot: !!raw.shoot,
  };
}

export class Room {
  constructor(id, maxPlayers = 4) {
    this.id = id;
    this.maxPlayers = maxPlayers;
    this.level = 1;
    this.tick = 0;
    this.players = [];
    this.scores = [];
    this.ball = createBall();
    this.owner = -1;
    this._nextId = 1;
    // Parked dummy defender: static at x=200, never stepped. The ball
    // is at rim height (~74) when it passes x=200..212 and scored
    // balls are exempt from blocks in stepBall, so this never blocks
    // a scoring shot — same fixture as tests/physics.test.js.
    this.defender = createDefender(200);
  }

  addPlayer() {
    if (this.players.length >= this.maxPlayers) return null;
    const playerId = `p${this._nextId++}`;
    // Stagger spawns so newcomers don't stack on the first player.
    const player = createPlayer(40 + this.players.length * 28);
    player.id = playerId;
    this.players.push(player);
    this.scores.push(0);
    if (this.owner === -1) this.owner = 0;
    if (this.ball.hasBall) this._attachBall();
    return playerId;
  }

  removePlayer(id) {
    const index = this.players.findIndex((p) => p.id === id);
    if (index === -1) return false;
    this.players.splice(index, 1);
    this.scores.splice(index, 1);
    if (index < this.owner) {
      this.owner--;
    } else if (index === this.owner) {
      // Ball holder left: hand possession to the next player (or the
      // last one), or nobody if the room is now empty.
      this.owner = this.players.length ? Math.min(index, this.players.length - 1) : -1;
    }
    if (this.ball.hasBall && this.owner >= 0) this._attachBall();
    return true;
  }

  _inputFor(inputs, playerId) {
    const raw = inputs instanceof Map ? inputs.get(playerId) : inputs?.[playerId];
    return normalizeInput(raw);
  }

  // Ball rests on the side the owner faces (mirrors Game.attachBall).
  _attachBall() {
    const owner = this.players[this.owner];
    if (!owner) return;
    this.ball.x = owner.x + (owner.facing >= 0 ? 12 : -4);
    if (this.ball.x < this.ball.r + 2) this.ball.x = this.ball.r + 2;
    this.ball.y = owner.y + 7;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.hasBall = true;
    this.ball.scored = false;
    this.ball.age = 0;
    this.ball.blocked = false;
    this.ball.groundFrames = 0;
  }

  step(inputs = {}) {
    this.tick++;

    // 1. Move every player from their (possibly missing) input.
    for (const player of this.players) {
      const input = this._inputFor(inputs, player.id);
      stepPlayer(player, {
        left: input.left,
        right: input.right,
        jumpJustPressed: input.jumpPressed,
      });
    }

    // 2. Held ball: follow the owner, then let only the owner shoot.
    if (this.ball.hasBall && this.owner >= 0) {
      const owner = this.players[this.owner];
      const input = this._inputFor(inputs, owner.id);
      this._attachBall();
      if (input.shoot) {
        this.ball.hasBall = false;
        this.ball.isThree = owner.x < CONFIG.threePointX;
        const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        const { vx, vy } = computeShot(this.ball, this.level, moveDir);
        this.ball.vx = vx;
        this.ball.vy = vy;
        this.ball.scored = false;
        this.ball.age = 0;
        this.ball.blocked = false;
        this.ball.groundFrames = 0;
      }
    }

    // 3. Loose ball: authoritative physics, score/retrieve events.
    if (!this.ball.hasBall) {
      for (const event of stepBall(this.ball, this.defender, this.level)) {
        if (event.type === 'score' && this.owner >= 0 && this.owner < this.scores.length) {
          this.scores[this.owner] += event.isThree ? 3 : 2;
        } else if (event.type === 'retrieve' && this.owner >= 0) {
          this._attachBall();
        }
      }
    }

    return this.snapshot();
  }

  snapshot() {
    return {
      tick: this.tick,
      room: this.id,
      players: this.players.map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        onGround: p.onGround,
        facing: p.facing,
      })),
      ball: {
        x: this.ball.x,
        y: this.ball.y,
        vx: this.ball.vx,
        vy: this.ball.vy,
        hasBall: this.ball.hasBall,
        owner: this.owner,
      },
      scores: [...this.scores],
      level: this.level,
    };
  }
}
