// =============================================================
// GAME_CONFIG — 游戏数值与配置规格（SDD §9.1）
// 所有可调数值集中于此，业务代码不得散落魔法数字（SDD §0.2）。
// 与 SDD §4.1/§4.2/§4.3/§5.1/§5.2/§5.3 保持同步。
// =============================================================

// 逻辑分辨率（§5.1）：所有实体位置/速度/碰撞均以逻辑分辨率计算。
export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 800;
export const ASPECT_RATIO = 3 / 5;

export const GameState = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  BOSS: 'BOSS',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY',
});

// §6.2 BossState
export const BossState = Object.freeze({
  ENTER: 'ENTER',
  ATTACK_1: 'ATTACK_1',
  MOVE: 'MOVE',
  RAGE: 'RAGE',
  ATTACK_2: 'ATTACK_2',
  DEAD: 'DEAD',
});

export const BulletOwner = Object.freeze({
  PLAYER: 'PLAYER',
  ENEMY: 'ENEMY',
});

export const PowerUpType = Object.freeze({
  WEAPON: 'weapon',
  LIFE: 'life',
  SHIELD: 'shield',
  BOMB: 'bomb', // 炸弹（新增，2026-08-15）：击落敌机掉落，Space 使用，上限 3
});

export const GAME_CONFIG = {
  width: GAME_WIDTH,
  height: GAME_HEIGHT,

  // §9.1 player + §4.1 细化
  player: {
    speed: 300, // px/s（逻辑值，与 deltaTime 相乘）
    life: 3,
    maxLife: Infinity, // 2026-08-15：生命持续累加，上不封顶
    invincibleMs: 2000, // 受击/复活后的保护窗口（§4.1 invincibleDuration=2s）
    maxWeaponLevel: 8, // 2026-08-15：武器最高 8 级（原 5）
    fireMode: 'AUTO', // 默认自动射击
    fireRateMs: 180, // 自动射击间隔
    maxBombs: Infinity, // 2026-08-15：炸弹持续累加，上不封顶
    startBombs: 3, // 开局提供炸弹（初始化即给 3 个）
    // 视觉尺寸 vs HitBox（§8.4：HitBox 小于视觉尺寸，改善躲弹手感）
    visual: { width: 40, height: 44 },
    hitbox: { width: 24, height: 20 },
    // 出生点（底部中央）
    spawn: { x: GAME_WIDTH / 2, y: GAME_HEIGHT - 90 },
  },

  // 玩家子弹（威力已翻倍：damage 1 → 2，2026-08-15）
  playerBullet: {
    speed: 640, // px/s
    damage: 2,
    width: 6,
    height: 14,
  },

  // 敌方子弹（§BLT-002：直线/瞄准/扇形；离屏回收）
  enemyBullet: {
    speed: 260,
    damage: 1,
    width: 8,
    height: 8,
    maxLifetimeMs: 8000, // 兜底防无限存留
  },

  // §9.1 enemies + §4.3 行为规格
  enemies: {
    small: {
      hp: 2,
      speed: 160,
      score: 100, // §5.2
      width: 34,
      height: 28,
      movement: 'straight', // straight | zigzag | tracking | curve | dive
      fireRateMs: null, // 无攻击或低频单发
      fireChance: 0.008, // 每帧低频单发概率
      drop: { chance: 0.18 }, // 掉落率提升（2026-08-15：保证 bomb 等道具可见）
    },
    medium: {
      hp: 8,
      speed: 100,
      score: 300,
      width: 48,
      height: 40,
      movement: 'zigzag',
      fireRateMs: 2600,
      firePattern: 'aim', // aim(瞄准) | triple(三向) | fan(扇形) | burst(连射)
      drop: { chance: 0.3 }, // 中掉落
    },
    elite: {
      hp: 30,
      speed: 80,
      score: 1000,
      width: 60,
      height: 52,
      movement: 'curve', // curve / dive 曲线/追踪
      fireRateMs: 1200,
      firePattern: 'fan',
      drop: { chance: 0.55 }, // 高掉落
    },
  },

  // 生成器（§ENM-004）
  spawn: {
    initialIntervalMs: 1100,
    minIntervalMs: 380,
    // 各类型权重（随难度调整 elite 概率）
    weights: { small: 70, medium: 26, elite: 4 },
    eliteSpawnChanceBase: 0.06,
    spawnMarginY: -60, // 敌机从屏幕上方进入
  },

  // §4.2 武器弹型规格（等级 1~8；2026-08-15 威力翻倍 damage ×2，等级扩至 8）
  weaponPatterns: {
    1: [{ angle: 0, speed: 640, damage: 2, offsetX: 0 }], // 单发 0°
    2: [
      // 双发平行，总 DPS 提升
      { angle: 0, speed: 640, damage: 2, offsetX: -10 },
      { angle: 0, speed: 640, damage: 2, offsetX: 10 },
    ],
    3: [
      // 三向 -12°/0°/+12°
      { angle: -12, speed: 640, damage: 2, offsetX: 0 },
      { angle: 0, speed: 640, damage: 2, offsetX: 0 },
      { angle: 12, speed: 640, damage: 2, offsetX: 0 },
    ],
    4: [
      // 强化四向：中心 + 斜向（兼顾单体与范围）
      { angle: 0, speed: 680, damage: 2, offsetX: 0 },
      { angle: -14, speed: 620, damage: 2, offsetX: -8 },
      { angle: 14, speed: 620, damage: 2, offsetX: 8 },
      { angle: 0, speed: 640, damage: 2, offsetX: 22 },
    ],
    5: [
      // 强化五向：中心高速 + 多斜向（中心弹威力 3）
      { angle: 0, speed: 820, damage: 3, offsetX: 0 },
      { angle: -22, speed: 620, damage: 2, offsetX: -12 },
      { angle: -11, speed: 640, damage: 2, offsetX: -24 },
      { angle: 11, speed: 640, damage: 2, offsetX: 24 },
      { angle: 22, speed: 620, damage: 2, offsetX: 12 },
    ],
    6: [
      // 六向：中心高速 + 2 对宽角斜射 + 双平行侧翼
      { angle: 0, speed: 860, damage: 3, offsetX: 0 },
      { angle: -18, speed: 680, damage: 2, offsetX: 0 },
      { angle: 18, speed: 680, damage: 2, offsetX: 0 },
      { angle: -36, speed: 640, damage: 2, offsetX: 0 },
      { angle: 36, speed: 640, damage: 2, offsetX: 0 },
      { angle: 0, speed: 760, damage: 2, offsetX: -28 },
      { angle: 0, speed: 760, damage: 2, offsetX: 28 },
    ],
    7: [
      // 七向：对称 7 角度全覆盖
      { angle: 0, speed: 900, damage: 3, offsetX: 0 },
      { angle: -12, speed: 720, damage: 2, offsetX: 0 },
      { angle: 12, speed: 720, damage: 2, offsetX: 0 },
      { angle: -24, speed: 680, damage: 2, offsetX: 0 },
      { angle: 24, speed: 680, damage: 2, offsetX: 0 },
      { angle: -36, speed: 640, damage: 2, offsetX: 0 },
      { angle: 36, speed: 640, damage: 2, offsetX: 0 },
    ],
    8: [
      // 八向（最高形态）：双核心 + 双对斜射 + 双高速侧翼
      { angle: 0, speed: 960, damage: 3, offsetX: 0 },
      { angle: 0, speed: 1000, damage: 3, offsetX: 0 },
      { angle: -22, speed: 780, damage: 2, offsetX: 0 },
      { angle: 22, speed: 780, damage: 2, offsetX: 0 },
      { angle: -44, speed: 700, damage: 2, offsetX: 0 },
      { angle: 44, speed: 700, damage: 2, offsetX: 0 },
      { angle: 0, speed: 840, damage: 3, offsetX: -30 },
      { angle: 0, speed: 840, damage: 3, offsetX: 30 },
    ],
  },

  // 道具（§PWR-001~003 + 新增 bomb, §COL-004）
  powerUps: {
    // 道具类型权重（敌人掉落时按此分布抽取；bomb 权重提高保证击落可获，2026-08-15）
    weights: { weapon: 34, life: 10, shield: 26, bomb: 30 },
    fallSpeed: 120, // px/s 下落
    size: { width: 26, height: 26 },
    shieldDurationMs: 5000, // §PWR-003 5 秒护盾
    // §WPN-002 / §PWR-002：满级/满命时的转换奖励
    maxWeaponRewardScore: 500,
    maxLifeRewardScore: 200,
    maxBombRewardScore: 300, // 炸弹满 3 再拾取 → 转换奖励
    maxLife: 5,
  },

  // §5.3 难度增长：difficulty = 1 + gameTimeSeconds / 60
  difficulty: {
    divisorSeconds: 60,
    // 各因子每单位 difficulty 的增量斜率
    enemyHpMultiplier: 0.04,
    enemySpeedMultiplier: 0.03,
    spawnIntervalFactor: 0.09,
    bulletSpeedMultiplier: 0.02,
    enemyFireRateMultiplier: 0.05, // 数值越小射得越快
    eliteSpawnChance: 0.05,
    // 困难封顶，避免无限膨胀
    maxMultiplier: 2.5,
  },

  // Boss（§BOS-001~004, §4.3 Boss 行）
  boss: {
    hp: 2000, // 2026-08-15：用户指定 hpMax=2000（10000 → 500 → 200 → 2000）
    score: 10000, // §5.2，可按关卡倍率提升
    width: 160,
    height: 120,
    triggerSeconds: 120, // §BOS-001 Stage 条件：达到后停止普通生成并生成 Boss
    hitboxScale: 0.8,
    // §6.2 阶段切换
    phaseThreshold: 0.5, // HP<=50% 切入 RAGE / ATTACK_2（§BOS-003）
    enterMs: 2500, // ENTER 进入时间
    moveSpeed: 90,
    attack1: { fireRateMs: 1400, pattern: 'aimTriple' },
    attack2: { fireRateMs: 650, pattern: 'fanBurst' },
  },

  // §5.4 对象数量预算
  limits: {
    enemies: 50,
    playerBullets: 150,
    enemyBullets: 300,
    particles: 500,
  },

  // 粒子（M6）
  particles: {
    max: 500,
    explosionCount: 18,
    explosionLifeMs: 420,
  },

  // 积分奖励（§PWR-002 转换奖励在 powerUps 中）
  scoring: {
    maxWeaponReward: 500,
    maxLifeReward: 200,
    maxBombReward: 300, // 炸弹满 3 再拾取 → 转换奖励
  },
};

// 难度公式（§5.3）
export function computeDifficulty(gameTimeSeconds) {
  return 1 + gameTimeSeconds / GAME_CONFIG.difficulty.divisorSeconds;
}
