// Player — 玩家实体（§8.2 契约）
// 状态与规则见 §4.1。位置以 HitBox 中心 (x, y) 表示；
// HitBox 小于视觉尺寸（§8.4）。
//
// 契约要点：
//  - move(dx, dy, dt): 速度 × deltaTime 位移（§PLY-001）
//  - 边界：HitBox 始终位于逻辑画布内（§PLY-002）
//  - takeDamage(amount): 无敌/死亡时返回 false 且不扣生命（§PLY-004）

import { GAME_CONFIG } from '../config/gameConfig.js';
import { clamp } from '../utils/math.js';

export class Player {
  constructor(config = GAME_CONFIG) {
    this.config = config;
    this.p = config.player;
    this.active = true;
    // 中心坐标
    this.x = config.player.spawn.x;
    this.y = config.player.spawn.y;
    this.life = 0;
    this.maxLife = 0;
    this.weaponLevel = 1;
    this.maxWeaponLevel = config.player.maxWeaponLevel; // 8（HUD 显示用）
    this.score = 0;
    this.bombs = 0; // 炸弹数量（新增，上限 maxBombs）
    this.maxBombs = config.player.maxBombs; // 3
    this.invincibleTimer = 0; // ms
    this.shieldTimer = 0; // ms（§PWR-003）
    this.fireTimer = 0; // ms 自动射击计时
    this.fireMode = config.player.fireMode;
    this.weaponSystem = null; // M2 注入
    this.reset();
  }

  /** HitBox（AABB，中心对齐） */
  getHitbox() {
    const hb = this.p.hitbox;
    return {
      x: this.x - hb.width / 2,
      y: this.y - hb.height / 2,
      width: hb.width,
      height: hb.height,
    };
  }

  /** 视觉矩形（中心对齐，大于 HitBox） */
  getVisualRect() {
    const v = this.p.visual;
    return { x: this.x - v.width / 2, y: this.y - v.height / 2, width: v.width, height: v.height };
  }

  /** §4.1 默认值：life=3, weaponLevel=1, 出生点 */
  reset() {
    this.active = true;
    this.x = this.config.player.spawn.x;
    this.y = this.config.player.spawn.y;
    this.life = this.p.life; // 3
    this.maxLife = this.p.maxLife; // 5
    this.weaponLevel = 1;
    this.bombs = this.config.player.startBombs; // 开局提供炸弹（§2026-08-15：初始化即给满）
    this.invincibleTimer = 0;
    this.shieldTimer = 0;
    this.fireTimer = 0;
  }

  /** 移动；dx/dy ∈ [-1,1]，dt 单位 ms。返回实际位移后的位置。 */
  move(dx, dy, dt) {
    const dtSec = dt / 1000;
    this.x += dx * this.p.speed * dtSec;
    this.y += dy * this.p.speed * dtSec;
    this._clampToWorld();
    return { x: this.x, y: this.y };
  }

  /** §PLY-002：HitBox 不得离开逻辑游戏区域 */
  _clampToWorld() {
    const hb = this.p.hitbox;
    const world = this.config;
    this.x = clamp(this.x, hb.width / 2, world.width - hb.width / 2);
    this.y = clamp(this.y, hb.height / 2, world.height - hb.height / 2);
  }

  /**
   * §PLY-004/COL-002/COL-003：受击。
   * @returns {boolean} 本次是否实际造成伤害（无敌/死亡时为 false）
   */
  takeDamage(amount = 1) {
    if (!this.active) return false;
    if (this.isInvincible()) return false; // 同一无敌窗口内不重复扣命
    this.life -= amount;
    this.invincibleTimer = this.p.invincibleMs;
    return true;
  }

  isInvincible() {
    return this.invincibleTimer > 0 || this.shieldTimer > 0;
  }

  isDead() {
    return this.life <= 0;
  }

  /** §PLY-003：射击。由 WeaponSystem 依据配置表产生弹型（§8.5）。 */
  shoot(now = 0) {
    if (!this.weaponSystem) return [];
    return this.weaponSystem.fire(this, this.weaponLevel, now);
  }

  upgradeWeapon() {
    if (this.weaponLevel < this.p.maxWeaponLevel) {
      this.weaponLevel += 1;
      return true;
    }
    return false; // §WPN-002 满级（由调用方转换奖励）
  }

  addLife() {
    if (this.life >= this.maxLife) return false; // 满命转换奖励
    this.life += 1;
    return true;
  }

  /** 炸弹拾取：+1，上限 maxBombs（3）。满额返回 false（由调用方转换奖励）。 */
  addBomb() {
    if (this.bombs >= this.maxBombs) return false;
    this.bombs += 1;
    return true;
  }

  /**
   * 帧更新（§10.2 顺序 2）。
   * ctx: { input, now, weaponSystem? }
   */
  update(dt, ctx = {}) {
    if (!this.active) return;
    // 无敌/护盾计时
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);

    // 移动（读取按键状态，按住连续移动 §PLY-001）
    const input = ctx.input;
    if (input) {
      const vec = input.getMovementVector();
      if (vec.x !== 0 || vec.y !== 0) this.move(vec.x, vec.y, dt);
    }

    // 自动射击（§PLY-003 fireMode AUTO）
    if (this.fireMode === 'AUTO') {
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.weaponSystem = this.weaponSystem || ctx.weaponSystem || null;
        this.shoot(ctx.now || 0);
        this.fireTimer = this.p.fireRateMs;
      }
    }
  }

  render(ctx) {
    const v = this.getVisualRect();
    ctx.save();
    // 无敌闪烁（§PLY-004 视觉反馈）
    if (this.invincibleTimer > 0 && Math.floor(this.invincibleTimer / 120) % 2 === 0) {
      ctx.globalAlpha = 0.4;
    }
    // 护盾光环（§PWR-003）
    if (this.shieldTimer > 0) {
      ctx.strokeStyle = '#66ccff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.p.visual.width * 0.8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#4fc3f7';
    // 简易战机绘制（向上）
    ctx.beginPath();
    ctx.moveTo(v.x + v.width / 2, v.y);
    ctx.lineTo(v.x + v.width * 0.85, v.y + v.height);
    ctx.lineTo(v.x + v.width * 0.15, v.y + v.height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
