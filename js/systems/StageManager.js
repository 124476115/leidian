// StageManager — 关卡/难度管理（§5.3 难度增长 / §BOS-001 Boss 触发）
// V1.0 采用时间/Stage 驱动的平滑增难策略：难度参数只影响配置，不改变规则。
import { GAME_CONFIG, computeDifficulty } from '../config/gameConfig.js';

export class StageManager {
  constructor(config = GAME_CONFIG) {
    this.config = config;
    this.game = null;
  }

  reset() {
    // 无持久关卡状态（V1.0 单关）
  }

  /**
   * §5.3 当前难度：difficulty = 1 + gameTimeSeconds / 60
   */
  difficulty(game) {
    return computeDifficulty(game.elapsedMs / 1000);
  }

  /**
   * update：Boss 触发检查（§BOS-001 满足 Stage 条件后停止普通生成并生成 Boss）。
   * 普通敌机生成由 EnemySpawner 调度。
   */
  update(dt, game) {
    if (!game) return;
    const bossCfg = this.config.boss;
    // §BOS-001：达到触发时间且尚无 Boss 且处于 PLAYING
    if (!game.boss && game.elapsedMs >= bossCfg.triggerSeconds * 1000) {
      if (game.triggerBoss()) {
        // 触发成功：Boss 存活期间 Spawner 自动暂停普通生成
        return;
      }
    }
  }
}
