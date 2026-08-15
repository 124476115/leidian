// StorageAdapter — 本地存储（§9.4）
// localStorage key: "raiden_game_settings"
// { "highScore": 125000, "soundEnabled": true }
// 规格（§9.4/§12）：读取失败或 JSON 损坏时使用默认值，不得阻断游戏。
// localStorage 不可用时降级为内存存储（§12）。

const STORAGE_KEY = 'raiden_game_settings';

const DEFAULTS = Object.freeze({
  highScore: 0,
  soundEnabled: true,
});

export class StorageAdapter {
  /**
   * @param {Storage|null} storage 注入的 storage（测试可传内存桩）；默认取 globalThis.localStorage
   */
  constructor(storage = null) {
    this.storage = null;
    this.memory = { ...DEFAULTS };
    this.available = false;
    const probe = '__raiden_probe__';
    try {
      let candidate = storage;
      if (candidate === null || candidate === undefined) {
        candidate = typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
      }
      if (candidate) {
        candidate.setItem(probe, '1');
        candidate.removeItem(probe);
        this.storage = candidate;
        this.available = true;
      }
    } catch {
      // localStorage 不可用（隐私模式/禁用/注入桩抛错）：降级为内存
      this.available = false;
      this.storage = null;
    }
  }

  loadSettings() {
    // §12：不可用/损坏时回退内存级持久化，不得返回丢失内存值的纯默认值
    if (!this.available || !this.storage) return { ...this.memory };
    const result = { ...DEFAULTS };
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return { ...this.memory }; // 无存档 → 内存值（默认）
      const parsed = JSON.parse(raw);
      if (typeof parsed.highScore === 'number' && parsed.highScore >= 0) {
        result.highScore = Math.floor(parsed.highScore);
      }
      if (typeof parsed.soundEnabled === 'boolean') {
        result.soundEnabled = parsed.soundEnabled;
      }
      this.memory = result;
    } catch {
      // JSON 损坏/读取失败：使用内存级值（§12）
      return { ...this.memory };
    }
    return result;
  }

  saveSettings(settings) {
    this.memory = { ...this.memory, ...settings };
    if (!this.available || !this.storage) return; // 内存级持久化
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.memory));
    } catch {
      // 写失败（配额等）：保持内存值，不阻断
    }
  }

  // 最高分快捷方法
  getHighScore() {
    return this.loadSettings().highScore;
  }

  setHighScore(score) {
    this.saveSettings({ highScore: score });
  }

  getSoundEnabled() {
    return this.loadSettings().soundEnabled;
  }

  setSoundEnabled(enabled) {
    this.saveSettings({ soundEnabled: enabled });
  }
}
