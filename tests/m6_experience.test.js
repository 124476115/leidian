// M6 体验与兼容 — 对应 Requirement: AUD-001, AUD-002, MOB-001, NFR-001/003/006/007, §12, §13.3
import { describe, it, expect } from 'vitest';
import { AudioManager } from '../js/core/AudioManager.js';
import { InputManager } from '../js/core/InputManager.js';
import { Enemy } from '../js/entities/Enemy.js';
import { Bullet } from '../js/entities/Bullet.js';
import { Particle } from '../js/entities/Particle.js';
import { GAME_CONFIG, BulletOwner } from '../js/config/gameConfig.js';
import { makeStartedGame } from './helpers/gameFactory.js';

describe('AUD-001 音频', () => {
  it('无 AudioContext 时播放音效不抛错（资源失败不阻断游戏）', () => {
    const audio = new AudioManager();
    audio.unlock(); // Node 环境无 AudioContext → 静默降级
    expect(() => audio.playSfx('shoot')).not.toThrow();
    expect(() => audio.playSfx('nonexistent')).not.toThrow();
  });
});

describe('AUD-002 静音', () => {
  it('toggleMute 可开关声音', () => {
    const audio = new AudioManager();
    expect(audio.isMuted()).toBe(false);
    expect(audio.toggleMute()).toBe(true);
    expect(audio.isMuted()).toBe(true);
    expect(audio.toggleMute()).toBe(false);
  });
});

describe('MOB-001 触控移动', () => {
  it('拖动控制飞机方向；松手停止', () => {
    const input = new InputManager();
    input.setTouchActive(true, 1);
    input.setTouchDelta(120, 0);
    expect(input.getMovementVector().x).toBe(1);
    input.setTouchDelta(0, -80);
    expect(input.getMovementVector().y).toBe(-1);
    input.setTouchActive(false);
    expect(input.getMovementVector()).toEqual({ x: 0, y: 0 });
  });

  it('触控视为按住射击（AUTO 兼容）', () => {
    const input = new InputManager();
    input.setTouchActive(true);
    expect(input.isFireHeld()).toBe(true);
  });
});

describe('NFR-006 可观察性', () => {
  it('getStats 暴露 state / entity counts / fps', async () => {
    const game = await makeStartedGame();
    game.fps = 59.8;
    const s = game.getStats();
    expect(s.state).toBe('PLAYING');
    expect(typeof s.enemies).toBe('number');
    expect(typeof s.playerBullets).toBe('number');
    expect(typeof s.particles).toBe('number');
    expect(s.fps).toBe(59.8);
  });
});

describe('NFR-007 离线', () => {
  it('配置不含外部网络地址（纯静态离线运行）', () => {
    expect(JSON.stringify(GAME_CONFIG)).not.toMatch(/https?:\/\//);
  });
});

describe('§13.3 性能压力场景（NFR-001）', () => {
  it('50 敌机 + 150 玩家弹 + 300 敌弹 + 500 粒子，120 帧更新无停顿', async () => {
    const game = await makeStartedGame();
    const E = GAME_CONFIG.limits.enemies;
    const PB = GAME_CONFIG.limits.playerBullets;
    const EB = GAME_CONFIG.limits.enemyBullets;
    const PT = GAME_CONFIG.limits.particles;
    for (let i = 0; i < E; i += 1) {
      game.enemies.push(new Enemy('small', GAME_CONFIG, { x: 10 + (i % 20) * 22, y: 10 + (i % 12) * 40, hpMul: 1 }));
    }
    for (let i = 0; i < PB; i += 1) {
      game.playerBullets.push(new Bullet({ owner: BulletOwner.PLAYER, x: 10 + (i % 10) * 44, y: 300 + (i % 10) * 30, vy: -640 }));
    }
    for (let i = 0; i < EB; i += 1) {
      game.enemyBullets.push(new Bullet({ owner: BulletOwner.ENEMY, x: 10 + (i % 20) * 23, y: 200, vy: 100 }));
    }
    for (let i = 0; i < PT; i += 1) game.particles.push(new Particle({ x: 1, y: 1 }));
    const t0 = performance.now();
    for (let f = 0; f < 120; f += 1) game.update(16);
    const elapsed = performance.now() - t0;
    expect(elapsed).toBeLessThan(5000); // 宽松阈值（实际远小于）
    // §NFR-003 对象回收，不无限增长
    expect(game.enemies.length).toBeLessThanOrEqual(E + 10);
    expect(game.playerBullets.length).toBeLessThanOrEqual(PB + 10);
    expect(game.enemyBullets.length).toBeLessThanOrEqual(EB + 10);
  });
});
