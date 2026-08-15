// CollisionManager — 碰撞管理（§8.4 / §13.2 碰撞测试矩阵）
// V1.0 使用 AABB。检测矩阵：
//   PlayerBullet×Enemy/Boss 是 → 敌人扣血；子弹按 pierce 规则
//   EnemyBullet×Player      是 → 非无敌扣生命；子弹销毁
//   Enemy×Player            是 → 玩家受伤；普通敌机销毁
//   PowerUp×Player          是 → 应用效果并销毁
//   PlayerBullet×EnemyBullet / Enemy×Enemy 否
import { PowerUp } from '../entities/PowerUp.js';
import { Particle } from '../entities/Particle.js';
import { PowerUpType } from '../config/gameConfig.js';
import { intersects } from '../utils/collision.js';

export class CollisionManager {
  /** §10.2 步骤 6：统一入口 */
  checkAll(game) {
    this.checkPlayerBulletsVsEnemies(game);
    this.checkEnemyBulletsVsPlayer(game);
    this.checkEnemiesVsPlayer(game);
    this.checkPowerUpsVsPlayer(game);
  }

  /** §COL-001 玩家弹-敌机：命中扣血，子弹按穿透规则销毁；HP<=0 触发死亡流程。 */
  checkPlayerBulletsVsEnemies(game) {
    for (const b of game.playerBullets) {
      if (!b.active) continue;
      // Boss 优先命中（§COL-001 含 Boss）
      const boss = game.boss;
      if (b.active && boss && boss.active && intersects(b, boss.getHitbox())) {
        if (boss.takeDamage(b.damage)) {
          this._scoreKill(game, boss);
          this._explosion(game, boss); // §BOS-004 播放爆炸
          this._bossDrop(game, boss); // §4.3 Boss 掉落=固定奖励
        }
        if (b.pierce > 0) b.pierce -= 1;
        else b.active = false;
      }
      if (!b.active) continue;
      for (const e of game.enemies) {
        if (!e.active) continue;
        if (intersects(b, e.getHitbox())) {
          if (e.takeDamage(b.damage)) {
            this._scoreKill(game, e);
            this._drop(game, e);
            this._explosion(game, e);
          }
          if (b.pierce > 0) b.pierce -= 1;
          else b.active = false;
          if (!b.active) break;
        }
      }
    }
  }

  /** §COL-002 敌弹-玩家：非无敌扣生命；命中子弹销毁；进入无敌。 */
  checkEnemyBulletsVsPlayer(game) {
    const player = game.player;
    const phb = player.getHitbox();
    for (const b of game.enemyBullets) {
      if (!b.active) continue;
      if (intersects(b, phb)) {
        b.active = false; // 命中子弹销毁
        const damaged = player.takeDamage(b.damage);
        if (damaged) this._onPlayerHit(game);
      }
    }
  }

  /** §COL-003 敌机-玩家：接触造成伤害；普通敌机销毁；无敌期间不重复扣命。 */
  checkEnemiesVsPlayer(game) {
    const player = game.player;
    const phb = player.getHitbox();
    // Boss 冲撞：玩家受伤，Boss 不销毁（§BOS-004 仅 hp<=0 死亡）
    const boss = game.boss;
    if (boss && boss.active && intersects(boss.getHitbox(), phb)) {
      if (player.takeDamage(1)) this._onPlayerHit(game);
    }
    for (const e of game.enemies) {
      if (!e.active) continue;
      if (intersects(e.getHitbox(), phb)) {
        const damaged = player.takeDamage(1);
        e.destroy('ram'); // 普通敌机销毁
        this._scoreKill(game, e);
        this._explosion(game, e);
        if (damaged) this._onPlayerHit(game);
      }
    }
  }

  /** §COL-004 玩家-道具：接触即应用，仅生效一次。 */
  checkPowerUpsVsPlayer(game) {
    const player = game.player;
    const phb = player.getHitbox();
    for (const p of game.powerUps) {
      if (!p.active) continue;
      if (intersects(p, phb)) {
        const res = p.apply(player);
        if (res.applied) {
          if (res.rewardScore > 0) game.score += res.rewardScore;
          game.audio.playSfx('powerup');
        }
      }
    }
  }

  /** §SCR-001 同一敌人死亡只计分一次。 */
  _scoreKill(game, e) {
    if (e.scored) return;
    e.scored = true;
    game.score += e.score;
    game.audio.playSfx('explosion');
  }

  _drop(game, e) {
    const type = e.rollDrop();
    if (type) game.addPowerUp(new PowerUp(type, e.x + e.width / 2, e.y + e.height / 2, game.config));
  }

  _explosion(game, e) {
    const cx = e.x + e.width / 2;
    const cy = e.y + e.height / 2;
    for (const p of Particle.explosion(cx, cy, game.config.particles.explosionCount, game.config)) {
      game.addParticle(p);
    }
  }

  /** §4.3 Boss 掉落：固定奖励（武器/生命/护盾/炸弹各一，横向排开）。 */
  _bossDrop(game, boss) {
    const cx = boss.x + boss.width / 2;
    const cy = boss.y + boss.height / 2;
    const types = [PowerUpType.WEAPON, PowerUpType.LIFE, PowerUpType.SHIELD, PowerUpType.BOMB];
    types.forEach((type, i) => {
      const p = new PowerUp(type, cx + (i - 1.5) * 36 - game.config.powerUps.size.width / 2, cy + 10, game.config);
      game.addPowerUp(p);
    });
  }

  _onPlayerHit(game) {
    game.audio.playSfx('hit');
    const p = game.player;
    for (const pt of Particle.explosion(p.x, p.y, 10, game.config)) game.addParticle(pt);
  }
}
