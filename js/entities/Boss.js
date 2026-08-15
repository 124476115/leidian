// Boss — Boss 实体（§8.3 Boss extends Enemy / §6.2 BossState / §BOS-001~004）
// 状态机：ENTER → ATTACK_1 <-> MOVE → (hp<=50%) RAGE/ATTACK_2 → (hp<=0) DEAD
// §BOS-003：至少 2 个攻击 Phase；HP<=50% 切入高压阶段。

import { Enemy } from './Enemy.js';
import { GAME_CONFIG, BossState, BulletOwner } from '../config/gameConfig.js';
import { Bullet } from './Bullet.js';
import { StateMachine } from '../core/StateMachine.js';
import { nextId, vectorFromAngle, angleTo } from '../utils/math.js';

const BOSS_TRANSITIONS = {
  ENTER: ['ATTACK_1'],
  // §6.2：ATTACK_1 <-> MOVE；hp<=50% 时可从两者切入 RAGE
  ATTACK_1: ['MOVE', 'RAGE'],
  MOVE: ['ATTACK_1', 'RAGE'],
  RAGE: ['ATTACK_2'],
  ATTACK_2: ['RAGE', 'DEAD'],
  DEAD: [],
};

export class Boss extends Enemy {
  constructor(config = GAME_CONFIG, opts = {}) {
    const bossCfg = config.boss;
    // 复用 Enemy 构造，Boss 特殊字段在下方覆盖
    super('elite', config, { hpMul: 1, speedMul: 1 });
    this.type = 'boss';
    this.id = nextId('boss');
    this.bossCfg = bossCfg;
    this.config = config;
    this.hp = opts.hp ?? bossCfg.hp;
    this.hpMax = this.hp;
    this.score = bossCfg.score; // §5.2 10000
    this.width = bossCfg.width;
    this.height = bossCfg.height;
    this.x = opts.x ?? (config.width - bossCfg.width) / 2;
    this.y = opts.y ?? -bossCfg.height;
    this.active = true;
    this.scored = false;
    this.phase = 0; // 0=第一阶段(§BOS-003)，HP<=50% → 1
    this.state = new StateMachine(BossState.ENTER, BOSS_TRANSITIONS);
    this.attackTimer = 0;
    this.enterTimer = bossCfg.enterMs;
    this.moveDir = 1;
  }

  /** §BOS-002：血条同步用（Game.renderHud 直接读 hp/hpMax）。 */

  /** §BOS-003 阶段切换：HP<=50% 且未进入高压阶段时触发。幂等。 */
  updatePhase() {
    if (this.state.is(BossState.DEAD)) return false;
    const threshold = this.bossCfg.phaseThreshold * this.hpMax; // 50%
    if (this.hp <= threshold) {
      if (this.phase === 0) {
        this.phase = 1;
        // 切入高压阶段
        if (this.state.current === BossState.ATTACK_1 || this.state.current === BossState.MOVE) {
          this.state.transitionTo(BossState.RAGE);
        }
        return true;
      }
    }
    return false;
  }

  isDead() {
    return !this.active || this.hp <= 0;
  }

  /** §8.4 Boss HitBox 缩小（hitboxScale 0.8），中心对齐 */
  getHitbox() {
    const s = this.bossCfg.hitboxScale;
    const w = this.width * s;
    const h = this.height * s;
    return {
      x: this.x + (this.width - w) / 2,
      y: this.y + (this.height - h) / 2,
      width: w,
      height: h,
    };
  }

  destroy(reason) {
    this.active = false;
    this.deathReason = reason;
  }

  takeDamage(amount) {
    if (!this.active) return false;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.destroy('hp0');
      return true;
    }
    return false;
  }

  update(dt, ctx = {}) {
    if (!this.active) return;
    const dtSec = dt / 1000;

    switch (this.state.current) {
      case BossState.ENTER: {
        // §BOS-001 入场：下降到战斗位置
        this.enterTimer -= dt;
        const targetY = 90;
        this.y += (targetY - this.y) * Math.min(1, dtSec * 2);
        this.x += Math.sin(this.phase * 0.5) * 0.2;
        if (this.enterTimer <= 0 || this.y >= targetY - 2) {
          this.state.transitionTo(BossState.ATTACK_1);
        }
        break;
      }
      case BossState.ATTACK_1:
      case BossState.ATTACK_2:
      case BossState.RAGE: {
        this._attack(dt, ctx);
        // 水平巡航（§6.2 ATTACK <-> MOVE）
        this.x += this.moveDir * this.bossCfg.moveSpeed * dtSec;
        if (this.x < 10) this.moveDir = 1;
        if (this.x + this.width > this.config.width - 10) this.moveDir = -1;
        break;
      }
      case BossState.MOVE: {
        // 转向躲避（简化：垂直小幅移动）
        this.x += this.moveDir * this.bossCfg.moveSpeed * dtSec;
        break;
      }
      case BossState.DEAD:
      default:
        break;
    }
  }

  _attack(dt, ctx) {
    const game = ctx && ctx.game;
    const rage = this.state.is(BossState.RAGE) || this.state.is(BossState.ATTACK_2);
    const fireRate = rage ? this.bossCfg.attack2.fireRateMs : this.bossCfg.attack1.fireRateMs;
    this.attackTimer -= dt;
    if (this.attackTimer > 0) return;
    this.attackTimer = fireRate;

    const cx = this.x + this.width / 2;
    const cy = this.y + this.height;
    const baseSpeed = this.config.enemyBullet.speed * 0.9;
    const player = game ? game.player : null;

    const shots = [];
    if (rage) {
      // ATTACK_2 扇形连射（高压弹幕）。180° 基准朝下（bug 修复：此前固定角度朝上全错）
      for (let a = -40; a <= 40; a += 10) shots.push(180 + a);
    } else {
      // ATTACK_1 瞄准三向
      const aim = player ? angleTo({ x: cx, y: cy }, player) : 0;
      shots.push(aim - 12, aim, aim + 12);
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
      if (game) game.addEnemyBullet(b);
    }
  }

  render(ctx) {
    if (!this.active) return;
    // Boss 大型机体（占位图形）
    ctx.fillStyle = this.phase === 1 ? '#b71c1c' : '#4a148c';
    ctx.fillRect(this.x, this.y, this.width, this.height);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(this.x + 10, this.y + 10, this.width - 20, this.height - 20);
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(this.x + this.width / 2, this.y + this.height / 2, 14, 0, Math.PI * 2);
    ctx.fill();
  }
}
