// M7 UI 修复：游戏结束时结算面板「最高分」不显示 0（bug：_refreshHigh 未更新 #resultHigh）
import { describe, it, expect } from 'vitest';
import { UI } from '../js/UI.js';
import { GameState } from '../js/config/gameConfig.js';

/** 最小 fake DOM：querySelector 按选择器缓存带 textContent/classList 的假元素。 */
function makeFakeDoc() {
  const els = {};
  const doc = {
    querySelector(sel) {
      if (!els[sel]) {
        els[sel] = {
          textContent: '',
          classList: { toggle() {}, contains() { return false; } },
          addEventListener() {},
        };
      }
      return els[sel];
    },
  };
  return { doc, els };
}

function makeGame(overrides = {}) {
  return {
    state: { current: GameState.GAME_OVER },
    score: 0,
    highScore: 0,
    audio: { isMuted: () => false, toggleMute: () => false },
    storage: { setSoundEnabled: () => {} },
    ...overrides,
  };
}

describe('结算界面最高分显示（bug 修复）', () => {
  it('GAME_OVER 时 #resultHigh 显示实际最高分（非 0）', () => {
    const { doc, els } = makeFakeDoc();
    const ui = new UI(doc);
    const game = makeGame({ score: 1500, highScore: 1500 });
    ui.sync(game); // 首次 sync 触发 _applyState
    expect(els['#resultHigh'].textContent).toBe('最高分：1500');
    expect(els['#resultScore'].textContent).toBe('本局得分：1500');
  });

  it('VICTORY 时同样显示实际最高分', () => {
    const { doc, els } = makeFakeDoc();
    const ui = new UI(doc);
    const game = makeGame({ state: { current: GameState.VICTORY }, score: 800, highScore: 800 });
    ui.sync(game);
    expect(els['#resultHigh'].textContent).toBe('最高分：800');
  });

  it('未破纪录时显示历史最高分（非 0）', () => {
    const { doc, els } = makeFakeDoc();
    const ui = new UI(doc);
    // 历史最高 5000，本局 1200（未破纪录）
    const game = makeGame({ score: 1200, highScore: 5000 });
    ui.sync(game);
    expect(els['#resultHigh'].textContent).toBe('最高分：5000');
    expect(els['#resultRecord'].textContent).toBe(''); // 无新纪录标记
  });
});
