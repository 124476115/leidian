// 测试辅助：构造可注入依赖的 Game 实例（跳过真实 DOM/资源）
import { Game } from '../../js/Game.js';
import { createFakeCanvas } from './fakeCanvas.js';

export function makeGame(opts = {}) {
  return new Game({
    canvas: createFakeCanvas(),
    resource: { loadImages: async () => new Map(), getImage: () => null },
    ...opts,
  });
}

export async function makeStartedGame(opts = {}) {
  const game = makeGame(opts);
  await game.init();
  game.start();
  return game;
}
