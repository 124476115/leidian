// 浏览器实测诊断（Playwright Firefox 无头）：
// 1) 页面加载是否有 JS 错误
// 2) 点击开始后状态是否进入 PLAYING
// 3) 按方向键玩家是否移动（键盘无响应问题复现）
// 4) 炸弹：Space 触发 useBomb；拾取 bomb 道具 +1（上限 3）；武器拾取累计到 5 级
import { firefox } from 'playwright';

const URL = 'http://localhost:8080/';
const browser = await firefox.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 480, height: 800 } });

const consoleErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(`[console.error] ${msg.text()}`);
});
page.on('pageerror', (err) => consoleErrors.push(`[pageerror] ${err.message}`));

await page.goto(URL, { waitUntil: 'load', timeout: 15000 });
await page.waitForTimeout(800);

console.log('=== 页面加载 ===');
const hasGame = await page.evaluate(() => typeof window.__game !== 'undefined');
console.log('window.__game 存在:', hasGame);
const state0 = await page.evaluate(() => (window.__game ? window.__game.state.current : 'N/A'));
console.log('初始 state:', state0);

console.log('=== 点击开始游戏 ===');
await page.click('#btnStart');
await page.waitForTimeout(300);
const state1 = await page.evaluate(() => window.__game.state.current);
console.log('点击后 state:', state1);

console.log('=== 按 D 键测试移动 ===');
const before = await page.evaluate(() => window.__game.player.x);
await page.keyboard.down('KeyD');
await page.waitForTimeout(500);
const after = await page.evaluate(() => window.__game.player.x);
await page.keyboard.up('KeyD');
console.log(`按 D 前 x=${before}, 按住 500ms 后 x=${after}, 位移=${(after - before).toFixed(2)}`);

console.log('=== 炸弹：Space 触发 ===');
const bombBefore = await page.evaluate(() => window.__game.player.bombs);
// 直接注入 2 颗炸弹，验证 Space 边沿消费
await page.evaluate(() => { window.__game.player.bombs = 2; });
await page.keyboard.down('Space');
await page.keyboard.up('Space');
await page.waitForTimeout(100);
const bombState = await page.evaluate(() => ({
  bombs: window.__game.player.bombs,
  enemies: window.__game.enemies.length,
  enemyBullets: window.__game.enemyBullets.length,
}));
console.log(`Space 前 bombs=${bombBefore}，按 Space 后 bombs=${bombState.bombs}（应=1）`);

console.log('=== 炸弹：拾取 3 个后不再增加（上限） ===');
await page.evaluate(async () => {
  const { PowerUp } = await import('/js/entities/PowerUp.js');
  const { PowerUpType } = await import('/js/config/gameConfig.js');
  const g = window.__game;
  for (let i = 0; i < 4; i += 1) {
    const pb = new PowerUp(PowerUpType.BOMB, g.player.x, g.player.y);
    g.powerUps.push(pb);
    g.collision.checkAll(g);
  }
});
const bombPick = await page.evaluate(() => window.__game.player.bombs);
console.log('拾取 4 个 bomb 道具后 bombs=', bombPick, '（应=3 上限）');

console.log('=== 武器：拾取累计到 5 级 ===');
const wl = await page.evaluate(() => {
  const p = window.__game.player;
  while (p.upgradeWeapon()) { /* 升满 */ }
  return p.weaponLevel;
});
console.log('武器等级累计后=', wl, '（应=5）');

console.log('=== 控制台/页面错误 ===');
console.log(consoleErrors.length ? consoleErrors.join('\n') : '(无)');

await browser.close();
