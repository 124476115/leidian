// M5 Boss — 对应 Requirement: BOS-001, BOS-002, BOS-003, BOS-004
import { describe, it, expect } from 'vitest';
import { Boss } from '../js/entities/Boss.js';
import { Bullet } from '../js/entities/Bullet.js';
import { GAME_CONFIG, BulletOwner, GameState, BossState } from '../js/config/gameConfig.js';
import { makeStartedGame } from './helpers/gameFactory.js';

const TRIGGER_MS = GAME_CONFIG.boss.triggerSeconds * 1000;

async function bossFight() {
  const game = await makeStartedGame();
  game.elapsedMs = TRIGGER_MS;
  game.update(16); // stage.update → triggerBoss
  return game;
}

describe('BOS-001 出现', () => {
  it('满足 Stage 条件后生成 Boss 并进入 BOSS 状态', async () => {
    const game = await bossFight();
    expect(game.state.is(GameState.BOSS)).toBe(true);
    expect(game.boss).toBeTruthy();
    expect(game.boss.type).toBe('boss');
  });

  it('Boss 不重复创建（AC-009）', async () => {
    const game = await bossFight();
    const bossId = game.boss.id;
    for (let i = 0; i < 60; i += 1) game.update(16);
    expect(game.boss).toBeTruthy();
    expect(game.boss.id).toBe(bossId); // 同一实例
    expect(game.enemies.filter((e) => e.type === 'boss').length).toBe(0);
  });
});

describe('BOS-002 血条', () => {
  it('Boss 血量规格：hpMax=2000（2026-08-15 用户指定）', async () => {
    const game = await bossFight();
    expect(game.boss.hpMax).toBe(2000);
    expect(game.boss.hp).toBe(2000);
  });

  it('血条与实际 HP 同步（hp/hpMax 比例）', async () => {
    const game = await bossFight();
    expect(game.boss.hp).toBe(GAME_CONFIG.boss.hp);
    const quarter = Math.floor(GAME_CONFIG.boss.hp * 0.25);
    game.boss.takeDamage(quarter);
    expect(game.boss.hp / game.boss.hpMax).toBeCloseTo(0.75, 5);
    // 血条绘制路径不抛错
    expect(() => game.render(game.ctx)).not.toThrow();
  });
});

describe('BOS-003 阶段切换', () => {
  it('至少 2 个攻击 Phase；HP<=50% 切入高压阶段（AC-009）', async () => {
    const game = await bossFight();
    const boss = game.boss;
    // 推进 Boss 离开 ENTER，进入 ATTACK_1
    for (let i = 0; i < 200; i += 1) boss.update(16, { game });
    expect([BossState.ATTACK_1, BossState.MOVE]).toContain(boss.state.current);
    expect(boss.phase).toBe(0);
    // HP 打到 50% 以下 → 第二阶段
    boss.hp = boss.hpMax * 0.4;
    expect(boss.updatePhase()).toBe(true);
    expect(boss.phase).toBe(1);
    expect(boss.state.current).toBe(BossState.RAGE);
    // 幂等：不重复触发
    expect(boss.updatePhase()).toBe(false);
  });

  it('第二阶段射速高于第一阶段（高压弹幕）', async () => {
    const game = await bossFight();
    const boss = game.boss;
    for (let i = 0; i < 200; i += 1) boss.update(16, { game });
    const rate1 = boss.bossCfg.attack1.fireRateMs;
    const rate2 = boss.bossCfg.attack2.fireRateMs;
    expect(rate2).toBeLessThan(rate1);
  });

  it('RAGE(发红)阶段弹幕方向向下（bug 修复：此前固定角度朝上全错）', async () => {
    const game = await bossFight();
    const boss = game.boss;
    for (let i = 0; i < 200; i += 1) boss.update(16, { game });
    boss.hp = boss.hpMax * 0.4; // HP<=50%
    boss.updatePhase();
    expect(boss.state.current).toBe(BossState.RAGE);
    // 推进触发一次扇形攻击
    const before = game.enemyBullets.length;
    for (let i = 0; i < 400; i += 1) {
      boss.update(16, { game });
      if (game.enemyBullets.length > before) break;
    }
    const fired = game.enemyBullets.slice(before);
    expect(fired.length).toBeGreaterThan(0);
    // §BLT-002：Boss 在屏幕上方，弹幕必须朝下（vy>0）
    for (const b of fired) expect(b.vy).toBeGreaterThan(0);
  });
});

describe('BOS-004 死亡与胜利', () => {
  it('击败 Boss → 停止攻击、进入 VICTORY 结算（AC-010）', async () => {
    const game = await bossFight();
    const boss = game.boss;
    // 一次性把 Boss 打到 1 HP
    boss.hp = 1;
    const b = new Bullet({
      owner: BulletOwner.PLAYER,
      x: boss.x + boss.width / 2,
      y: boss.y + boss.height / 2,
      vy: -640,
    });
    game.playerBullets.push(b);
    game.collision.checkAll(game);
    expect(boss.active).toBe(false); // 停止攻击
    game.update(16); // 帧末死亡检测 → 胜利
    expect(game.state.is(GameState.VICTORY)).toBe(true);
    // 结算计分（Boss=10000）
    expect(game.score).toBeGreaterThanOrEqual(GAME_CONFIG.boss.score);
  });

  it('Boss 战玩家生命耗尽 → GAME_OVER', async () => {
    const game = await bossFight();
    game.player.life = 0;
    game.update(16);
    expect(game.state.is(GameState.GAME_OVER)).toBe(true);
  });

  it('Boss 死亡掉落固定奖励（weapon/life/shield/bomb 各一）', async () => {
    const game = await bossFight();
    const boss = game.boss;
    boss.hp = 1;
    const b = new Bullet({
      owner: BulletOwner.PLAYER,
      x: boss.x + boss.width / 2,
      y: boss.y + boss.height / 2,
      vy: -640,
    });
    game.playerBullets.push(b);
    game.collision.checkAll(game);
    expect(boss.active).toBe(false);
    // 掉落 4 个固定道具（含 bomb，2026-08-15）
    expect(game.powerUps.length).toBeGreaterThanOrEqual(4);
    const types = game.powerUps.map((p) => p.type);
    expect(types).toContain('weapon');
    expect(types).toContain('life');
    expect(types).toContain('shield');
    expect(types).toContain('bomb');
  });
});
