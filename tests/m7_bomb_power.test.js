// M7 增强：子弹威力翻倍 + 武器 5 倍累计 + 炸弹道具（Space 使用，上限 3，击落敌机掉落）
import { describe, it, expect } from 'vitest';
import { Player } from '../js/entities/Player.js';
import { Enemy } from '../js/entities/Enemy.js';
import { Bullet } from '../js/entities/Bullet.js';
import { PowerUp } from '../js/entities/PowerUp.js';
import { WeaponSystem } from '../js/systems/WeaponSystem.js';
import { InputManager } from '../js/core/InputManager.js';
import { GAME_CONFIG, BulletOwner, PowerUpType } from '../js/config/gameConfig.js';
import { makeStartedGame } from './helpers/gameFactory.js';

describe('子弹威力翻倍', () => {
  it('玩家子弹伤害 = 2（原 1）', () => {
    const ws = new WeaponSystem(GAME_CONFIG);
    const p = { x: 240, y: 400, p: { visual: { height: 44 } } };
    const bullets = ws.fire(p, 1, 0);
    expect(bullets[0].damage).toBe(2);
  });

  it('命中 small 敌机(HP2)一枪击毁', async () => {
    const game = await makeStartedGame();
    const e = new Enemy('small', GAME_CONFIG, { x: 200, y: 300, hpMul: 1 });
    game.enemies.push(e);
    const b = new Bullet({ owner: BulletOwner.PLAYER, x: 200, y: 300, vy: -640 });
    game.playerBullets.push(b);
    game.collision.checkAll(game);
    expect(e.active).toBe(false); // 2 点伤害 = small HP2 → 一枪死
  });
});

describe('武器累计到 8 倍（2026-08-15 上限 5→8）', () => {
  it('武器等级可累计到 8，不超上限', () => {
    const p = new Player();
    for (let i = 0; i < 7; i += 1) p.upgradeWeapon();
    expect(p.weaponLevel).toBe(8);
    expect(p.upgradeWeapon()).toBe(false);
  });

  it('8 级火力 = 8 发（最高弹型，中心双核心 dmg3）', () => {
    const ws = new WeaponSystem(GAME_CONFIG);
    const p = { x: 240, y: 400, p: { visual: { height: 44 } } };
    expect(ws.fire(p, 8, 0).length).toBe(8);
    const lvl8 = ws.fire(p, 8, 0);
    const centers = lvl8.filter((b) => Math.abs(b.vx) < 1 && b.damage === 3);
    expect(centers.length).toBeGreaterThanOrEqual(2); // 双核心
  });
});

describe('炸弹道具（Bomb）', () => {
  it('初始化提供炸弹：开局 3 个', async () => {
    const game = await makeStartedGame();
    expect(game.player.bombs).toBe(3);
  });

  it('拾取炸弹道具持续累加，上不封顶（2026-08-15）', async () => {
    const game = await makeStartedGame();
    expect(game.player.bombs).toBe(3);
    for (let i = 0; i < 7; i += 1) {
      const pb = new PowerUp(PowerUpType.BOMB, game.player.x, game.player.y);
      game.powerUps.push(pb);
      game.collision.checkAll(game);
    }
    expect(game.player.bombs).toBe(10); // 3 + 7，不再受 maxBombs=3 限制
  });

  it('Space 使用炸弹：bombs-1，清空敌弹与普通敌机并计分', async () => {
    const game = await makeStartedGame();
    expect(game.player.bombs).toBe(3);
    const eb = new Bullet({ owner: BulletOwner.ENEMY, x: 100, y: 100, vy: 100 });
    const e = new Enemy('small', GAME_CONFIG, { x: 200, y: 200, hpMul: 1 });
    game.enemyBullets.push(eb);
    game.enemies.push(e);
    const score0 = game.score;
    expect(game.useBomb()).toBe(true);
    expect(game.player.bombs).toBe(2);
    expect(eb.active).toBe(false); // 敌弹清空
    expect(e.active).toBe(false); // 普通敌机清空
    expect(game.score).toBe(score0 + e.score); // 清屏计分
  });

  it('无炸弹时按 Space 不消耗', async () => {
    const game = await makeStartedGame();
    game.player.bombs = 0;
    expect(game.useBomb()).toBe(false);
    expect(game.player.bombs).toBe(0);
  });

  it('炸弹用尽后不再消耗；拾取可无上限累加', async () => {
    const game = await makeStartedGame();
    // 开局 3，连续用 5 次只成功 3 次（用尽后不再消耗）
    let used = 0;
    for (let i = 0; i < 5; i += 1) if (game.useBomb()) used += 1;
    expect(used).toBe(3);
    expect(game.player.bombs).toBe(0);
    // 用尽后拾取 50 个，全部累加（无上限）
    for (let i = 0; i < 50; i += 1) {
      const pb = new PowerUp(PowerUpType.BOMB, game.player.x, game.player.y);
      game.powerUps.push(pb);
      game.collision.checkAll(game);
    }
    expect(game.player.bombs).toBe(50); // 0 + 50，上不封顶
  });

  it('击落敌机可掉落炸弹（bomb 权重占比高，可通过击落获得）', () => {
    // §新增：bomb 在掉落权重中且占比不低，保证击落能掉出
    expect(GAME_CONFIG.powerUps.weights.bomb).toBeGreaterThanOrEqual(20);
    // 敌机掉落率不为零（能触发放置）
    for (const def of Object.values(GAME_CONFIG.enemies)) {
      expect(def.drop.chance).toBeGreaterThan(0);
    }
  });

  it('Space 为按下沿触发（重复按住不重复用炸弹）', () => {
    const input = new InputManager();
    input.handleKeyDown('Space');
    input.handleKeyDown('Space'); // 按住重复事件
    expect(input.consumeFireEdge()).toBe(true);
    expect(input.consumeFireEdge()).toBe(false);
  });
});
