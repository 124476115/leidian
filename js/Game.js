// Game — 生命周期编排（§8.1 / §7.1 设计原则）
// Game 负责编排，不承载具体敌人/武器规则；跨实体规则由 System 管理。
// 状态机遵循 §6.1，转换必须幂等。

import { GAME_CONFIG, GameState, computeDifficulty } from './config/gameConfig.js';
import { StateMachine } from './core/StateMachine.js';
import { InputManager } from './core/InputManager.js';
import { StorageAdapter } from './core/StorageAdapter.js';
import { AudioManager } from './core/AudioManager.js';
import { ResourceManager } from './core/ResourceManager.js';
import { Player } from './entities/Player.js';
import { Particle } from './entities/Particle.js';
import { WeaponSystem } from './systems/WeaponSystem.js';
import { EnemySpawner } from './systems/EnemySpawner.js';
import { StageManager } from './systems/StageManager.js';
import { CollisionManager } from './systems/CollisionManager.js';

// §6.1 GameState 允许转换表
const GAME_TRANSITIONS = {
  MENU: ['PLAYING'],
  PLAYING: ['PAUSED', 'BOSS', 'GAME_OVER'],
  PAUSED: ['PLAYING', 'BOSS'],
  BOSS: ['PAUSED', 'VICTORY', 'GAME_OVER'],
  GAME_OVER: ['PLAYING', 'MENU'],
  VICTORY: ['PLAYING', 'MENU'],
};

export class Game {
  /**
   * @param {object} opts 可注入依赖以便单测（§NFR-004 可维护性）
   *  - canvas, input, storage, audio, resource, weaponSystem, spawner, stage, collision
   */
  constructor(opts = {}) {
    this.config = opts.config || GAME_CONFIG;
    this.canvas = opts.canvas || null;
    this.input = opts.input || new InputManager();
    this.storage = opts.storage || new StorageAdapter();
    this.audio = opts.audio || new AudioManager();
    this.resource = opts.resource || new ResourceManager();

    this.state = new StateMachine(GameState.MENU, GAME_TRANSITIONS);
    this.pausedFrom = null; // PAUSED 恢复来源（PLAYING / BOSS）

    this.player = null;
    this.enemies = [];
    this.playerBullets = [];
    this.enemyBullets = [];
    this.powerUps = [];
    this.particles = [];

    this.score = 0;
    this.elapsedMs = 0; // 本局累计时间
    this.highScore = 0;
    this.boss = null; // Boss 存活实例（§BOS-001 不重复创建）

    this._ui = opts.ui || null; // DOM UI 控制器（注入或由 init 绑定）
    this._settingsLoaded = false;
  }

  /** §SYS-001 init()：DOM 已加载；初始化 Canvas/输入/资源；进入 MENU。 */
  async init() {
    if (!this.canvas) {
      this.canvas = document.getElementById('gameCanvas');
    }
    const ctx = this.canvas ? this.canvas.getContext('2d') : null;
    if (!ctx) {
      // §12 Canvas 不支持：显示明确错误提示，不进入游戏循环
      if (this._ui) this._ui.showCanvasError();
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = ctx;

    // 资源加载失败不阻断（§12）
    try {
      await this.resource.loadImages();
    } catch {
      /* 继续 */
    }

    // 输入绑定
    this.input.bind();

    // DOM UI 绑定
    if (this._ui) this._ui.bind(this);

    // 子系统装配
    this.weaponSystem = this._inject('weaponSystem', () => new WeaponSystem(this.config));
    this.spawner = this._inject('spawner', () => new EnemySpawner(this.config));
    this.stage = this._inject('stage', () => new StageManager(this.config));
    this.collision = this._inject('collision', () => new CollisionManager());
    this.spawner.game = this;
    this.stage.game = this;
    this.weaponSystem.game = this;

    // 本地设置（§9.4/§SCR-002）
    const settings = this.storage.loadSettings();
    this.highScore = settings.highScore;
    this.audio.setMuted(!settings.soundEnabled);
    this._settingsLoaded = true;

    // 进入 MENU
    this.player = new Player(this.config);
    this.player.weaponSystem = this.weaponSystem;
    return this;
  }

  _inject(key, factory) {
    return this[key] || factory();
  }

  /** §SYS-002 start()：重置运行态并进入 PLAYING。 */
  start() {
    if (!this.state.in(GameState.MENU, GameState.GAME_OVER, GameState.VICTORY)) return false;
    this.resetRun();
    return this.state.transitionTo(GameState.PLAYING);
  }

  /** §SYS-004 restart()：Game Over/胜利后重新创建一局。 */
  restart() {
    if (!this.state.in(GameState.GAME_OVER, GameState.VICTORY, GameState.PLAYING)) return false;
    this.resetRun();
    return this.state.transitionTo(GameState.PLAYING);
  }

  /** 重置实体、计时器、分数、武器状态（§SYS-004）。 */
  resetRun() {
    this.player.reset();
    this.player.weaponLevel = 1;
    this.enemies = [];
    this.playerBullets = [];
    this.enemyBullets = [];
    this.powerUps = [];
    this.particles = [];
    this.boss = null;
    this.score = 0;
    this.elapsedMs = 0;
    this.spawner.reset();
    this.stage.reset();
  }

  /** §SYS-003 pause()：保存来源状态；停止逻辑更新。 */
  pause() {
    if (!this.state.in(GameState.PLAYING, GameState.BOSS)) return false;
    this.pausedFrom = this.state.current;
    return this.state.transitionTo(GameState.PAUSED);
  }

  /** §SYS-003 resume()：恢复到暂停前状态。 */
  resume() {
    if (!this.state.is(GameState.PAUSED)) return false;
    const target = this.pausedFrom === GameState.BOSS ? GameState.BOSS : GameState.PLAYING;
    this.pausedFrom = null;
    return this.state.transitionTo(target);
  }

  /** 回菜单（§6.1 GAME_OVER/VICTORY → MENU）。 */
  toMenu() {
    if (!this.state.in(GameState.GAME_OVER, GameState.VICTORY)) return false;
    return this.state.transitionTo(GameState.MENU);
  }

  /** Boss 触发（§BOS-001）。幂等：已有 Boss 时不重复。 */
  triggerBoss() {
    if (!this.state.is(GameState.PLAYING)) return false;
    if (this.boss && this.boss.active) return false;
    const boss = this.spawner.spawnBoss();
    this.boss = boss;
    return this.state.transitionTo(GameState.BOSS);
  }

  /**
   * §PLY-005/COL-002：玩家死亡 → GAME_OVER。幂等：仅触发一次（§6.1）。
   */
  gameOver() {
    if (!this.state.in(GameState.PLAYING, GameState.BOSS)) return false;
    if (!this.player.isDead()) return false;
    if (!this.state.transitionTo(GameState.GAME_OVER)) return false;
    // §SCR-002 结算最高分
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.storage.setHighScore(this.score);
    }
    this.audio.playSfx('gameover');
    return true;
  }

  /** §BOS-004 Boss 死亡 → VICTORY。幂等。 */
  victory() {
    if (!this.state.is(GameState.BOSS)) return false;
    if (!this.state.transitionTo(GameState.VICTORY)) return false;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.storage.setHighScore(this.score);
    }
    this.audio.playSfx('victory');
    return true;
  }

  isUpdatable() {
    return this.state.in(GameState.PLAYING, GameState.BOSS);
  }

  /** §5.3 当前难度：difficulty = 1 + gameTimeSeconds / 60 */
  get difficulty() {
    return computeDifficulty(this.elapsedMs / 1000);
  }

  /**
   * 炸弹（新增，2026-08-15）：Space 触发。
   * 清屏 = 销毁全部敌弹 + 普通敌机（计入得分/爆炸）；Boss 存活但弹幕被清。
   * @returns {boolean} 是否实际使用（无炸弹返回 false）
   */
  useBomb() {
    if (!this.player || this.player.bombs <= 0) return false;
    this.player.bombs -= 1;
    // 清空全部敌弹
    for (const b of this.enemyBullets) if (b.active) b.active = false;
    // 清屏普通敌机：未计分先计分，销毁并爆炸
    for (const e of this.enemies) {
      if (!e.active) continue;
      this.collision._scoreKill(this, e);
      this.collision._explosion(this, e);
      e.destroy('bomb');
    }
    // 屏幕冲击波粒子
    const w = this.config.width;
    const h = this.config.height;
    for (const p of Particle.explosion(w / 2, h / 2, this.config.particles.explosionCount, this.config)) {
      this.addParticle(p);
    }
    this.audio.playSfx('bomb');
    return true;
  }

  /** 每帧同步 DOM UI（菜单/暂停/结算覆盖层）。 */
  syncUi() {
    if (this._ui) this._ui.sync(this);
  }

  /** §NFR-006 可观察性：Debug Overlay / 开发日志可见的关键状态。 */
  getStats() {
    return {
      state: this.state.current,
      score: this.score,
      highScore: this.highScore,
      fps: this.fps || 0,
      enemies: this.enemies.length,
      playerBullets: this.playerBullets.length,
      enemyBullets: this.enemyBullets.length,
      particles: this.particles.length,
      difficulty: Math.round(this.difficulty * 100) / 100,
    };
  }

  /**
   * §8.1 update(dt)：更新实体、碰撞、关卡与清理（§10.2 顺序）。
   */
  update(dt) {
    // §SYS-003 暂停/继续：P/Esc 边沿在 PLAYING/PAUSED 间切换。
    // 主循环在暂停态仍会调用 update（见 main.js），此处先处理输入再门控逻辑。
    if (this.input.consumePause()) {
      if (this.state.is(GameState.PAUSED)) {
        this.resume();
      } else {
        this.pause();
      }
      return;
    }
    // 炸弹：Space 按下沿触发（§炸弹，一次按键一颗）
    if (this.input.consumeFireEdge()) {
      this.useBomb();
    }
    if (!this.isUpdatable()) return;
    this.elapsedMs += dt;

    // 2. 玩家
    this.player.update(dt, { input: this.input, now: this.elapsedMs, weaponSystem: this.weaponSystem });

    // 3. Stage / 生成
    this.stage.update(dt, this);
    this.spawner.update(dt, this);

    // 4. 敌人 / Boss
    for (const e of this.enemies) if (e.active) e.update(dt, { game: this });
    if (this.boss && this.boss.active) this.boss.update(dt, { game: this });

    // 5. 子弹 / 道具
    for (const b of this.playerBullets) if (b.active) b.update(dt);
    for (const b of this.enemyBullets) if (b.active) b.update(dt);
    for (const p of this.powerUps) if (p.active) p.update(dt);

    // 6. 碰撞
    this.collision.checkAll(this);

    // 7. 一次性事件（死亡、得分、掉落）由碰撞与实体处理

    // 8. 清理 inactive 对象
    this.cleanup();

    // 9. 粒子
    for (const pt of this.particles) if (pt.active) pt.update(dt);

    // 死亡检测（§PLY-005）
    this.gameOver();
    // Boss 阶段/胜利检测（§BOS-003/004）
    // 注意：Boss 被碰撞击杀时 active 已置 false，故此处不得以 active 作为门控，
    // 否则胜利流程永不触发。isDead() 已覆盖 hp<=0 / !active 两种情形。
    if (this.state.is(GameState.BOSS) && this.boss) {
      if (this.boss.active) this.boss.updatePhase();
      if (this.boss.isDead()) this._onBossDead();
    }
  }

  _onBossDead() {
    // §BOS-004：停止攻击、爆炸、进入结算
    this.boss.active = false;
    this.victory();
  }

  /** §10.2 步骤 8：回收离屏/死亡对象。 */
  cleanup() {
    this.enemies = this.enemies.filter((e) => e.active);
    this.playerBullets = this.playerBullets.filter((b) => b.active);
    this.enemyBullets = this.enemyBullets.filter((b) => b.active);
    this.powerUps = this.powerUps.filter((p) => p.active);
    this.particles = this.particles.filter((p) => p.active);
  }

  addEnemy(e) {
    if (this.enemies.length >= this.config.limits.enemies) return false; // §5.4 预算
    this.enemies.push(e);
    return true;
  }

  addPlayerBullet(b) {
    if (this.playerBullets.length >= this.config.limits.playerBullets) return false;
    this.playerBullets.push(b);
    return true;
  }

  addEnemyBullet(b) {
    if (this.enemyBullets.length >= this.config.limits.enemyBullets) return false;
    this.enemyBullets.push(b);
    return true;
  }

  addPowerUp(p) {
    this.powerUps.push(p);
  }

  addParticle(p) {
    if (this.particles.length >= this.config.limits.particles) {
      this.particles.shift(); // §5.4 低优先级降级
    }
    this.particles.push(p);
  }

  /**
   * §8.1 render(ctx)：按 §10.3 固定图层顺序绘制。
   */
  render(ctx = this.ctx) {
    if (!ctx) return;
    this.renderBackground(ctx); // 1. Background
    for (const p of this.powerUps) if (p.active) p.render(ctx); // 2. PowerUps
    for (const e of this.enemies) if (e.active) e.render(ctx); // 3. Enemies
    if (this.boss && this.boss.active) this.boss.render(ctx); // 3. Boss
    if (this.player && this.player.active) this.player.render(ctx); // 4. Player
    for (const b of this.playerBullets) if (b.active) b.render(ctx); // 5. Player Bullets
    for (const b of this.enemyBullets) if (b.active) b.render(ctx); // 6. Enemy Bullets
    for (const p of this.particles) if (p.active) p.render(ctx); // 7. Effects
    this.renderHud(ctx); // 8. HUD / Boss HP
  }

  renderBackground(ctx) {
    const w = this.config.width;
    const h = this.config.height;
    // 滚动星空背景（§10.3 Background）
    const offset = (this.elapsedMs / 40) % 40;
    ctx.fillStyle = '#0a0f1e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3a4a6a';
    for (let i = 0; i < 24; i += 1) {
      const sx = (i * 67) % w;
      const sy = ((i * 131) + offset * 3) % h;
      ctx.fillRect(sx, sy, 2, 6);
    }
  }

  renderHud(ctx) {
    if (!this.player) return;
    const w = this.config.width;
    // 生命 / 火力等级 / 炸弹（新增）
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px monospace';
    ctx.fillText(`生命 ${this.player.life}`, 12, 24);
    ctx.fillStyle = '#ffd54f';
    ctx.fillText(`火力 Lv.${this.player.weaponLevel}/${this.player.maxWeaponLevel}`, 12, 44);
    ctx.fillStyle = '#ff8a65';
    ctx.fillText(`💣×${this.player.bombs}`, 12, 64);
    // 分数
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${this.score}`, w - 12, 24);
    ctx.textAlign = 'left';
    // 最高分
    ctx.font = '12px monospace';
    ctx.fillStyle = '#8899aa';
    ctx.fillText(`最高 ${this.highScore}`, w - 90, 44);
    // §NFR-006 Debug Overlay：FPS（右上第二行，避开最高分）
    if (this.fps) {
      ctx.fillStyle = 'rgba(140,160,200,0.8)';
      ctx.font = '11px monospace';
      ctx.fillText(`FPS ${Math.round(this.fps)}`, w - 60, 64);
    }
    // §BOS-002 Boss 血条（比例条 + 数值显示，直观看到实际 HP）
    if (this.boss && this.boss.active && this.boss.hpMax > 0) {
      const bw = 260;
      const bx = (w - bw) / 2;
      const ratio = Math.max(0, this.boss.hp / this.boss.hpMax);
      ctx.fillStyle = '#333';
      ctx.fillRect(bx, 20, bw, 10);
      ctx.fillStyle = ratio > 0.5 ? '#4caf50' : '#e53935';
      ctx.fillRect(bx, 20, bw * ratio, 10);
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(bx, 20, bw, 10);
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`BOSS ${this.boss.hp}/${this.boss.hpMax}`, bx + bw / 2, 38);
      ctx.textAlign = 'left';
    }
  }
}
