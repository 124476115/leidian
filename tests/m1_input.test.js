// M1 输入 — 对应 Requirement: SYS-003(暂停输入), §10.4 输入规格
import { describe, it, expect } from 'vitest';
import { InputManager } from '../js/core/InputManager.js';

describe('§10.4 输入规格 / 暂停边沿', () => {
  it('P 与 Esc 均触发暂停边沿', () => {
    for (const code of ['KeyP', 'Escape']) {
      const input = new InputManager();
      input.handleKeyDown(code);
      expect(input.consumePause()).toBe(true);
    }
  });

  it('按住重复 keydown 不重复触发 pause（边沿）', () => {
    const input = new InputManager();
    input.handleKeyDown('KeyP');
    input.handleKeyDown('KeyP'); // 浏览器按住重复事件
    expect(input.consumePause()).toBe(true);
    expect(input.consumePause()).toBe(false);
  });

  it('移动向量正确（WASD + 方向键）', () => {
    const input = new InputManager();
    expect(input.getMovementVector()).toEqual({ x: 0, y: 0 });
    input.handleKeyDown('KeyW');
    expect(input.getMovementVector()).toEqual({ x: 0, y: -1 });
    input.handleKeyUp('KeyW');
    input.handleKeyDown('KeyD');
    expect(input.getMovementVector()).toEqual({ x: 1, y: 0 });
  });

  it('斜向时向量被归一化（长度=1，分量≈0.707）', () => {
    const input = new InputManager();
    input.handleKeyDown('KeyW');
    input.handleKeyDown('KeyD');
    const v = input.getMovementVector();
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
    expect(Math.abs(v.x)).toBeCloseTo(0.7071, 3);
    expect(Math.abs(v.y)).toBeCloseTo(0.7071, 3);
  });

  it('斜向移动归一化（长度≤1）', () => {
    const input = new InputManager();
    input.handleKeyDown('ArrowUp');
    input.handleKeyDown('ArrowLeft');
    const v = input.getMovementVector();
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
  });

  it('失焦清空按键状态（防卡键）', () => {
    const input = new InputManager();
    input.handleKeyDown('KeyD');
    input.handleBlur();
    expect(input.getMovementVector()).toEqual({ x: 0, y: 0 });
  });

  it('bind 后真实键盘事件能驱动移动（§10.4）', () => {
    const listeners = {};
    const fakeWin = {
      addEventListener: (type, fn) => { listeners[type] = fn; },
      removeEventListener: () => {},
    };
    const input = new InputManager(fakeWin);
    input.bind();
    listeners.keydown({ code: 'KeyD' });
    expect(input.getMovementVector().x).toBe(1);
    listeners.keydown({ code: 'KeyA' });
    expect(input.getMovementVector().x).toBe(0); // 左右抵消
    listeners.keyup({ code: 'KeyD' });
    expect(input.getMovementVector().x).toBe(-1);
  });

  it('浏览器环境下默认绑定 window（Game.init 后键盘可用）', () => {
    const fakeWin = { addEventListener: () => {}, removeEventListener: () => {} };
    const origWin = globalThis.window;
    globalThis.window = fakeWin;
    try {
      const input = new InputManager();
      expect(input.target).toBe(fakeWin); // 默认绑定 window
    } finally {
      if (origWin === undefined) delete globalThis.window;
      else globalThis.window = origWin;
    }
  });
});
