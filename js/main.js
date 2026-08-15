// main.js — 引导与主循环（§10.1 Game Loop）
// 主循环使用 requestAnimationFrame；deltaTime 上限钳制 50ms，防止切后台后超大位移。
import { Game } from './Game.js';
import { UI } from './UI.js';

async function boot() {
  const canvas = document.getElementById('gameCanvas');
  const game = new Game({ canvas, ui: new UI(document) });
  await game.init();
  window.__game = game; // §NFR-006 开发可观察性（Debug 入口）

  // 首次用户交互解锁音频（§10.5 浏览器自动播放策略）
  const unlockAudio = () => game.audio.unlock();
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  document.addEventListener('keydown', unlockAudio, { once: true });

  // §MOB-001 触控移动：拖动 Canvas 控制飞机；touch-action:none 阻止滚动（CSS）
  let lastTouch = null;
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    unlockAudio();
    game.input.setTouchActive(true, e.pointerId);
    lastTouch = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!game.input.touch.active || e.pointerId !== game.input.touch.id || !lastTouch) return;
    e.preventDefault();
    game.input.setTouchDelta(e.clientX - lastTouch.x, e.clientY - lastTouch.y);
    lastTouch = { x: e.clientX, y: e.clientY };
  });
  const endTouch = (e) => {
    if (e.pointerId === game.input.touch.id) game.input.setTouchActive(false);
  };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);

  // §10.1 主循环
  let last = performance.now();
  let fpsFrames = 0;
  let fpsLast = last;
  function loop(now) {
    const dt = Math.min(now - last, 50); // 防止切后台后超大步长
    last = now;
    // §NFR-006 FPS 统计
    fpsFrames += 1;
    if (now - fpsLast >= 500) {
      game.fps = (fpsFrames * 1000) / (now - fpsLast);
      fpsFrames = 0;
      fpsLast = now;
    }
    game.update(dt); // update 内部按状态门控（含暂停输入，§SYS-003）
    game.render();
    game.syncUi();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
