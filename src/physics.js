import { CONFIG, levelConfig } from './config.js';
import { hoopGeometry } from './entities.js';

// Pure step functions: they mutate plain entity objects and return
// *events* describing what happened. Game interprets events (score,
// sounds, particles, retrieval) — so physics can be unit-tested in
// Node with no DOM, and a server can run the exact same code.

export function stepPlayer(player, { left, right, jumpJustPressed }) {
  let jumped = false;
  if (left) { player.vx = -CONFIG.playerSpeed; player.facing = -1; }
  else if (right) { player.vx = CONFIG.playerSpeed; player.facing = 1; }
  else player.vx = 0;

  if (jumpJustPressed && player.onGround) {
    player.vy = CONFIG.playerJump;
    player.onGround = false;
    jumped = true;
  }

  player.x += player.vx;
  player.y += player.vy;
  player.vy += CONFIG.gravity * 0.95;
  if (player.y >= CONFIG.groundY - player.h) {
    player.y = CONFIG.groundY - player.h;
    player.vy = 0;
    player.onGround = true;
  }
  if (player.x < CONFIG.playerMinX) player.x = CONFIG.playerMinX;
  if (player.x > CONFIG.width - CONFIG.playerMaxInset) player.x = CONFIG.width - CONFIG.playerMaxInset;
  if (player.vx !== 0 && player.onGround) player.anim++;
  return { jumped };
}

export function stepDefender(defender, ball, player, level, rng = Math.random) {
  let jumped = false;
  defender.jumpTimer--;
  if (defender.jumpTimer <= 0) {
    // Tall enough to contest the arc (peaks ~28px above the rim);
    // a -6.8 jump topped out ~70px below the ball's flight path.
    if (defender.onGround) {
      defender.vy = CONFIG.defenderJump;
      defender.onGround = false;
      jumped = true;
    }
    defender.jumpTimer = Math.max(35, levelConfig(level).defenderJumpBase) + rng() * 40;
  }

  // Move toward the ball when it's loose; keep a gap from the player
  // while they hold it so the defender doesn't camp on top of them.
  const targetX = ball.hasBall ? player.x + CONFIG.defenderGap : ball.x;
  const speed = levelConfig(level).defenderSpeed;
  if (defender.x < targetX - 6) defender.vx = speed;
  else if (defender.x > targetX + 6) defender.vx = -speed;
  else defender.vx = 0;

  defender.x += defender.vx;
  defender.y += defender.vy;
  defender.vy += CONFIG.gravity * 0.95;
  if (defender.y >= CONFIG.groundY - defender.h) {
    defender.y = CONFIG.groundY - defender.h;
    defender.vy = 0;
    defender.onGround = true;
  }
  if (defender.x < CONFIG.defenderMinX) defender.x = CONFIG.defenderMinX;
  if (defender.x > CONFIG.defenderMaxX) defender.x = CONFIG.defenderMaxX;
  return { jumped };
}

// Compute a shot arc into the hoop centre from wherever the ball is
// (ground or mid-jump). Pick vy so the arc peaks ~shotPeakAboveRim
// above the rim, then solve for the time the ball returns to rim
// height and set vx to land on centre. Shooting while moving throws
// the aim off — the skill check. (The old fixed vy=-7.4 peaked ~40px
// below the rim from the ground, so scoring was impossible.)
export function computeShot(ball, level, moveDir) {
  const hoop = hoopGeometry(level);
  const rimCenterX = (hoop.rimLeft + hoop.rimRight) / 2;
  const startX = ball.x, startY = ball.y;
  const neededHeight = Math.max(20, startY - (hoop.rimY - CONFIG.shotPeakAboveRim));
  const vy = -Math.sqrt(2 * CONFIG.gravity * neededHeight) * 1.02;
  const disc = vy * vy - 4 * (CONFIG.gravity / 2) * (startY - hoop.rimY);
  const tDown = (-vy + Math.sqrt(Math.max(1, disc))) / (2 * (CONFIG.gravity / 2));
  let vx = (rimCenterX - startX) / Math.max(1, tDown);
  vx += moveDir * CONFIG.shotMovePenalty;
  vx *= 1 + (Math.random() - 0.5) * CONFIG.shotSpread;
  return { vx: Math.max(0.5, vx), vy };
}

// Step a loose ball. Returns events: 'wall' | 'board' | 'rim' |
// 'score' | 'block' | 'ground-bounce' | 'retrieve'.
export function stepBall(ball, defender, level) {
  const events = [];
  const prevY = ball.y;
  ball.age++;
  ball.x += ball.vx;
  ball.y += ball.vy;
  ball.vy += CONFIG.gravity;
  ball.vx *= CONFIG.ballDrag;
  ball.spin += ball.vx * 0.3;

  const hoop = hoopGeometry(level);

  // Walls
  if (ball.x - ball.r < 2) { ball.x = 2 + ball.r; ball.vx = Math.abs(ball.vx) * 0.75; events.push({ type: 'wall' }); }
  if (ball.x + ball.r > CONFIG.width - 2) { ball.x = CONFIG.width - 2 - ball.r; ball.vx = -Math.abs(ball.vx) * 0.75; events.push({ type: 'wall' }); }
  if (ball.y - ball.r < 2) { ball.y = 2 + ball.r; ball.vy = Math.abs(ball.vy) * 0.7; }

  // Backboard: bounce off the top, and always push the ball out
  // horizontally (no vx===0 case — a ball stuck inside the board
  // overlapped forever and was never retrieved).
  if (ball.x + ball.r > hoop.boardX && ball.x - ball.r < hoop.boardX + hoop.boardW &&
      ball.y + ball.r > hoop.boardY && ball.y - ball.r < hoop.boardY + hoop.boardH) {
    if (prevY + ball.r <= hoop.boardY + 1) { // came from above
      ball.y = hoop.boardY - ball.r;
      ball.vy = -Math.abs(ball.vy) * 0.6;
    } else if (ball.vx >= 0) { // front face (or stationary)
      ball.x = hoop.boardX - ball.r;
      ball.vx = -Math.abs(ball.vx || 2) * 0.72;
    } else { // back face
      ball.x = hoop.boardX + hoop.boardW + ball.r;
      ball.vx = Math.abs(ball.vx) * 0.72;
    }
    events.push({ type: 'board' });
  }

  // Rim tips: only bounce a ball hitting the *outside* of a rim.
  // Firing for centres up to 6px from a tip shrank the effective
  // hoop from 14px to ~6px.
  [hoop.rimLeft, hoop.rimRight].forEach((rx) => {
    const outside = rx === hoop.rimLeft ? ball.x < hoop.rimLeft + 2 : ball.x > hoop.rimRight - 2;
    if (outside && Math.abs(ball.y - hoop.rimY) < ball.r + 2 && ball.vy > 0) {
      ball.vx = (ball.x < rx ? -1.8 : 1.8);
      ball.vy = -2.2;
      events.push({ type: 'rim' });
    }
  });

  // Score: falling through the rim.
  if (!ball.scored && ball.vy > 0 && prevY < hoop.rimY && ball.y >= hoop.rimY &&
      ball.x > hoop.rimLeft + 2 && ball.x < hoop.rimRight - 2) {
    ball.scored = true;
    events.push({ type: 'score', isThree: ball.isThree });
  }

  // Defender block: at most once per shot, only once the ball has
  // travelled a little, using proper ball/defender overlap.
  if (!ball.scored && !ball.blocked && ball.age > 6 &&
      ball.x + ball.r > defender.x && ball.x - ball.r < defender.x + defender.w &&
      ball.y + ball.r > defender.y && ball.y - ball.r < defender.y + defender.h) {
    ball.blocked = true;
    ball.vx = -3.2;
    ball.vy = -4.2;
    events.push({ type: 'block' });
  }

  // Ground: count *consecutive* contact frames (reset while airborne).
  // A cumulative counter grabbed the ball mid-bounce.
  if (ball.y + ball.r >= CONFIG.groundY) {
    ball.y = CONFIG.groundY - ball.r;
    if (Math.abs(ball.vy) > CONFIG.ballGroundBounceMin) {
      ball.vy = -Math.abs(ball.vy) * CONFIG.ballGroundBounce;
      events.push({ type: 'ground-bounce' });
    } else {
      ball.vy = 0;
      ball.vx *= 0.82;
    }
    ball.groundFrames++;
    if (ball.groundFrames > CONFIG.groundRetrievalFrames) events.push({ type: 'retrieve' });
  } else {
    ball.groundFrames = 0;
  }

  // Safety net: never leave the ball loose forever.
  if (ball.age > CONFIG.ballMaxAge) events.push({ type: 'retrieve' });
  return events;
}
