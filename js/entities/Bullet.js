// Bullet — 子弹实体（§9.3 Bullet 数据 / §BLT-001/002）
// 字段：owner(PLAYER|ENEMY), vx/vy(px/s), damage(>0), pierce(剩余穿透次数,默认0),
//       active(离屏或命中后关闭)。
import { GAME_CONFIG, BulletOwner } from '../config/gameConfig.js';
import { nextId, isOffscreen } from '../utils/math.js';

export class Bullet {
  constructor(opts) {
    const cfg = GAME_CONFIG;
    const isPlayer = opts.owner === BulletOwner.PLAYER;
    this.id = nextId('blt');
    this.owner = opts.owner;
    this.x = opts.x;
    this.y = opts.y;
    this.vx = opts.vx || 0;
    this.vy = opts.vy || 0;
    this.damage = opts.damage ?? (isPlayer ? cfg.playerBullet.damage : cfg.enemyBullet.damage);
    this.pierce = opts.pierce ?? 0; // 允许穿透的剩余次数（§9.3）
    this.width = opts.width || (isPlayer ? cfg.playerBullet.width : cfg.enemyBullet.width);
    this.height = opts.height || (isPlayer ? cfg.playerBullet.height : cfg.enemyBullet.height);
    this.active = opts.active !== false;
    this.age = 0; // ms
    this.maxLifetimeMs = opts.maxLifetimeMs || cfg.enemyBullet.maxLifetimeMs;
  }

  update(dt) {
    if (!this.active) return;
    this.age += dt;
    const dtSec = dt / 1000;
    this.x += this.vx * dtSec;
    this.y += this.vy * dtSec;
    // §BLT-001/002：离屏后回收/销毁；兜底生命周期防无限存留
    if (isOffscreen(this) || this.age > this.maxLifetimeMs) {
      this.active = false;
    }
  }

  render(ctx) {
    if (!this.active) return;
    const isPlayer = this.owner === BulletOwner.PLAYER;
    ctx.fillStyle = isPlayer ? '#ffd54f' : '#ff5252';
    if (isPlayer) {
      // 玩家子弹：纵向椭圆
      ctx.beginPath();
      ctx.ellipse(this.x + this.width / 2, this.y + this.height / 2, this.width / 2, this.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 敌方子弹：圆点
      ctx.beginPath();
      ctx.arc(this.x + this.width / 2, this.y + this.height / 2, this.width / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
