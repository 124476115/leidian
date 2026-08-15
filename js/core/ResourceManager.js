// ResourceManager — 资源管理（§10.5 / §12 错误处理）
// 图片/音频资源失败时使用占位或跳过装饰资源，核心游戏继续（§12）。

const IMAGE_PATHS = {
  player: 'assets/images/player.png',
  small: 'assets/images/enemy_small.png',
  medium: 'assets/images/enemy_medium.png',
  elite: 'assets/images/enemy_elite.png',
  boss: 'assets/images/boss.png',
  bulletPlayer: 'assets/images/bullet_player.png',
  bulletEnemy: 'assets/images/bullet_enemy.png',
  powerup_weapon: 'assets/images/powerup_weapon.png',
  powerup_life: 'assets/images/powerup_life.png',
  powerup_shield: 'assets/images/powerup_shield.png',
};

export class ResourceManager {
  constructor() {
    this.images = new Map();
    this.audioBuffers = new Map();
  }

  /** 加载全部图片资源；失败项以占位标记记录，不抛出（§12）。 */
  async loadImages(baseUrl = '') {
    const results = await Promise.allSettled(
      Object.entries(IMAGE_PATHS).map(async ([key, path]) => {
        const img = new Image();
        img.src = baseUrl + path;
        await img.decode();
        this.images.set(key, img);
      }),
    );
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        // 图片资源失败 → 使用占位图；核心游戏继续（§12）
        const key = Object.keys(IMAGE_PATHS)[i];
        this.images.set(key, this._placeholderImage(key));
      }
    });
    return this.images;
  }

  getImage(key) {
    return this.images.get(key) || this._placeholderImage(key);
  }

  // 占位：canvas 生成的纯色块，避免 null 崩溃
  _placeholderImage(key) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#6688ff';
    ctx.fillRect(0, 0, 32, 32);
    return c;
  }
}
