import { CONFIG, LEVELS } from './config.js';
import { PAL } from './palette.js';
import { createPlayer, createDefender, createBall, hoopGeometry } from './entities.js';
import { Particles } from './particles.js';
import { getMode, getSkin } from './content.js';
import { stepPlayer, stepDefender, computeShot, stepBall } from './physics.js';

// Game owns all mutable state and interprets physics events
// (score/block/retrieve → sounds, particles, scorekeeping). It has
// no DOM knowledge: input and audio are injected, rendering reads
// the state. That makes the whole simulation runnable in Node tests
// and, later, on a server.
//
// 1P mode (no input2): player / defender / score / makes / streak /
// level-ups, exactly as before.
//
// 2P mode (input2 supplied): players = [P1, P2], scores = [0, 0],
// owner = index of the player holding the ball (0 initially), no
// defender, no level-ups. Each player steps with their own input;
// attachBall() / doShoot() / scoring all act on players[owner].
// Owner is sticky: the ball returns to the shooter on retrieve, so
// ownership only changes if the caller assigns game.owner.

export class Game {
  constructor({ input, sfx, input2, mode = 'shootout', skin = 'classic' }) {
    this.input = input;
    this.input2 = input2 || null;
    this.twoPlayer = !!input2;
    this.mode = getMode(mode);
    this.skin = getSkin(skin);
    this.sfx = sfx;
    this.state = 'title'; // title | playing | paused | gameover
    this.frame = 0;
    this.shake = 0;
    this.flashMsg = '';
    this.flashTimer = 0;
    this.pendingLevelUp = false;
    this.newRecord = false;
    this.winner = null; // 2P only: 0 | 1 | -1 (tie) once the timer expires
    this.best = this._loadBest();
    this.particles = new Particles();
    this.resetGame();
  }

  _loadBest() {
    try { return parseInt(globalThis.localStorage?.getItem('pixelHoopsBest') || '0', 10) || 0; }
    catch (e) { return 0; }
  }

  _saveBest() {
    try { globalThis.localStorage?.setItem('pixelHoopsBest', String(this.best)); } catch (e) { /* ignore */ }
  }

  // Ends a 1P game (timer expiry, winScore, sudden-death miss).
  _endGame() {
    this.state = 'gameover';
    this.sfx.buzzer();
    this.newRecord = this.score > this.best && this.score > 0;
    if (this.score > this.best) { this.best = this.score; this._saveBest(); }
  }

  _inputFor(playerIndex) {
    return playerIndex === 1 && this.input2 ? this.input2 : this.input;
  }

  resetGame() {
    this.score = 0; this.shots = 0; this.makes = 0;
    // Clockless modes (first-to-10, endless) display CONFIG.gameDuration
    // but never decrement it — see update().
    this.timer = Number.isFinite(this.mode.duration) ? this.mode.duration : CONFIG.gameDuration;
    this.level = 1; this.streak = 0;
    this.pendingLevelUp = false; this.newRecord = false;
    this.winner = null;
    if (this.twoPlayer) {
      this.players = [createPlayer(40), createPlayer(200)];
      this.players[1].facing = -1;
      this.scores = [0, 0];
      this.owner = 0;
      this.defender = null;
    } else {
      this.player = createPlayer();
      this.defender = createDefender();
    }
    this.ball = createBall();
    this.particles.reset();
    // Keep clouds below the 22px scoreboard so they are visible.
    this.clouds = Array.from({ length: 5 }, (_, i) => ({
      x: i * 55 + 10, y: 28 + (i % 3) * 12, speed: 0.15 + i * 0.04,
    }));
    this.attachBall();
  }

  startGame() {
    this.sfx.ensure();
    this.sfx.start();
    this.resetGame();
    this.state = 'playing';
  }

  // Semantic actions from Input (and touch buttons). Decides what an
  // action means in the current state — Input stays state-agnostic.
  handleAction(action) {
    switch (action) {
      case 'start':
        if (this.state === 'title' || this.state === 'gameover') this.startGame();
        else if (this.state === 'paused') this.state = 'playing';
        break;
      case 'jump':
        this.sfx.ensure();
        if (this.state === 'title' || this.state === 'gameover') this.startGame();
        else if (this.state === 'playing') this.doJump();
        break;
      case 'shoot':
        this.sfx.ensure();
        if (this.state === 'playing') this.doShoot();
        break;
      case 'pause':
        if (this.state === 'playing') this.state = 'paused';
        else if (this.state === 'paused') this.state = 'playing';
        break;
      case 'mute':
        this.sfx.muted = !this.sfx.muted;
        this.flashMsg = this.sfx.muted ? 'SOUND OFF' : 'SOUND ON';
        this.flashTimer = 60;
        break;
    }
  }

  attachBall() {
    // Ball sits on the side the holder faces. In 2P the holder is
    // players[owner]; in 1P it is this.player.
    const holder = this.players ? this.players[this.owner] : this.player;
    this.ball.x = holder.x + (holder.facing >= 0 ? 12 : -4);
    if (this.ball.x < this.ball.r + 2) this.ball.x = this.ball.r + 2;
    this.ball.y = holder.y + 7;
    this.ball.vx = 0; this.ball.vy = 0;
    this.ball.hasBall = true; this.ball.scored = false;
    this.ball.age = 0; this.ball.blocked = false; this.ball.groundFrames = 0;
    // Apply a deferred level-up only once the ball is back in hand,
    // so the hoop never moves underneath a ball already in flight.
    // 2P mode has no levels, so this never applies there.
    if (!this.players && this.pendingLevelUp) {
      this.pendingLevelUp = false;
      while (this.level < LEVELS.length && this.score >= this.level * CONFIG.scorePerLevel) this.level++;
      this.flashMsg = 'LEVEL ' + this.level + '! HOOP MOVES!';
      this.flashTimer = 110;
    }
  }

  // doJump(index): index selects the player in 2P mode (touch passes
  // 0 for P1); with no argument the owner jumps in 2P mode and
  // this.player jumps in 1P mode.
  doJump(index) {
    let player;
    if (this.players) {
      const idx = typeof index === 'number' ? index : this.owner;
      player = this.players[idx];
    } else {
      player = this.player;
    }
    if (player && player.onGround) {
      player.vy = CONFIG.playerJump;
      player.onGround = false;
      this.sfx.jump();
    }
  }

  doShoot() {
    if (!this.ball.hasBall) return;
    this.shots++;
    this.ball.hasBall = false;
    if (this.players) {
      const shooter = this.players[this.owner];
      // 3-point detection uses the shooter's (owner's) x, and the
      // aim penalty uses the shooter's input.
      this.ball.isThree = shooter.x < CONFIG.threePointX; // beyond the arc
      const { vx, vy } = computeShot(this.ball, this.level, this._inputFor(this.owner).moveDir);
      this.ball.vx = vx;
      this.ball.vy = vy;
    } else {
      this.ball.isThree = this.player.x < CONFIG.threePointX; // beyond the arc
      const { vx, vy } = computeShot(this.ball, this.level, this.input.moveDir);
      this.ball.vx = vx;
      this.ball.vy = vy;
    }
    this.ball.scored = false;
    this.ball.age = 0; this.ball.blocked = false; this.ball.groundFrames = 0;
    this.sfx.shoot();
  }

  update() {
    this.frame++;
    this.clouds.forEach((c) => { c.x -= c.speed; if (c.x < -30) c.x = CONFIG.width + 10; });
    if (this.flashTimer > 0) this.flashTimer--;
    if (this.shake > 0) this.shake--;
    if (this.state !== 'playing') return;

    if (Number.isFinite(this.mode.duration)) {
      this.timer -= 1 / 60;
      if (this.timer <= 0) {
        this.timer = 0;
        if (this.players) {
          this.winner = this.scores[0] > this.scores[1] ? 0 : this.scores[1] > this.scores[0] ? 1 : -1;
          this.state = 'gameover';
          this.sfx.buzzer();
        } else {
          this._endGame();
        }
        return;
      }
    }

    if (this.players) {
      this.players.forEach((player, index) => {
        const input = this._inputFor(index);
        const { jumped } = stepPlayer(player, {
          left: input.left,
          right: input.right,
          jumpJustPressed: input.consumeJumpEdge(),
        });
        if (jumped) this.sfx.jump();
      });
    } else {
      const { jumped: playerJumped } = stepPlayer(this.player, {
        left: this.input.left,
        right: this.input.right,
        jumpJustPressed: this.input.consumeJumpEdge(),
      });
      if (playerJumped) this.sfx.jump();

      stepDefender(this.defender, this.ball, this.player, this.level);
    }

    if (this.ball.hasBall) {
      this.attachBall();
    } else {
      // stepBall expects a defender for block checks; in 2P there is
      // none, so pass a dummy placed far off-court (never overlaps).
      const defenderForBall = this.defender || { x: -1000, y: -1000, w: 0, h: 0 };
      for (const event of stepBall(this.ball, defenderForBall, this.level)) {
        this._handleBallEvent(event);
      }
    }

    this.particles.update();
  }

  _handleBallEvent(event) {
    switch (event.type) {
      case 'wall':
      case 'ground-bounce':
        this.sfx.bounce();
        break;
      case 'board':
        this.sfx.board();
        break;
      case 'rim':
        break; // no sound in the original design
      case 'score': {
        this.makes++;
        this.streak++;
        const pts = event.isThree ? 3 : 2;
        // event.isThree was captured at shoot time from the
        // shooter's x (players[owner] in 2P, player in 1P).
        if (this.players) {
          this.scores[this.owner] += pts;
          this.score = this.scores[0] + this.scores[1]; // keep total in sync
        } else {
          this.score += pts;
        }
        this.flashMsg = event.isThree ? '3 POINTER!' : 'GOOD SHOT! +' + pts;
        this.flashTimer = 75;
        this.shake = 6;
        this.particles.burst(hoopGeometry(this.level).rimLeft + 9, hoopGeometry(this.level).rimY + 4, event.isThree ? PAL.pink : PAL.yellow);
        if (event.isThree) this.sfx.three(); else this.sfx.score();
        if (!this.players && this.score >= this.level * CONFIG.scorePerLevel && this.level < LEVELS.length) {
          this.pendingLevelUp = true;
        }
        // Mode win condition (e.g. first-to-10): first to winScore.
        if (this.mode.winScore != null) {
          if (this.players && this.scores[this.owner] >= this.mode.winScore) {
            this.winner = this.owner;
            this.state = 'gameover';
            this.sfx.buzzer();
          } else if (!this.players && this.score >= this.mode.winScore) {
            this._endGame();
          }
        }
        break;
      }
      case 'block':
        this.sfx.block();
        this.flashMsg = 'BLOCKED!';
        this.flashTimer = 40;
        break;
      case 'retrieve': {
        // Streak survives a make and only resets on a miss.
        const missed = !this.ball.scored;
        if (missed) this.streak = 0;
        this.attachBall(); // returns to players[owner] (the shooter) in 2P
        // Sudden-death (1P): first miss ends the game. A make does not.
        if (!this.players && this.mode.suddenDeath && missed) this._endGame();
        break;
      }
    }
  }

}
