// Enemy — 敌机实体（§4.3 行为规格 / §8.3 契约）
// 类型：small(低HP/快速/直线或轻微曲线) / medium(中HP/可射击/瞄准或三向) /
//       elite(高HP/复杂移动/曲线或追踪)。
// §8.3: update(dt, context) / takeDamage(amount) / destroy(reason)

import { GAME_CONFIG, BulletOwner } from '../config/gameConfig.js';
import { Bullet } from './Bullet.js';
import { nextId, isOffscreen, vectorFromAngle, angleTo, weightedPick, randRange } from '../utils/math.js';
import { hitboxAt } from '../utils/collision.js';

export class Enemy {
  /**
   * @param {'small'|'medium'|'elite'} type 敌机类型
   * @param {object} config GAME_CONFIG
   * @param {object} opts 覆盖项 { x, y, hpMul, speedMul }
   */
  constructor(type, config = GAME_CONFIG, opts = {}) {
    const def = config.enemies[type];
    this.type = type;
    this.config = config;
    this.def = def;
    this.id = nextId('enemy');
    this.width = def.width;
    this.height = def.height;
    // 难度倍率（§5.3）作用于配置
    this.hpMul = opts.hpMul ?? 1;
    this.speedMul = opts.speedMul ?? 1;
    this.hp = Math.round(def.hp * this.hpMul);
    this.hpMax = this.hp;
    this.speed = def.speed * this.speedMul;
    this.score = def.score; // §5.2
    this.x = opts.x ?? 0;
    this.y = opts.y ?? -this.height;
    this.active = true;
    this.phase = randRange(0, Math.PI * 2); // 曲线/摇摆相位
    this.fireTimer = def.fireRateMs ? randRange(def.fireRateMs * 0.5, def.fireRateMs) : 0;
    this.movement = def.movement || 'straight';
    this.scored = false; // §SCR-001 同一敌人死亡只计分一次
  }

  getHitbox() {
    return { x: this.x, y: this.y, width: this.width, height: this.height };
  }

  /** §COL-001：扣血；HP<=0 触发死亡流程。 */
  takeDamage(amount) {
    if (!this.active) return false;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.destroy('hp0');
      return true;
    }
    return false;
  }

  /**
   * §8.3 destroy(reason)：标记死亡。一次性副作用（得分/爆炸）由
   * Game/CollisionManager 通过 active 标记执行，不在此重复计分。
   */
  destroy(reason) {
    this.active = false;
    this.deathReason = reason;
  }

  isDead() {
    return !this.active;
  }

  /**
   * 帧更新（§10.2 顺序 4）。
   * ctx: { game } 用于获取玩家位置与发射子弹。
   */
  update(dt, ctx = {}) {
    if (!this.active) return;
    const dtSec = dt / 1000;
    this.updateMovement(dt, dtSec, ctx);

    // §ENM-002/003 主动射击
    if (this.def.fireRateMs) {
      this.fireTimer -= dt;
      if (this.fireTimer <= 0 && this.isOnScreen()) {
        this.shoot(ctx);
        this.fireTimer = this.def.fireRateMs * this._fireRateMul(ctx);
      }
    } else if (this.def.fireChance && Math.random() < this.def.fireChance && this.isOnScreen()) {
      // small 低频单发
      this.shoot(ctx);
    }

    if (isOffscreen(this)) this.active = false; // §ENM-004 离屏回收
  }

  _fireRateMul(ctx) {
    const diff = ctx && ctx.game ? ctx.game.difficulty : 1;
    return Math.max(0.35, 1 - (diff - 1) * this.config.difficulty.enemyFireRateMultiplier);
  }

  isOnScreen() {
    return this.y + this.height > 0 && this.y < this.config.height;
  }

  /** 各类移动（§4.3）。 */
  updateMovement(dt, dtSec, ctx) {
    const def = this.def;
    switch (this.movement) {
      case 'zigzag': {
        // 水平正弦摆动 + 下落
        this.phase += dtSec * 3;
        this.y += this.speed * dtSec;
        this.x += Math.sin(this.phase) * 60 * dtSec;
        break;
      }
      case 'curve': {
        // 曲线（S 形）下落
        this.phase += dtSec * 2;
        this.y += this.speed * dtSec;
        this.x += Math.sin(this.phase) * 90 * dtSec;
        break;
      }
      case 'tracking': {
        // 追踪玩家水平位置（§ENM-003）
        const player = ctx && ctx.game ? ctx.game.player : null;
        this.y += this.speed * dtSec;
        if (player) {
          const dx = player.x - this.x;
          this.x += Math.sign(dx) * Math.min(Math.abs(dx) * 2 * dtSec, this.speed * 0.8 * dtSec);
        }
        break;
      }
      case 'dive': {
        // 俯冲：先直线下落，接近玩家水平后加速
        this.phase += dtSec;
        this.y += this.speed * (1 + this.phase) * 0.6 * dtSec;
        break;
      }
      case 'straight':
      default: {
        this.y += this.speed * dtSec;
        break;
      }
    }
  }

  /**
   * 发射子弹。pattern: aim(瞄准) | triple(三向) | fan(扇形) | burst(连射) | single
   * @returns {Bullet[]}
   */
  shoot(ctx) {
    if (!this.active) return [];
    const game = ctx && ctx.game;
    const player = game ? game.player : null;
    const bullets = [];
    const speedMul = (game ? game.difficulty : 1) * 0.6;
    const baseSpeed = this.config.enemyBullet.speed * speedMul;
    const cx = this.x + this.width / 2;
    const cy = this.y + this.height;

    const pattern = this.def.firePattern || 'single';
    let shots = [];
    if (pattern === 'aim' && player) {
      const ang = angleTo({ x: cx, y: cy }, player); // 瞄准玩家（§ENM-002）
      shots = [ang];
    } else if (pattern === 'triple') {
      shots = [168, 180, 192]; // 三向（180° 基准朝下，bug 修复：此前固定角度朝上）
    } else if (pattern === 'fan') {
      shots = [160, 170, 180, 190, 200]; // 扇形（180° 基准朝下，§ENM-003）
    } else {
      shots = [180]; // 单发朝下
    }

    for (const ang of shots) {
      const v = vectorFromAngle(ang, baseSpeed);
      const b = new Bullet({
        owner: BulletOwner.ENEMY,
        x: cx - this.config.enemyBullet.width / 2,
        y: cy - this.config.enemyBullet.height / 2,
        vx: v.vx,
        vy: v.vy,
      });
      bullets.push(b);
      if (game) game.addEnemyBullet(b);
    }
    return bullets;
  }

  /** 掉落判定：返回道具类型或 null（§COL-004/PWR，M4 使用）。 */
  rollDrop() {
    const def = this.def;
    if (!def.drop || !def.drop.chance) return null;
    if (Math.random() > def.drop.chance) return null;
    return weightedPick(this.config.powerUps.weights);
  }

  render(ctx) {
    if (!this.active) return;
    const colorMap = { small: '#ff8a65', medium: '#ba68c8', elite: '#ef5350' };
    ctx.fillStyle = colorMap[this.type] || '#ff8a65';
    ctx.fillRect(this.x, this.y, this.width, this.height);
    // 简易机翼
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(this.x + this.width * 0.25, this.y + this.height * 0.4, this.width * 0.5, this.height * 0.35);
  }
}
