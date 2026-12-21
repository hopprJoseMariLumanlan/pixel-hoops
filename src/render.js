import { CONFIG, levelConfig } from './config.js';
import { hoopGeometry } from './entities.js';
import { PAL } from './palette.js';

export class Renderer {
  constructor(canvas, spriteAssets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.sprites = spriteAssets;
  }

  drawText(text, x, y, color = PAL.white, size = 8, align = 'left') {
    const ctx = this.ctx;
    ctx.font = `bold ${size}px "Courier New", monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.fillStyle = PAL.black;
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  drawBall(ball) {
    const ctx = this.ctx;
    const { x, y, r } = ball;
    ctx.fillStyle = PAL.black;
    ctx.beginPath(); ctx.arc(x, y, r + 1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FF8C00';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PAL.black; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
    ctx.fillStyle = PAL.yellow;
    ctx.fillRect(x - 1, y - r, 2, 2);
  }

  drawHoop(level) {
    const ctx = this.ctx;
    const hoop = hoopGeometry(level);
    // Pole
    ctx.fillStyle = PAL.darkGray;
    ctx.fillRect(hoop.boardX + 4, hoop.boardY + hoop.boardH, 3, CONFIG.groundY - (hoop.boardY + hoop.boardH));
    // Backboard
    ctx.fillStyle = PAL.black;
    ctx.fillRect(hoop.boardX - 1, hoop.boardY - 1, hoop.boardW + 2, hoop.boardH + 2);
    ctx.fillStyle = PAL.board;
    ctx.fillRect(hoop.boardX, hoop.boardY, hoop.boardW, hoop.boardH);
    ctx.fillStyle = PAL.red;
    ctx.fillRect(hoop.boardX + 1, hoop.boardY + 4, hoop.boardW - 2, 1);
    ctx.fillRect(hoop.boardX + 1, hoop.boardY + 9, hoop.boardW - 2, 1);
    // Rim
    ctx.fillStyle = PAL.black;
    ctx.fillRect(hoop.rimLeft - 1, hoop.rimY - 1, (hoop.rimRight - hoop.rimLeft) + 2, 2);
    ctx.fillStyle = PAL.rim;
    ctx.fillRect(hoop.rimLeft, hoop.rimY, hoop.rimRight - hoop.rimLeft, 1);
    // Net
    ctx.strokeStyle = PAL.white; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hoop.rimLeft + 2, hoop.rimY + 1); ctx.lineTo(hoop.rimLeft + 5, hoop.rimY + 9);
    ctx.moveTo(hoop.rimLeft + 6, hoop.rimY + 1); ctx.lineTo(hoop.rimLeft + 6, hoop.rimY + 9);
    ctx.moveTo(hoop.rimRight - 2, hoop.rimY + 1); ctx.lineTo(hoop.rimRight - 5, hoop.rimY + 9);
    ctx.moveTo(hoop.rimRight - 6, hoop.rimY + 1); ctx.lineTo(hoop.rimRight - 6, hoop.rimY + 9);
    ctx.stroke();
  }

  drawSprite(img, x, y) {
    this.ctx.drawImage(img, Math.round(x), Math.round(y));
  }

  drawScene(game) {
    const ctx = this.ctx;
    const { width: W, height: H, groundY: GROUND_Y } = CONFIG;
    ctx.save();
    if (game.shake > 0) ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);

    // Sky & sun (per-level theme from LEVELS data)
    ctx.fillStyle = levelConfig(game.level).sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PAL.yellow;
    ctx.fillRect(14, 12, 10, 10); ctx.fillRect(16, 10, 6, 14); ctx.fillRect(12, 14, 14, 6);

    // Clouds
    ctx.fillStyle = PAL.cloud;
    game.clouds.forEach((c) => {
      ctx.fillRect(c.x, c.y, 18, 5);
      ctx.fillRect(c.x + 4, c.y - 3, 10, 3);
      ctx.fillRect(c.x + 2, c.y + 5, 14, 2);
    });

    // Distant stands + crowd
    ctx.fillStyle = '#2A3A8C'; ctx.fillRect(0, 150, W, 24);
    ctx.fillStyle = '#4A6AC8'; ctx.fillRect(0, 150, W, 3);
    for (let i = 0; i < 64; i++) {
      const cx = (i * 17 + game.frame / 4) % W;
      const cy = 158 + ((i * 7) % 14);
      ctx.fillStyle = ['#FF8C00', '#F8F8F8', '#E80000', '#00A800', '#FFC800'][i % 5];
      ctx.fillRect(cx, cy, 2, 2);
    }

    // Court
    ctx.fillStyle = levelConfig(game.level).court;
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = PAL.courtLight; ctx.fillRect(0, GROUND_Y, W, 2);
    ctx.fillStyle = PAL.courtDark; ctx.fillRect(0, H - 4, W, 4);
    ctx.fillStyle = PAL.line;
    ctx.fillRect(0, GROUND_Y + 12, W, 1);
    ctx.fillRect(96, GROUND_Y, 1, H - GROUND_Y);
    ctx.strokeStyle = PAL.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(232, GROUND_Y, 112, Math.PI, Math.PI * 1.72); ctx.stroke();
    this.drawText('PIXEL HOOPS', 8, GROUND_Y + 16, 'rgba(255,255,255,0.55)', 8);

    // Hoop, defender/player(s), ball, particles. In 2P mode
    // (game.players) draw both players — P2 uses the defender
    // sprite asset as a distinct look — and skip the defender.
    this.drawHoop(game.level);
    if (game.players) {
      this.drawSprite(
        game.players[0].facing < 0 ? this.sprites.player.flipped : this.sprites.player.normal,
        game.players[0].x, game.players[0].y,
      );
      this.drawSprite(this.sprites.defender, game.players[1].x, game.players[1].y);
    } else {
      this.drawSprite(this.sprites.defender, game.defender.x, game.defender.y);
      if (game.defender.jumpTimer > 4 && game.defender.jumpTimer < 8) {
        this.drawText('!', game.defender.x + 5, game.defender.y - 8, PAL.yellow, 8, 'center');
      }
      this.drawSprite(
        game.player.facing < 0 ? this.sprites.player.flipped : this.sprites.player.normal,
        game.player.x, game.player.y,
      );
    }
    this.drawBall(game.ball);
    game.particles.list.forEach((p) => { ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, 2, 2); });

    ctx.restore();

    // Scoreboard bar
    ctx.fillStyle = PAL.black; ctx.fillRect(0, 0, W, 20);
    ctx.fillStyle = PAL.red; ctx.fillRect(0, 20, W, 2);
    if (game.players) {
      const s = game.scores || [0, 0];
      this.drawText(`P1 ${String(s[0]).padStart(2, '0')} - P2 ${String(s[1]).padStart(2, '0')}`, 6, 6, PAL.yellow, 8);
    } else {
      this.drawText('SCORE ' + String(game.score).padStart(3, '0'), 6, 6, PAL.yellow, 8);
    }
    this.drawText('TIME ' + String(Math.max(0, Math.ceil(game.timer))).padStart(2, '0'), 108, 6, PAL.white, 8, 'center');
    this.drawText(`LV ${game.level}  ${game.makes}/${game.shots}`, W - 6, 6, PAL.white, 8, 'right');

    if (game.flashTimer > 0) this.drawText(game.flashMsg, W / 2, 34, PAL.yellow, 12, 'center');
    if (game.streak >= 2 && game.state === 'playing') {
      this.drawText('STREAK x' + game.streak + ' 🔥', W / 2, 50, PAL.pink, 8, 'center');
    }
  }

  drawTitle(game) {
    const { width: W, height: H } = CONFIG;
    this.drawScene(game);
    this.ctx.fillStyle = 'rgba(0,0,0,0.72)';
    this.ctx.fillRect(0, 24, W, H - 44);
    this.drawText('PIXEL HOOPS', W / 2, 42, PAL.yellow, 20, 'center');
    this.drawText('8-BIT BASKETBALL', W / 2, 68, PAL.sky, 10, 'center');
    this.drawText('◀ ▶  MOVE', W / 2, 96, PAL.white, 8, 'center');
    this.drawText('▲ / SPACE  JUMP', W / 2, 108, PAL.white, 8, 'center');
    this.drawText('X  SHOOT  (3 PTS BEHIND ARC)', W / 2, 120, PAL.white, 8, 'center');
    this.drawText('DODGE THE DEFENDER!', W / 2, 136, PAL.pink, 8, 'center');
    if ((game.frame >> 5) % 2 === 0) this.drawText('▶ PRESS ENTER TO PLAY ◀', W / 2, 160, PAL.yellow, 10, 'center');
    this.drawText('BEST: ' + game.best, W / 2, 182, PAL.white, 8, 'center');
  }

  drawGameOver(game) {
    const { width: W, height: H } = CONFIG;
    this.drawScene(game);
    this.ctx.fillStyle = 'rgba(0,0,0,0.75)';
    this.ctx.fillRect(0, 24, W, H - 44);
    this.drawText('FULL TIME!', W / 2, 42, PAL.red, 18, 'center');
    if (game.players && game.winner !== null && game.winner !== undefined) {
      const s = game.scores || [0, 0];
      const verdict = game.winner === 0 ? 'P1 WINS!' : game.winner === 1 ? 'P2 WINS!' : 'DRAW!';
      this.drawText(verdict, W / 2, 72, PAL.yellow, 16, 'center');
      this.drawText(`P1 ${String(s[0]).padStart(2, '0')} - P2 ${String(s[1]).padStart(2, '0')}`, W / 2, 100, PAL.white, 10, 'center');
      if ((game.frame >> 5) % 2 === 0) this.drawText('PRESS ENTER TO PLAY AGAIN', W / 2, 146, PAL.yellow, 10, 'center');
      return;
    }
    this.drawText('SCORE: ' + game.score, W / 2, 72, PAL.yellow, 12, 'center');
    this.drawText('MAKES: ' + game.makes + ' / ' + game.shots, W / 2, 92, PAL.white, 10, 'center');
    const acc = game.shots ? Math.round(game.makes / game.shots * 100) : 0;
    this.drawText('ACCURACY: ' + acc + '%', W / 2, 106, PAL.white, 10, 'center');
    this.drawText('BEST: ' + game.best + (game.newRecord ? '  ★ NEW RECORD! ★' : ''), W / 2, 120, PAL.yellow, 10, 'center');
    if ((game.frame >> 5) % 2 === 0) this.drawText('PRESS ENTER TO PLAY AGAIN', W / 2, 146, PAL.yellow, 10, 'center');
  }

  draw(game) {
    const ctx = this.ctx;
    ctx.fillStyle = PAL.black;
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
    if (game.state === 'title') this.drawTitle(game);
    else if (game.state === 'gameover') this.drawGameOver(game);
    else this.drawScene(game);
    if (game.state === 'paused') {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
      this.drawText('PAUSED', CONFIG.width / 2, 100, PAL.yellow, 16, 'center');
      this.drawText('PRESS P TO RESUME', CONFIG.width / 2, 122, PAL.white, 8, 'center');
    }
  }
}
