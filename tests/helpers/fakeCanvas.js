// 测试辅助：无 DOM 环境下的 Canvas / 2D context 桩
// 使 Game 等模块可在 Node/Vitest 中实例化与执行渲染路径。

export function createFakeContext() {
  const target = {
    canvas: null,
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    font: '',
    lineWidth: 1,
    textAlign: 'left',
  };
  return new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop];
      // 任何未定义的绘图方法 → no-op
      return (...args) => {};
    },
    set(obj, prop, value) {
      obj[prop] = value;
      return true;
    },
  });
}

export function createFakeCanvas(width = 480, height = 800) {
  const canvas = {
    width,
    height,
    style: {},
    getContext: () => createFakeContext(),
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
  };
  return canvas;
}
