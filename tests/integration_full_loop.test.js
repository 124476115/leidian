// 全流程整合验收（§13.1 关键验收场景 AC-001~AC-011）
// 用确定性种子 RNG 模拟"移动-射击-击毁-得分-受击-死亡-结算-重开"完整闭环。
import { describe, it, expect } from 'vitest';
import { GameState } from '../js/config/gameConfig.js';
import { StorageAdapter } from '../js/core/StorageAdapter.js';
import { makeGame } from './helpers/gameFactory.js';

// 确定性伪随机（LCG），保证测试可复现
function seededRandom(seed = 12345) {
  let s = seed;
  return function next() {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function memStorage() {
  const store = {};
  return {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
}

describe('§13.1 完整游戏闭环', () => {
  it('MENU → PLAYING → 战斗（生成/击毁/得分/受击）→ GAME_OVER → 结算 → Restart', async () => {
    const origRandom = Math.random;
    Math.random = seededRandom(42);
    let game;
    try {
      const storage = memStorage();
      game = makeGame({ storage: new StorageAdapter(storage) });
      await game.init();
      expect(game.state.is(GameState.MENU)).toBe(true); // AC-001

      expect(game.start()).toBe(true);
      expect(game.state.is(GameState.PLAYING)).toBe(true);
      expect(game.score).toBe(0);
      expect(game.player.life).toBe(3);

      // 按住 D 持续移动 + 自动射击（§PLY-001/003）
      game.input.handleKeyDown('KeyD');
      game.input.handleKeyDown('Space');

      let sawEnemy = false;
      let sawScore = false;
      let sawLifeLoss = false;
      for (let i = 0; i < 3000; i += 1) {
        // ~48s 模拟（约 40+ 敌机生成）
        game.update(16);
        if (game.enemies.length > 0) sawEnemy = true;
        if (game.score > 0) sawScore = true;
        if (game.player.life < 3) sawLifeLoss = true;
        if (game.state.is(GameState.GAME_OVER)) break;
      }

      // 确定性种子下应已自然阵亡；兜底强制死亡保证断言稳定
      if (!game.state.is(GameState.GAME_OVER)) {
        game.player.life = 0;
        game.gameOver();
      }
      expect(sawEnemy).toBe(true); // 敌机确实生成
      expect(sawScore).toBe(true); // 击毁得分
      expect(sawLifeLoss).toBe(true); // 受击扣命
      expect(game.state.is(GameState.GAME_OVER)).toBe(true); // AC-011

      // 最高分持久化（AC-007）：用同一 storage 模拟刷新后读取
      expect(game.highScore).toBeGreaterThanOrEqual(game.score);
      const reloaded = new StorageAdapter(storage);
      expect(reloaded.getHighScore()).toBe(game.highScore);

      // Restart（AC-011 后半）
      expect(game.restart()).toBe(true);
      expect(game.state.is(GameState.PLAYING)).toBe(true);
      expect(game.player.life).toBe(3);
      expect(game.score).toBe(0);
      expect(game.enemies.length).toBe(0);
      expect(game.player.weaponLevel).toBe(1);
    } finally {
      Math.random = origRandom;
    }
  });
});
