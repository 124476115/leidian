// M1 玩家移动 — 对应 Requirement: PLY-001, PLY-002
import { describe, it, expect } from 'vitest';
import { Player } from '../js/entities/Player.js';
import { InputManager } from '../js/core/InputManager.js';

describe('PLY-001 移动', () => {
  it('按住方向键时连续移动，不依赖单次 keydown', () => {
    const p = new Player();
    const input = new InputManager();
    input.handleKeyDown('KeyD'); // 按住不放（无 keyup）
    const startX = p.x;
    p.update(100, { input });
    const after1 = p.x;
    expect(after1).toBeGreaterThan(startX);
    p.update(100, { input }); // 连续帧仍移动
    expect(p.x).toBeGreaterThan(after1);
  });

  it('松开按键后停止移动', () => {
    const p = new Player();
    const input = new InputManager();
    input.handleKeyDown('KeyD');
    p.update(100, { input });
    const before = p.x;
    input.handleKeyUp('KeyD');
    p.update(100, { input });
    expect(p.x).toBe(before);
  });

  it('WASD 与方向键均可移动', () => {
    const p = new Player();
    const input = new InputManager();
    const startY = p.y;
    input.handleKeyDown('ArrowUp');
    p.update(100, { input });
    expect(p.y).toBeLessThan(startY); // 向上 = y 减小
    input.handleKeyUp('ArrowUp');
    input.handleKeyDown('KeyS');
    const yAfterUp = p.y;
    p.update(100, { input });
    expect(p.y).toBeGreaterThan(yAfterUp); // 向下 = y 增大
  });

  it('速度按 deltaTime 比例（300 px/s）', () => {
    const p = new Player();
    p.x = 100; // 留足右移空间，避免边界钳制干扰测速
    const input = new InputManager();
    input.handleKeyDown('KeyD');
    const before = p.x;
    p.update(1000, { input }); // 1 秒 → 300px
    expect(p.x - before).toBeCloseTo(300, 0);
  });
});

describe('PLY-002 边界', () => {
  it('玩家 HitBox 始终位于逻辑画布(480x800)内', () => {
    const p = new Player();
    // 极端越界输入
    p.move(-10000, -10000, 16);
    let hb = p.getHitbox();
    expect(hb.x).toBeGreaterThanOrEqual(0);
    expect(hb.y).toBeGreaterThanOrEqual(0);
    p.move(10000, 10000, 16);
    hb = p.getHitbox();
    expect(hb.x + hb.width).toBeLessThanOrEqual(480);
    expect(hb.y + hb.height).toBeLessThanOrEqual(800);
  });

  it('按住方向键 5 秒不越界', () => {
    const p = new Player();
    const input = new InputManager();
    input.handleKeyDown('ArrowDown');
    input.handleKeyDown('ArrowRight');
    for (let i = 0; i < 300; i += 1) p.update(16, { input }); // ~4.8s
    const hb = p.getHitbox();
    expect(hb.x + hb.width).toBeLessThanOrEqual(480);
    expect(hb.y + hb.height).toBeLessThanOrEqual(800);
  });
});
