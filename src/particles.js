import { PAL } from './palette.js';

// Pooled particles: dead particles are recycled instead of
// allocating a new object per burst, and update() works in place
// instead of allocating a filtered array every frame.
export class Particles {
  constructor() {
    this.list = [];
    this.pool = [];
  }

  reset() {
    this.list.length = 0;
  }

  burst(x, y, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const p = this.pool.pop() || {};
      p.x = x; p.y = y;
      p.vx = (Math.random() - 0.5) * 3.4;
      p.vy = -Math.random() * 3 - 0.5;
      p.life = 28 + Math.random() * 14;
      p.color = Math.random() < 0.5 ? color : PAL.yellow;
      this.list.push(p);
    }
  }

  update() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life--;
      if (p.life <= 0) {
        this.list.splice(i, 1);
        this.pool.push(p);
      }
    }
  }
}
