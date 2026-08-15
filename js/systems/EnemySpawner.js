// EnemySpawner — 敌人生成器（§8.6）
// update(dt, gameContext) / spawnEnemy(type, params) / spawnFormation(pattern) /
// spawnElite() / spawnBoss()
// 约束：遵守 activeEnemyBudget（§5.4）；Boss 存活期间暂停普通生成（§BOS-001）。
import { GAME_CONFIG } from '../config/gameConfig.js';
import { Enemy } from '../entities/Enemy.js';
import { Boss } from '../entities/Boss.js';
import { weightedPick, randRange } from '../utils/math.js';

export class EnemySpawner {
  constructor(config = GAME_CONFIG) {
    this.config = config;
    this.game = null;
    this._spawnTimer = 0;
    this._initialInterval = config.spawn.initialIntervalMs;
  }

  reset() {
    this._spawnTimer = this._initialInterval * 0.4;
  }

  /**
   * §8.6 update：生成时钟。Boss 存活期间暂停普通生成（§BOS-001）。
   */
  update(dt, gameContext = this.game) {
    const game = gameContext;
    if (!game) return;
    if (game.boss && game.boss.active) return; // §BOS-001
    const diff = game.difficulty;
    this._spawnTimer -= dt;
    if (this._spawnTimer <= 0) {
      this._spawnTimer = this._currentInterval(diff);
      this.spawnRandom(diff);
    }
  }

  /** 生成间隔随难度缩短（§5.3 spawnInterval 因子），受 §5.4 预算约束。 */
  _currentInterval(diff) {
    const factor = 1 - (diff - 1) * this.config.difficulty.spawnIntervalFactor;
    return Math.max(this.config.spawn.minIntervalMs, this._initialInterval * Math.max(0.3, factor));
  }

  /**
   * 随机类型生成。elite 概率随难度提升（§5.3 eliteSpawnChance）。
   * @returns {Enemy|null}
   */
  spawnRandom(diff = 1) {
    const weights = { ...this.config.spawn.weights };
    const boost = (diff - 1) * this.config.difficulty.eliteSpawnChance;
    const shift = Math.min(weights.small, boost * 100);
    weights.small -= shift;
    weights.elite += shift;
    return this.spawnEnemy(weightedPick(weights), {});
  }

  /** §8.6 spawnEnemy(type, params?) */
  spawnEnemy(type, params = {}) {
    if (!this.game) return null;
    const def = this.config.enemies[type];
    if (!def) return null;
    const diff = this.game.difficulty;
    const x =
      params.x ??
      randRange(def.width / 2 + 4, this.config.width - def.width / 2 - 4);
    const e = new Enemy(type, this.config, {
      x,
      y: params.y ?? this.config.spawn.spawnMarginY,
      hpMul: this._hpMul(diff),
      speedMul: this._speedMul(diff),
    });
    return this.game.addEnemy(e) ? e : null;
  }

  /** §8.6 spawnFormation(pattern)：简单 V 字编队（small）。 */
  spawnFormation(pattern = 'v', count = 5) {
    const created = [];
    const cx = this.config.width / 2;
    for (let i = 0; i < count; i += 1) {
      const offset = (i - (count - 1) / 2) * 46;
      const e = this.spawnEnemy('small', {
        x: cx + offset,
        y: this.config.spawn.spawnMarginY - Math.abs(offset) * 0.8,
      });
      if (e) created.push(e);
    }
    return created;
  }

  /** §8.6 spawnElite() */
  spawnElite() {
    return this.spawnEnemy('elite', {});
  }

  /** §BOS-001 spawnBoss()：创建唯一 Boss，返回实例。 */
  spawnBoss() {
    if (!this.game) return null;
    const boss = new Boss(this.config);
    this.game.boss = boss; // Game 单独管理 boss 的更新/渲染
    return boss;
  }

  /** §5.3 难度倍率应用 */
  _hpMul(diff) {
    return 1 + (diff - 1) * this.config.difficulty.enemyHpMultiplier;
  }

  _speedMul(diff) {
    return 1 + (diff - 1) * this.config.difficulty.enemySpeedMultiplier;
  }
}
