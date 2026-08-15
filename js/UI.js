// UI — DOM 界面控制器（menu / pause / result 覆盖层）
// 与 Game 解耦：UI 通过 sync(game) 轮询状态切换覆盖层与文字。
import { GameState } from './config/gameConfig.js';

export class UI {
  constructor(doc) {
    this.doc = doc;
    this.el = {};
    this._lastState = null;
    this._lastScore = -1;
    this._lastHigh = -1;
  }

  _q(sel) {
    if (!this.el[sel]) this.el[sel] = this.doc.querySelector(sel);
    return this.el[sel];
  }

  /** 在 main.js 中绑定按钮与 Game 的交互。 */
  bind(game) {
    const on = (sel, fn) => {
      const btn = this._q(sel);
      if (btn) btn.addEventListener('click', () => {
        game.audio.unlock(); // §10.5 用户手势解锁音频
        fn();
      });
    };
    on('#btnStart', () => game.start());
    on('#btnResume', () => game.resume());
    on('#btnRestart', () => game.restart());
    on('#btnMenu', () => game.toMenu());
    on('#btnSound', () => {
      const muted = game.audio.toggleMute();
      game.storage.setSoundEnabled(!muted); // §AUD-002 写入 localStorage
      this._refreshSoundBtn(muted);
    });
    return this;
  }

  /** 每帧由 main.js 调用：仅在状态/数值变化时更新 DOM。 */
  sync(game) {
    const st = game.state.current;
    if (st !== this._lastState) {
      this._lastState = st;
      this._applyState(st, game);
    }
    if (game.score !== this._lastScore) {
      this._lastScore = game.score;
      const s = this._q('#hudScore');
      if (s) s.textContent = String(game.score);
    }
    if (game.highScore !== this._lastHigh) {
      this._lastHigh = game.highScore;
      this._refreshHigh(game.highScore);
    }
  }

  _applyState(state, game) {
    const show = (sel, on) => {
      const el = this._q(sel);
      if (el) el.classList.toggle('hidden', !on);
    };
    show('#menuScreen', state === GameState.MENU);
    show('#pauseScreen', state === GameState.PAUSED);
    show('#resultScreen', state === GameState.GAME_OVER || state === GameState.VICTORY);

    if (state === GameState.MENU) {
      this._refreshHigh(game.highScore);
      this._refreshSoundBtn(game.audio.isMuted());
      this._refreshControls();
    }
    if (state === GameState.GAME_OVER || state === GameState.VICTORY) {
      const title = this._q('#resultTitle');
      if (title) title.textContent = state === GameState.VICTORY ? '胜利！' : '游戏结束';
      const score = this._q('#resultScore');
      if (score) score.textContent = `本局得分：${game.score}`;
      this._refreshHigh(game.highScore);
      const isNewRecord = game.score > 0 && game.score >= game.highScore;
      const rec = this._q('#resultRecord');
      if (rec) rec.textContent = isNewRecord ? '★ 新纪录！' : '';
    }
  }

  _refreshHigh(high) {
    // 主菜单 + 结算面板都要刷新（bug 修复：结算 #resultHigh 此前从不更新，恒为 0）
    const h = this._q('#highScoreText');
    if (h) h.textContent = `最高分：${high}`;
    const rh = this._q('#resultHigh');
    if (rh) rh.textContent = `最高分：${high}`;
  }

  _refreshSoundBtn(muted) {
    const btn = this._q('#btnSound');
    if (btn) btn.textContent = muted ? '🔇 声音：关' : '🔊 声音：开';
  }

  _refreshControls() {
    const c = this._q('#controlsText');
    if (c) {
      c.textContent = 'WASD / 方向键：移动  ·  Space：射击  ·  P / Esc：暂停';
    }
  }
}
