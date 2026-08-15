// M7 全面验证：所有敌机类型的子弹朝向必须向下（§BLT-002）
// 覆盖：small/medium/elite × single/aim/triple/fan/burst/默认配置
// 角度约定：0°=向上（vectorFromAngle vy=-cos·speed），故敌方固定角度须 180° 基准 → vy>0
import { describe, it, expect } from 'vitest';
import { Enemy } from '../js/entities/Enemy.js';
import { Boss } from '../js/entities/Boss.js';
import { GAME_CONFIG } from '../js/config/gameConfig.js';

const ALL_PATTERNS = ['single', 'aim', 'triple', 'fan', 'burst'];

function makeFakeGame() {
  return { player: { x: 240, y: 600 }, difficulty: 1, addEnemyBullet: () => {} };
}

describe('所有敌机子弹朝向向下（§BLT-002）', () => {
  // 矩阵：类型 × 弹型
  for (const type of ['small', 'medium', 'elite']) {
    for (const pattern of ALL_PATTERNS) {
      it(`[${type}/${pattern}] 所有子弹 vy>0（朝下）`, () => {
        const e = new Enemy(type, GAME_CONFIG, { x: 100, y: 100, hpMul: 1 });
        e.def = { ...e.def, firePattern: pattern, fireRateMs: 100 };
        const bullets = e.shoot({ game: makeFakeGame() });
        expect(bullets.length).toBeGreaterThan(0);
        for (const b of bullets) expect(b.vy).toBeGreaterThan(0);
      });
    }
  }

  // 真实默认配置（不覆盖 firePattern）
  it('small 默认射击朝下', () => {
    const e = new Enemy('small', GAME_CONFIG, { x: 100, y: 100, hpMul: 1 });
    const bullets = e.shoot({ game: makeFakeGame() });
    expect(bullets.length).toBeGreaterThan(0);
    for (const b of bullets) expect(b.vy).toBeGreaterThan(0);
  });

  it('medium 默认(aim)瞄准射击朝下', () => {
    const e = new Enemy('medium', GAME_CONFIG, { x: 100, y: 100, hpMul: 1 });
    const bullets = e.shoot({ game: makeFakeGame() });
    expect(bullets.length).toBeGreaterThan(0);
    for (const b of bullets) expect(b.vy).toBeGreaterThan(0);
  });

  it('elite 默认(fan)扇形射击朝下', () => {
    const e = new Enemy('elite', GAME_CONFIG, { x: 100, y: 100, hpMul: 1 });
    const bullets = e.shoot({ game: makeFakeGame() });
    expect(bullets.length).toBeGreaterThan(0);
    for (const b of bullets) expect(b.vy).toBeGreaterThan(0);
  });

  it('Boss ATTACK_1 瞄准三向朝下 + RAGE 扇形朝下（回归）', () => {
    const boss = new Boss(GAME_CONFIG, { y: 90 });
    const fakeGame = { ...makeFakeGame(), enemyBullets: [] };
    const fired = [];
    fakeGame.addEnemyBullet = (b) => fired.push(b);
    // ATTACK_1（含 angleTo 瞄准玩家，玩家在下方 → 朝下）
    boss.state.transitionTo('ATTACK_1');
    const before = fired.length;
    boss._attack(16, { game: fakeGame });
    const attack1 = fired.slice(before);
    expect(attack1.length).toBe(3);
    for (const b of attack1) expect(b.vy).toBeGreaterThan(0);
    // RAGE 扇形（重置 attackTimer 冷却后再发射）
    boss.state.transitionTo('RAGE');
    boss.attackTimer = 0;
    const before2 = fired.length;
    boss._attack(16, { game: fakeGame });
    const rage = fired.slice(before2);
    expect(rage.length).toBeGreaterThan(0);
    for (const b of rage) expect(b.vy).toBeGreaterThan(0);
  });
});
