// InputManager — 输入管理（§10.4）
// 职责：保存按键当前状态，移动逻辑按帧读取状态（§PLY-001 按住键连续移动，
// 不依赖单次 keydown）。纯逻辑可测：直接调用 handleKeyDown/Up 即可。
//
// 键位映射（§10.4）：
//   移动: WASD + 方向键   射击: Space   暂停/继续: P / Esc

const KEY_MAP = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  fire: ['Space'],
  pause: ['KeyP', 'Escape'],
};

export class InputManager {
  constructor(target = typeof window !== 'undefined' ? window : null, config = null) {
    this.target = target; // 默认 window（浏览器）；测试桩/Node 为 null 时不绑定真实事件
    this.pressed = new Set(); // 当前按住的物理键码
    this._pausePending = false; // P/Esc 的按下沿（边沿触发，防重复）
    this._firePending = false; // Space 的按下沿（触发炸弹，按住不重复）
    this._boundDown = null;
    this._boundUp = null;
    this.touch = { active: false, id: null, dx: 0, dy: 0 }; // §MOB-001 触控
    this._config = config;
  }

  bind() {
    if (!this.target) return;
    this._boundDown = (e) => this.handleKeyDown(e.code);
    this._boundUp = (e) => this.handleKeyUp(e.code);
    this.target.addEventListener('keydown', this._boundDown);
    this.target.addEventListener('keyup', this._boundUp);
    this.target.addEventListener('blur', () => this.handleBlur());
  }

  unbind() {
    if (!this.target) return;
    if (this._boundDown) this.target.removeEventListener('keydown', this._boundDown);
    if (this._boundUp) this.target.removeEventListener('keyup', this._boundUp);
  }

  // ---- 状态读写（测试可直呼）----

  handleKeyDown(code) {
    if (this.pressed.has(code)) return; // 按住重复触发只算一次（边沿）
    this.pressed.add(code);
    if (KEY_MAP.pause.includes(code)) this._pausePending = true;
    if (KEY_MAP.fire.includes(code)) this._firePending = true; // Space 按下沿 → 炸弹
  }

  handleKeyUp(code) {
    this.pressed.delete(code);
  }

  // 窗口失焦时清空按键，避免“卡键”
  handleBlur() {
    this.pressed.clear();
  }

  isDown(code) {
    return this.pressed.has(code);
  }

  // 暂停边沿：返回 true 并清除，保证 P/Esc 只触发一次切换
  consumePause() {
    const v = this._pausePending;
    this._pausePending = false;
    return v;
  }

  // 射击/炸弹按下沿：Space 每按一次消费一次（§炸弹：一次按键放一颗炸弹）
  consumeFireEdge() {
    const v = this._firePending;
    this._firePending = false;
    return v;
  }

  // 移动向量（§10.4）：x/y ∈ {-1,0,1}，屏幕坐标 y 向上为负
  getMovementVector() {
    const up = KEY_MAP.up.some((c) => this.pressed.has(c));
    const down = KEY_MAP.down.some((c) => this.pressed.has(c));
    const left = KEY_MAP.left.some((c) => this.pressed.has(c));
    const right = KEY_MAP.right.some((c) => this.pressed.has(c));
    let x = 0;
    let y = 0;
    if (up) y -= 1;
    if (down) y += 1;
    if (left) x -= 1;
    if (right) x += 1;
    // 触控叠加（§MOB-001）：拖动产生的位移转换为速度方向
    if (this.touch.active && (this.touch.dx !== 0 || this.touch.dy !== 0)) {
      x = Math.sign(this.touch.dx);
      y = Math.sign(this.touch.dy);
    }
    // 归一化斜向移动（速度一致）
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  isFireHeld() {
    return KEY_MAP.fire.some((c) => this.pressed.has(c)) || this.touch.active;
  }

  // ---- 触控（§MOB-001）----
  setTouchActive(active, id = null) {
    this.touch.active = active;
    this.touch.id = id;
    if (!active) {
      this.touch.dx = 0;
      this.touch.dy = 0;
    }
  }

  setTouchDelta(dx, dy) {
    this.touch.dx = dx;
    this.touch.dy = dy;
  }
}
