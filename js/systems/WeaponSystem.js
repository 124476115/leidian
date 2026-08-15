// WeaponSystem — 武器系统（§8.5）
// 必须依据配置表产生弹型（§4.2），不允许在 Player.shoot() 中堆叠等级判断。
import { GAME_CONFIG, BulletOwner } from '../config/gameConfig.js';
import { Bullet } from '../entities/Bullet.js';
import { vectorFromAngle, clamp } from '../utils/math.js';

export class WeaponSystem {
  constructor(config = GAME_CONFIG) {
    this.config = config;
    this.game = null; // 装配时注入，用于将子弹加入场景
  }

  /**
   * §8.5 fire(player, weaponLevel, now): Bullet[]
   * 按配置表 weaponPatterns 产生弹型。
   */
  fire(player, weaponLevel, now = 0) {
    const lvl = clamp(weaponLevel, 1, this.config.player.maxWeaponLevel);
    const pattern = this.config.weaponPatterns[lvl] || this.config.weaponPatterns[1];
    const bullets = [];
    const bw = this.config.playerBullet.width;
    const bh = this.config.playerBullet.height;

    for (const shot of pattern) {
      const v = vectorFromAngle(shot.angle, shot.speed);
      const b = new Bullet({
        owner: BulletOwner.PLAYER,
        x: player.x + shot.offsetX - bw / 2,
        y: player.y - player.p.visual.height / 2 - bh,
        vx: v.vx,
        vy: v.vy,
        damage: shot.damage,
        width: bw,
        height: bh,
      });
      bullets.push(b);
      if (this.game) this.game.addPlayerBullet(b);
    }
    return bullets;
  }
}
