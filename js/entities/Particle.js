// Particle — 特效粒子（§5.4 预算 ≤500，M6 渲染优化）
import { GAME_CONFIG } from '../config/gameConfig.js';
import { nextId, randRange } from '../utils/math.js';

export class Particle {
  constructor({ x, y, vx = 0, vy = 0, lifeMs = 400, color = '#ffaa44', size = 4, config = GAME_CONFIG }) {
    this.id = nextId('pt');
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = lifeMs;
    this.maxLife = lifeMs;
    this.color = color;
    this.size = size;
    this.active = true;
  }

  /** 爆炸粒子工厂（§粒子预算） */
  static explosion(x, y, count, config = GAME_CONFIG) {
    const n = Math.min(count, config.particles.max);
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      const ang = randRange(0, Math.PI * 2);
      const spd = randRange(40, 220);
      parts.push(
        new Particle({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          lifeMs: randRange(180, config.particles.explosionLifeMs),
          color: i % 2 === 0 ? '#ffaa44' : '#ffdd77',
          size: randRange(2, 6),
        }),
      );
    }
    return parts;
  }

  update(dt) {
    if (!this.active) return;
    this.life -= dt;
    if (this.life <= 0) {
      this.active = false;
      return;
    }
    const dtSec = dt / 1000;
    this.x += this.vx * dtSec;
    this.y += this.vy * dtSec;
    this.vx *= 0.99;
    this.vy *= 0.99;
  }

  render(ctx) {
    if (!this.active) return;
    const alpha = Math.max(0, this.life / this.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = this.color;
    ctx.fillRect(this.x - this.size / 2, this.y - this.size / 2, this.size, this.size);
    ctx.globalAlpha = 1;
  }
}
