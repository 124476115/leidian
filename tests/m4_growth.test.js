// M4 成长系统 — 对应 Requirement: WPN-001, WPN-002, PWR-001, PWR-002, PWR-003, SCR-002
import { describe, it, expect } from 'vitest';
import { Player } from '../js/entities/Player.js';
import { PowerUp } from '../js/entities/PowerUp.js';
import { WeaponSystem } from '../js/systems/WeaponSystem.js';
import { StorageAdapter } from '../js/core/StorageAdapter.js';
import { GAME_CONFIG, PowerUpType } from '../js/config/gameConfig.js';
import { makeGame, makeStartedGame } from './helpers/gameFactory.js';

const emptyInput = { getMovementVector: () => ({ x: 0, y: 0 }) };

// 内存 storage 桩（模拟 localStorage）
function memStorage() {
  const store = {};
  return {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
}

describe('WPN-001 武器等级', () => {
  it('支持 1~8 级，不超上限（2026-08-15 上限由 5 扩至 8）', () => {
    const p = new Player();
    expect(p.weaponLevel).toBe(1);
    for (let i = 0; i < 7; i += 1) expect(p.upgradeWeapon()).toBe(true);
    expect(p.weaponLevel).toBe(8);
    expect(p.upgradeWeapon()).toBe(false); // 8 级封顶
    expect(p.weaponLevel).toBe(8);
  });

  it('升级后下一次射击立即应用新弹型（§4.2）', () => {
    const ws = new WeaponSystem(GAME_CONFIG);
    const target = { x: 240, y: 400, p: { visual: { height: 44 } } };
    expect(ws.fire(target, 1, 0).length).toBe(1);
    expect(ws.fire(target, 2, 0).length).toBe(2);
    expect(ws.fire(target, 3, 0).length).toBe(3);
    expect(ws.fire(target, 4, 0).length).toBe(4);
    expect(ws.fire(target, 5, 0).length).toBe(5);
    expect(ws.fire(target, 6, 0).length).toBe(7); // 6 级：中心+2 对斜+双翼
    expect(ws.fire(target, 7, 0).length).toBe(7); // 7 级：对称 7 角度
    expect(ws.fire(target, 8, 0).length).toBe(8); // 8 级：双核心+双对斜+双翼
  });
});

describe('PWR-001 武器强化道具', () => {
  it('weaponLevel+1，最大 5；道具仅生效一次', async () => {
    const game = await makeStartedGame();
    const pw = new PowerUp(PowerUpType.WEAPON, game.player.x, game.player.y);
    game.powerUps.push(pw);
    expect(game.player.weaponLevel).toBe(1);
    game.collision.checkAll(game);
    expect(game.player.weaponLevel).toBe(2);
    expect(pw.active).toBe(false); // 仅生效一次
    // 再次碰撞不重复生效
    game.collision.checkAll(game);
    expect(game.player.weaponLevel).toBe(2);
  });
});

describe('WPN-002 满级拾取', () => {
  it('8 级再次拾取武器道具不超过上限，转换为额外分数', async () => {
    const game = await makeStartedGame();
    game.player.weaponLevel = 8;
    const pw = new PowerUp(PowerUpType.WEAPON, game.player.x, game.player.y);
    game.powerUps.push(pw);
    const score0 = game.score;
    game.collision.checkAll(game);
    expect(game.player.weaponLevel).toBe(8); // 不会变 9（AC-006）
    expect(game.score).toBe(score0 + GAME_CONFIG.scoring.maxWeaponReward); // +500
  });
});

describe('PWR-002 生命道具', () => {
  it('life+1，上不封顶（2026-08-15：持续累加）', async () => {
    const game = await makeStartedGame();
    game.player.life = 1;
    const pl = new PowerUp(PowerUpType.LIFE, game.player.x, game.player.y);
    game.powerUps.push(pl);
    game.collision.checkAll(game);
    expect(game.player.life).toBe(2);
  });

  it('生命可超过原上限(5)持续累加，无封顶', async () => {
    const game = await makeStartedGame();
    game.player.life = 5;
    for (let i = 0; i < 10; i += 1) {
      const pl = new PowerUp(PowerUpType.LIFE, game.player.x, game.player.y);
      game.powerUps.push(pl);
      game.collision.checkAll(game);
    }
    expect(game.player.life).toBe(15); // 5 + 10，不再受 maxLife=5 限制
  });
});

describe('PWR-003 护盾', () => {
  it('护盾提供 5 秒无敌，状态结束自动恢复', async () => {
    const game = await makeStartedGame();
    const ps = new PowerUp(PowerUpType.SHIELD, game.player.x, game.player.y);
    game.powerUps.push(ps);
    game.collision.checkAll(game);
    expect(game.player.shieldTimer).toBe(5000);
    expect(game.player.isInvincible()).toBe(true);
    // 护盾期间受击不扣命
    const life0 = game.player.life;
    expect(game.player.takeDamage(1)).toBe(false);
    expect(game.player.life).toBe(life0);
    // 5 秒后自动恢复
    game.player.update(5100, { input: emptyInput });
    expect(game.player.shieldTimer).toBe(0);
    expect(game.player.isInvincible()).toBe(false);
    expect(game.player.takeDamage(1)).toBe(true);
  });
});

describe('SCR-002 最高分', () => {
  it('最高分写入 localStorage；刷新页面后仍可读取（AC-007）', () => {
    const storage = memStorage();
    const a1 = new StorageAdapter(storage);
    expect(a1.getHighScore()).toBe(0);
    a1.setHighScore(125000);
    const a2 = new StorageAdapter(storage); // 模拟刷新
    expect(a2.getHighScore()).toBe(125000);
  });

  it('声音设置持久化（§AUD-002 前置）', () => {
    const storage = memStorage();
    const a1 = new StorageAdapter(storage);
    a1.setSoundEnabled(false);
    const a2 = new StorageAdapter(storage);
    expect(a2.getSoundEnabled()).toBe(false);
  });

  it('JSON 损坏时使用默认值，不阻断（§12）', () => {
    const broken = { getItem: () => '{bad json', setItem: () => {}, removeItem: () => {} };
    const a = new StorageAdapter(broken);
    expect(a.getHighScore()).toBe(0);
    expect(a.getSoundEnabled()).toBe(true);
  });

  it('localStorage 不可用时降级为内存存储（§12）', () => {
    const denied = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('denied'); },
      removeItem: () => { throw new Error('denied'); },
    };
    const a = new StorageAdapter(denied);
    a.setHighScore(50);
    expect(a.getHighScore()).toBe(50); // 内存级最高分，本局仍可玩
  });

  it('GAME_OVER 结算写入最高分', async () => {
    const storage = memStorage();
    const game = makeGame({ storage: new StorageAdapter(storage) });
    await game.init();
    game.start();
    game.score = 99999;
    game.player.life = 0;
    game.gameOver();
    expect(game.highScore).toBe(99999);
    const reloaded = new StorageAdapter(storage);
    expect(reloaded.getHighScore()).toBe(99999);
  });
});
