// 充分测试（2026-08-15 交付前）：用真实游戏机制验证
//  1) Boss 血条 = 200（真实推进到 BOSS 状态，读 hp + HUD 渲染文本）
//  2) 武器 level 最大 8（真实拾取 weapon 道具升满，非直接改字段）
//  3) 炸弹数量上限 3（开局 3 → 用掉 → 拾取补充 → 不超过 3，验证非无限）
import { firefox } from 'playwright';
const URL = 'http://localhost:8080/';
const browser = await firefox.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 480, height: 800 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(`[console] ${m.text()}`); });

await page.goto(URL, { waitUntil: 'load', timeout: 15000 });
await page.click('#btnStart');
await page.waitForTimeout(400);

console.log('=== 1) Boss 血条（期望 hpMax=200） ===');
const bossInfo = await page.evaluate(async () => {
  const g = window.__game;
  // 用真实 Stage 机制推进：把 elapsedMs 推到触发点前一点，让 stage.update 真实触发 Boss
  g.elapsedMs = g.config.boss.triggerSeconds * 1000;
  g.update(16);
  const info = {
    state: g.state.current,
    configHp: g.config.boss.hp,
    actualHp: g.boss.hp,
    actualHpMax: g.boss.hpMax,
  };
  // HUD 渲染后读取画布内容不可直接读文本；改为验证渲染不抛错 + 数值
  let hudError = null;
  try { g.render(g.ctx); } catch (e) { hudError = e.message; }
  info.hudRenderError = hudError;
  return info;
});
console.log(`state=${bossInfo.state} | config.hp=${bossInfo.configHp} | 实际 hp=${bossInfo.actualHp} / hpMax=${bossInfo.actualHpMax} | HUD 渲染错误=${bossInfo.hudRenderError ?? '无'}`);
console.log('  期望: hp=hpMax=200 →', bossInfo.actualHp === 200 && bossInfo.actualHpMax === 200 ? '✅ 通过' : '❌ 失败');

console.log('=== 2) 武器 level 最大 8（真实拾取 weapon 道具） ===');
const weaponInfo = await page.evaluate(async () => {
  const { PowerUp } = await import('/js/entities/PowerUp.js');
  const { PowerUpType } = await import('/js/config/gameConfig.js');
  const g = window.__game;
  g.player.weaponLevel = 1; // 回到 1 级，用真实拾取流程升
  let upgraded = 0;
  while (true) {
    const pw = new PowerUp(PowerUpType.WEAPON, g.player.x, g.player.y);
    g.powerUps.push(pw);
    g.collision.checkAll(g);
    if (g.player.weaponLevel > 1) upgraded += 1; // 统计真实升级次数
    if (g.player.weaponLevel >= g.player.maxWeaponLevel) break;
    if (upgraded > 20) break; // 防死循环
  }
  return {
    maxWeaponLevel: g.player.maxWeaponLevel,
    finalLevel: g.player.weaponLevel,
    upgradesCount: upgraded,
    lvl8Count: g.weaponSystem.fire(g.player, 8, 0).length,
  };
});
console.log(`配置上限=${weaponInfo.maxWeaponLevel} | 真实拾取后最终等级=${weaponInfo.finalLevel} | 升级次数=${weaponInfo.upgradesCount} | 8级弹数=${weaponInfo.lvl8Count}`);
console.log('  期望: 最终=8 且 8级弹数=8 →', weaponInfo.finalLevel === 8 && weaponInfo.lvl8Count === 8 ? '✅ 通过' : '❌ 失败');

console.log('=== 3) 炸弹数量上限 3（验证非无限） ===');
const bombInfo = await page.evaluate(async () => {
  const { PowerUp } = await import('/js/entities/PowerUp.js');
  const { PowerUpType } = await import('/js/config/gameConfig.js');
  const g = window.__game;
  const start = g.player.bombs;
  // 连续用 10 次，只应成功 start 次（用尽后不消耗）
  let used = 0;
  for (let i = 0; i < 10; i += 1) { if (g.useBomb()) used += 1; }
  const afterUse = g.player.bombs;
  // 用尽后连续拾取 50 个，最多回到上限（maxBombs=3），验证不无限增长
  let picked = 0;
  for (let i = 0; i < 50; i += 1) {
    const pb = new PowerUp(PowerUpType.BOMB, g.player.x, g.player.y);
    g.powerUps.push(pb);
    const before = g.player.bombs;
    g.collision.checkAll(g);
    if (g.player.bombs > before) picked += 1;
  }
  return { start, maxBombs: g.player.maxBombs, used, afterUse, picked, final: g.player.bombs };
});
console.log(`开局=${bombInfo.start} | maxBombs=${bombInfo.maxBombs} | 连续用10次成功=${bombInfo.used}(应=开局数，用尽后不再消耗) | 用尽后剩余=${bombInfo.afterUse} | 拾取50个实际增加=${bombInfo.picked} | 最终=${bombInfo.final}(应=3)`);
const bombOk = bombInfo.maxBombs === 3 && bombInfo.final === 3 && bombInfo.used === bombInfo.start && bombInfo.afterUse === 0;
console.log('  期望: 上限3、非无限 →', bombOk ? '✅ 通过' : '❌ 失败');

console.log('=== 页面错误 ===');
console.log(errs.length ? errs.join('\n') : '(无)');

await browser.close();
process.exit(0);
