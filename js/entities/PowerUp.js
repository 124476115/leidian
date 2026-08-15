// PowerUp — 道具实体（§PWR-001~003 / §COL-004）
// 类型：weapon(武器强化) / life(生命) / shield(护盾，§PWR-003 5 秒) / bomb(炸弹)
// 接触玩家即应用效果并销毁，仅生效一次（§COL-004）。

import { GAME_CONFIG, PowerUpType } from '../config/gameConfig.js';
import { nextId, isOffscreen } from '../utils/math.js';

export class PowerUp {
  constructor(type, x, y, config = GAME_CONFIG) {
    this.id = nextId('pwr');
    this.type = type;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = config.powerUps.fallSpeed; // 下落
    this.width = config.powerUps.size.width;
    this.height = config.powerUps.size.height;
    this.config = config;
    this.active = true;
    this.consumed = false; // §COL-004 仅生效一次
  }

  update(dt) {
    if (!this.active) return;
    const dtSec = dt / 1000;
    this.y += this.vy * dtSec;
    if (isOffscreen(this)) this.active = false;
  }

  /**
   * 应用道具效果（§PWR-001~003）。由 Game/CollisionManager 调用一次。
   * @returns {{type:string, applied:boolean, rewardScore:number}}
   */
  apply(player) {
    if (this.consumed || !this.active) return { type: this.type, applied: false, rewardScore: 0 };
    this.consumed = true;
    let rewardScore = 0;
    switch (this.type) {
      case PowerUpType.WEAPON: {
        // §WPN-002：5 级再次拾取转换为分数奖励
        if (!player.upgradeWeapon()) {
          rewardScore = this.config.scoring.maxWeaponReward; // 500
        }
        break;
      }
      case PowerUpType.LIFE: {
        // §PWR-002：不超过 maxLife；满命转换奖励
        if (!player.addLife()) {
          rewardScore = this.config.scoring.maxLifeReward; // 200
        }
        break;
      }
      case PowerUpType.SHIELD: {
        // §PWR-003：5 秒护盾（无敌），到期自动恢复
        player.shieldTimer = this.config.powerUps.shieldDurationMs;
        break;
      }
      case PowerUpType.BOMB: {
        // 炸弹（新增）：+1，上限 maxBombs（3）；满额转换分数奖励
        if (!player.addBomb()) {
          rewardScore = this.config.scoring.maxBombReward; // 300
        }
        break;
      }
      default:
        break;
    }
    this.active = false;
    return { type: this.type, applied: true, rewardScore };
  }

  render(ctx) {
    if (!this.active) return;
    const colorMap = {
      [PowerUpType.WEAPON]: '#ff9800',
      [PowerUpType.LIFE]: '#4caf50',
      [PowerUpType.SHIELD]: '#29b6f6',
      [PowerUpType.BOMB]: '#f44336',
    };
    ctx.fillStyle = colorMap[this.type] || '#ff9800';
    ctx.fillRect(this.x, this.y, this.width, this.height);
    ctx.strokeStyle = '#ffffff';
    ctx.strokeRect(this.x + 2, this.y + 2, this.width - 4, this.height - 4);
  }
}
