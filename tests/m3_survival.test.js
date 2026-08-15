// M3 生存循环 — 对应 Requirement: BLT-002, COL-002, COL-003, PLY-004, PLY-005
import { describe, it, expect } from 'vitest';
import { Player } from '../js/entities/Player.js';
import { Enemy } from '../js/entities/Enemy.js';
import { Bullet } from '../js/entities/Bullet.js';
import { GAME_CONFIG, BulletOwner, GameState } from '../js/config/gameConfig.js';
import { makeStartedGame } from './helpers/gameFactory.js';

describe('PLY-004 受击/无敌', () => {
  it('命中时损失生命并进入无敌', () => {
    const p = new Player();
    const life0 = p.life;
    expect(p.takeDamage(1)).toBe(true);
    expect(p.life).toBe(life0 - 1);
    expect(p.invincibleTimer).toBeGreaterThan(0);
  });

  it('同一无敌窗口内不重复扣命（AC-005）', () => {
    const p = new Player();
    const life0 = p.life;
    p.takeDamage(1);
    expect(p.takeDamage(1)).toBe(false);
    expect(p.takeDamage(1)).toBe(false);
    expect(p.life).toBe(life0 - 1);
  });

  it('无敌窗口(2s)结束后可再次受击', () => {
    const p = new Player();
    const life0 = p.life;
    p.takeDamage(1);
    p.update(2100, { input: { getMovementVector: () => ({ x: 0, y: 0 }) } });
    expect(p.invincibleTimer).toBe(0);
    expect(p.takeDamage(1)).toBe(true);
    expect(p.life).toBe(life0 - 2);
  });
});

describe('PLY-005 死亡', () => {
  it('生命<=0 进入 GAME_OVER（幂等）', async () => {
    const game = await makeStartedGame();
    game.player.life = 0;
    expect(game.gameOver()).toBe(true);
    expect(game.state.is(GameState.GAME_OVER)).toBe(true);
    expect(game.gameOver()).toBe(false); // 幂等：不重复执行
  });

  it('GAME_OVER 后停止生成新敌人，进入结算状态', async () => {
    const game = await makeStartedGame();
    game.player.life = 0;
    game.gameOver();
    const countBefore = game.enemies.length;
    game.update(2000); // 即使推进时间也不产生新敌人
    expect(game.state.is(GameState.GAME_OVER)).toBe(true);
    expect(game.enemies.length).toBe(countBefore);
  });
});

describe('BLT-002 敌方子弹', () => {
  it('medium 瞄准射击产生 1 发向下子弹', () => {
    const e = new Enemy('medium', GAME_CONFIG, { x: 100, y: 100, hpMul: 1 });
    const fakeGame = {
      player: { x: 240, y: 600 },
      difficulty: 1,
      addEnemyBullet: () => {},
    };
    const bullets = e.shoot({ game: fakeGame });
    expect(bullets.length).toBe(1); // aim → 单发瞄准
    expect(bullets[0].vy).toBeGreaterThan(0); // 向下运动
    expect(bullets[0].vx).not.toBe(0); // 瞄准方向有水平分量
  });

  it('elite 扇形攻击产生多弹（fan）且方向向下（bug 修复：固定角度朝上）', () => {
    const e = new Enemy('elite', GAME_CONFIG, { x: 100, y: 100, hpMul: 1 });
    const fakeGame = { player: { x: 240, y: 600 }, difficulty: 1, addEnemyBullet: () => {} };
    const bullets = e.shoot({ game: fakeGame });
    expect(bullets.length).toBe(5); // fan -20~+20 step10
    // §BLT-002：敌弹朝下（0°=向上约定需 180° 翻转；此前固定角度弹幕全朝上）
    for (const b of bullets) expect(b.vy).toBeGreaterThan(0);
  });

  it('三向固定角度弹幕方向向下（triple）', () => {
    const e = new Enemy('medium', GAME_CONFIG, { x: 100, y: 100, hpMul: 1 });
    // 覆盖为 triple 模式
    e.def = { ...e.def, firePattern: 'triple', fireRateMs: 100 };
    const fakeGame = { player: { x: 240, y: 600 }, difficulty: 1, addEnemyBullet: () => {} };
    const bullets = e.shoot({ game: fakeGame });
    expect(bullets.length).toBe(3);
    for (const b of bullets) expect(b.vy).toBeGreaterThan(0); // 向下
  });

  it('敌方子弹离屏或超寿命后回收（不得无限存留）', () => {
    const b = new Bullet({ owner: BulletOwner.ENEMY, x: 100, y: 100, vy: 100 });
    // 离屏
    b.y = 900;
    b.update(16);
    expect(b.active).toBe(false);
    // 超寿命兜底
    const b2 = new Bullet({ owner: BulletOwner.ENEMY, x: 100, y: 100, vy: 0 });
    b2.age = b2.maxLifetimeMs - 1;
    b2.update(2);
    expect(b2.active).toBe(false);
  });
});

describe('COL-002 敌弹-玩家', () => {
  it('非无敌状态下扣生命；命中子弹销毁；进入无敌', async () => {
    const game = await makeStartedGame();
    const b = new Bullet({ owner: BulletOwner.ENEMY, x: game.player.x, y: game.player.y, vy: 100 });
    game.enemyBullets.push(b);
    const life0 = game.player.life;
    game.collision.checkAll(game);
    expect(game.player.life).toBe(life0 - 1);
    expect(b.active).toBe(false);
    expect(game.player.invincibleTimer).toBeGreaterThan(0);
  });

  it('连续被多颗子弹同时命中只扣 1 条生命（AC-005）', async () => {
    const game = await makeStartedGame();
    const b1 = new Bullet({ owner: BulletOwner.ENEMY, x: game.player.x, y: game.player.y, vy: 100 });
    const b2 = new Bullet({ owner: BulletOwner.ENEMY, x: game.player.x, y: game.player.y, vy: 100 });
    game.enemyBullets.push(b1, b2);
    game.collision.checkAll(game);
    expect(game.player.life).toBe(2); // 3-1=2，只扣一次
  });
});

describe('COL-003 敌机-玩家', () => {
  it('接触造成伤害；普通敌机销毁；无敌期间不重复扣命', async () => {
    const game = await makeStartedGame();
    const px = game.player.x;
    const py = game.player.y;
    const e1 = new Enemy('small', GAME_CONFIG, { x: px, y: py, hpMul: 1 });
    game.enemies.push(e1);
    const life0 = game.player.life;
    game.collision.checkAll(game);
    expect(game.player.life).toBe(life0 - 1);
    expect(e1.active).toBe(false); // 普通敌机销毁

    // 无敌期间第二架敌机撞上：销毁但不扣命
    const e2 = new Enemy('small', GAME_CONFIG, { x: px, y: py, hpMul: 1 });
    game.enemies.push(e2);
    const life1 = game.player.life;
    game.collision.checkAll(game);
    expect(game.player.life).toBe(life1);
    expect(e2.active).toBe(false);
  });
});
