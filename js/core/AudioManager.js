// AudioManager — 音频管理（§10.5）
// 统一管理 BGM、SFX、音量与静音，不允许各 Entity 直接创建 Audio 元素。
// 首次播放应由用户交互触发（§10.5 浏览器自动播放策略兼容）。
// 音频资源失败/不可用时不阻断游戏（§12 AUD-001）。

const SFX = {
  shoot: { freq: 880, type: 'square', dur: 0.06, vol: 0.12 },
  hit: { freq: 220, type: 'sawtooth', dur: 0.1, vol: 0.15 },
  explosion: { freq: 90, type: 'sawtooth', dur: 0.35, vol: 0.2 },
  powerup: { freq: 660, type: 'triangle', dur: 0.12, vol: 0.15 },
  gameover: { freq: 150, type: 'sawtooth', dur: 0.6, vol: 0.18 },
  victory: { freq: 523, type: 'triangle', dur: 0.5, vol: 0.18 },
  bomb: { freq: 60, type: 'sawtooth', dur: 0.5, vol: 0.25 }, // 炸弹清屏（2026-08-15）
};

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._unlocked = false;
  }

  /** 由用户交互调用，解锁 AudioContext（§10.5）。幂等。 */
  unlock() {
    if (this._unlocked) return;
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return; // 不支持 → 静默降级
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.6;
      this.master.connect(this.ctx.destination);
      this._unlocked = true;
    } catch {
      this.ctx = null; // 音频不可用 → 降级
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.6;
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  /** 播放一段简单音效；资源失败/未解锁时静默跳过（§AUD-001）。 */
  playSfx(name) {
    if (!this._unlocked || !this.ctx || this.muted) return;
    const def = SFX[name];
    if (!def) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = def.type;
      osc.frequency.value = def.freq;
      gain.gain.setValueAtTime(def.vol, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + def.dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start();
      osc.stop(this.ctx.currentTime + def.dur);
    } catch {
      // 播放失败不阻断游戏
    }
  }

  /** BGM 占位：可加载循环音频；V1.0 未含资源时静默。 */
  setBgmEnabled(enabled) {
    this._bgm = enabled;
  }
}
