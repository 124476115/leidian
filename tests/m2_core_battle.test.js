// M2 核心战斗 — 对应 Requirement: PLY-003, ENM-001, ENM-004, BLT-001, COL-001, SCR-001
import { describe, it, expect } from 'vitest';
import { Player } from '../js/entities/Player.js';
import { Enemy } from '../js/entities/Enemy.js';
import { Bullet } from '../js/entities/Bullet.js';
import { WeaponSystem } from '../js/systems/WeaponSystem.js';
import { EnemySpawner } from '../js/systems/EnemySpawner.js';
import { GAME_CONFIG, BulletOwner } from '../js/config/gameConfig.js';
import { makeStartedGame } from './helpers/gameFactory.js';

const emptyInput = { getMovementVector: () => ({ x: 0, y: 0 }) };

describe('PLY-003 射击', () => {
  it('自动射击按 fireRateMs(180) 稳定发射', () => {
    const p = new Player();
    const fired = [];
    const fakeWS = { fire: (player, lvl, now) => { fired.push(now); return []; } };
    const ctx = { input: emptyInput, weaponSystem: fakeWS, now: 0 };
    p.update(50, ctx); // 第 1 发
    expect(fired.length).toBe(1);
    p.update(180, ctx); // 累积 230 ≥ 180 → 第 2 发
    expect(fired.length).toBe(2);
    p.update(180, ctx); // 第 3 发
    expect(fired.length).toBe(3);
    p.update(179, ctx); // 还差 1ms，不发射
    expect(fired.length).toBe(3);
    p.update(1, ctx); // 第 4 发
    expect(fired.length).toBe(4);
  });

  it('AUTO 模式无需按键即可射击；Space 兼容显式射击', () => {
    const p = new Player();
    const fired = [];
    p.weaponSystem = { fire: () => { fired.push(1); return []; } };
    p.update(16, { input: emptyInput });
    expect(fired.length).toBeGreaterThanOrEqual(1); // 自动射击
    expect(p.fireMode).toBe('AUTO');
  });
});

describe('BLT-001 玩家子弹', () => {
  it('由武器系统创建并向上运动；离屏后回收', () => {
    const ws = new WeaponSystem(GAME_CONFIG);
    const p = { x: 240, y: 400, p: { visual: { height: 44 } } };
    const bullets = ws.fire(p, 1, 0);
    expect(bullets.length).toBe(1);
    const b = bullets[0];
    expect(b.vy).toBeLessThan(0); // 向上运动
    const y0 = b.y;
    b.update(100);
    expect(b.y).toBeLessThan(y0);
    // 离屏回收
    b.y = -1000;
    b.update(16);
    expect(b.active).toBe(false);
  });

  it('武器等级映射弹型（§4.2：1=单发, 2=双发, 3=三向）', () => {
    const ws = new WeaponSystem(GAME_CONFIG);
    const p = { x: 240, y: 400, p: { visual: { height: 44 } } };
    expect(ws.fire(p, 1, 0).length).toBe(1);
    expect(ws.fire(p, 2, 0).length).toBe(2);
    expect(ws.fire(p, 3, 0).length).toBe(3);
    expect(ws.fire(p, 5, 0).length).toBe(5);
  });
});

describe('ENM-001 小型敌机', () => {
  it('低HP(small=2)、可被击毁', () => {
    const e = new Enemy('small', GAME_CONFIG, { x: 100, y: 50, hpMul: 1 });
    expect(e.hp).toBe(2);
    expect(e.score).toBe(100);
    e.takeDamage(1);
    expect(e.hp).toBe(1);
    expect(e.active).toBe(true);
    e.takeDamage(1);
    expect(e.active).toBe(false); // HP<=0 死亡
  });
});

describe('ENM-002 中型敌机', () => {
  it('中等 HP、可主动射击（瞄准 aim）', () => {
    const e = new Enemy('medium', GAME_CONFIG, { x: 100, y: 100, hpMul: 1 });
    expect(e.hp).toBe(8);
    expect(e.def.firePattern).toBe('aim');
    const fakeGame = { player: { x: 240, y: 600 }, difficulty: 1, addEnemyBullet: () => {} };
    const bullets = e.shoot({ game: fakeGame });
    expect(bullets.length).toBe(1); // 瞄准 → 单发
  });
});

describe('ENM-003 精英敌机', () => {
  it('高 HP、复杂移动（curve）、较高掉落率', () => {
    const e = new Enemy('elite', GAME_CONFIG, { x: 100, y: 100, hpMul: 1 });
    expect(e.hp).toBe(30);
    expect(e.movement).toBe('curve'); // 曲线移动
    expect(e.def.drop.chance).toBeGreaterThan(0.4); // 高掉落
  });
});

describe('ENM-004 生成', () => {
  it('生成点从屏幕上方进入，不覆盖玩家 HitBox', async () => {
    const game = await makeStartedGame();
    const spawner = new EnemySpawner(GAME_CONFIG);
    spawner.game = game;
    const e = spawner.spawnEnemy('small', {});
    expect(e).toBeTruthy();
    expect(e.y).toBeLessThan(0); // 顶部上方（spawnMarginY=-60）
    // 玩家在底部（y≈710），生成点在屏幕外 → 绝不重叠
    expect(game.player.getHitbox().y).toBeGreaterThan(400);
  });

  it('超过敌人预算(50)时不再生成（§5.4）', async () => {
    const game = await makeStartedGame();
    game.enemies = Array.from({ length: GAME_CONFIG.limits.enemies }, () => ({ active: true }));
    const spawner = new EnemySpawner(GAME_CONFIG);
    spawner.game = game;
    expect(spawner.spawnEnemy('small', {})).toBeNull();
  });

  it('按时间与难度生成（update 驱动）', async () => {
    const game = await makeStartedGame();
    const spawner = new EnemySpawner(GAME_CONFIG);
    spawner.game = game;
    spawner.reset();
    for (let i = 0; i < 2000; i += 16) spawner.update(16, game);
    expect(game.enemies.length).toBeGreaterThan(0);
  });
});

describe('COL-001 玩家弹-敌机碰撞', () => {
  it('命中后敌机扣血；子弹无穿透则销毁；HP<=0 触发死亡', async () => {
    const game = await makeStartedGame();
    // medium HP8：威力翻倍(2)后一枪剩 6，仍能验证「扣血未死」+「非穿透销毁」
    const e = new Enemy('medium', GAME_CONFIG, { x: 200, y: 300, hpMul: 1 });
    game.enemies.push(e);
    const b = new Bullet({ owner: BulletOwner.PLAYER, x: 200, y: 300, vy: -640 });
    game.playerBullets.push(b);
    game.collision.checkAll(game);
    expect(e.hp).toBe(6); // 8-2=6 扣血未死
    expect(b.active).toBe(false); // 非穿透销毁

    const b2 = new Bullet({ owner: BulletOwner.PLAYER, x: 200, y: 300, vy: -640 });
    game.playerBullets.push(b2);
    game.collision.checkAll(game);
    expect(e.hp).toBe(4); // 威力翻倍(2)：medium 8 HP 需 4 枪
    expect(e.active).toBe(true);
    // 补 2 枪 → HP<=0 死亡流程触发
    for (let i = 0; i < 2; i += 1) {
      const b3 = new Bullet({ owner: BulletOwner.PLAYER, x: 200, y: 300, vy: -640 });
      game.playerBullets.push(b3);
      game.collision.checkAll(game);
    }
    expect(e.active).toBe(false); // 死亡
  });

  it('穿透子弹(pierce=1)命中后不销毁，剩余穿透次数-1', async () => {
    const game = await makeStartedGame();
    const e = new Enemy('small', GAME_CONFIG, { x: 200, y: 300, hpMul: 1 });
    game.enemies.push(e);
    const b = new Bullet({ owner: BulletOwner.PLAYER, x: 200, y: 300, vy: -640, pierce: 1 });
    game.playerBullets.push(b);
    game.collision.checkAll(game);
    expect(b.active).toBe(true);
    expect(b.pierce).toBe(0);
  });
});

describe('SCR-001 击毁得分', () => {
  it('按敌人类型增加分数；同一敌人死亡只计分一次', async () => {
    const game = await makeStartedGame();
    const e = new Enemy('small', GAME_CONFIG, { x: 200, y: 300, hpMul: 1 });
    game.enemies.push(e);
    // 两发同时命中
    const b1 = new Bullet({ owner: BulletOwner.PLAYER, x: 200, y: 300, vy: -640 });
    const b2 = new Bullet({ owner: BulletOwner.PLAYER, x: 205, y: 300, vy: -640 });
    game.playerBullets.push(b1, b2);
    game.collision.checkAll(game);
    expect(e.active).toBe(false);
    expect(game.score).toBe(100); // small=100，只计一次
    // 再次碰撞（已死）不得重复计分
    game.collision.checkAll(game);
    expect(game.score).toBe(100);
  });

  it('不同敌人类型分数基线（§5.2：100/300/1000）', () => {
    expect(new Enemy('small', GAME_CONFIG, { hpMul: 1 }).score).toBe(100);
    expect(new Enemy('medium', GAME_CONFIG, { hpMul: 1 }).score).toBe(300);
    expect(new Enemy('elite', GAME_CONFIG, { hpMul: 1 }).score).toBe(1000);
  });
});
