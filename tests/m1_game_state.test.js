// M1 系统状态机 — 对应 Requirement: SYS-001 ~ SYS-004（§13.4 测试命名含 ID）
// 测试先行：这些用例驱动 Game.js 与四类 System 模块的实现。
import { describe, it, expect, beforeEach } from 'vitest';
import { GameState } from '../js/config/gameConfig.js';
import { makeGame } from './helpers/gameFactory.js';

describe('SYS-001 启动', () => {
  it('init 后无阻断性错误，进入 MENU，玩家已创建', async () => {
    const game = makeGame();
    await expect(game.init()).resolves.toBe(game);
    expect(game.state.is(GameState.MENU)).toBe(true);
    expect(game.player).toBeTruthy();
  });
});

describe('SYS-002 开始游戏', () => {
  it('start 后进入 PLAYING；分数=0；生命=3；1 秒内可操作', async () => {
    const game = makeGame();
    await game.init();
    const ok = game.start();
    expect(ok).toBe(true);
    expect(game.state.is(GameState.PLAYING)).toBe(true);
    expect(game.score).toBe(0);
    expect(game.player.life).toBe(3);
    // 1 秒内可操作：start 后立即 update 不抛错且位置合法
    expect(() => game.update(16)).not.toThrow();
  });
});

describe('SYS-003 暂停/继续', () => {
  let game;
  beforeEach(async () => {
    game = makeGame();
    await game.init();
    game.start();
  });

  it('pause → PAUSED；暂停期间逻辑位置不变化', () => {
    game.player.move(1, 0, 100);
    const xBefore = game.player.x;
    expect(game.pause()).toBe(true);
    expect(game.state.is(GameState.PAUSED)).toBe(true);
    // 暂停后 update 不再推进逻辑
    game.update(500);
    expect(game.player.x).toBe(xBefore);
    expect(game.elapsedMs).toBe(0); // 本局累计时间不增长
  });

  it('resume 恢复到 PLAYING，可继续操作', () => {
    game.pause();
    expect(game.resume()).toBe(true);
    expect(game.state.is(GameState.PLAYING)).toBe(true);
    const xBefore = game.player.x;
    game.player.move(1, 0, 16);
    expect(game.player.x).toBeGreaterThan(xBefore);
  });

  it('P 键在 update 中触发暂停/继续', () => {
    game.input.handleKeyDown('KeyP');
    game.update(16); // consumePause → pause
    expect(game.state.is(GameState.PAUSED)).toBe(true);
    game.input.handleKeyUp('KeyP'); // 释放后再按（边沿触发）
    game.input.handleKeyDown('KeyP');
    game.update(16); // consumePause → resume
    expect(game.state.is(GameState.PLAYING)).toBe(true);
  });
});

describe('SYS-004 重新开始', () => {
  it('GAME_OVER 后 restart 重置实体/计时器/分数/武器状态', async () => {
    const game = makeGame();
    await game.init();
    game.start();
    // 制造一局状态：得分、升级武器、生成敌人
    game.score = 8000;
    game.player.weaponLevel = 4;
    game.player.invincibleTimer = 1000;
    game.enemies.push({ active: true, update() {}, render() {} });
    // 死亡 → GAME_OVER（幂等）
    game.player.life = 0;
    expect(game.gameOver()).toBe(true);
    expect(game.state.is(GameState.GAME_OVER)).toBe(true);
    expect(game.gameOver()).toBe(false); // 幂等：不重复执行

    expect(game.restart()).toBe(true);
    expect(game.state.is(GameState.PLAYING)).toBe(true);
    expect(game.score).toBe(0);
    expect(game.player.life).toBe(3);
    expect(game.player.weaponLevel).toBe(1);
    expect(game.player.invincibleTimer).toBe(0);
    expect(game.enemies.length).toBe(0);
    expect(game.elapsedMs).toBe(0);
  });

  it('restart 后仍可正常更新一帧', async () => {
    const game = makeGame();
    await game.init();
    game.start();
    game.player.life = 0;
    game.gameOver();
    game.restart();
    expect(() => game.update(16)).not.toThrow();
  });
});
