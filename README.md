# ⚡ 雷电射击 · HTML5 纵向卷轴射击游戏

按《HTML5雷电射击游戏_SDD规格驱动开发文档_V1.0.docx》以 **Specification-Driven Development + TDD** 流程实现的纯前端 Web 游戏。

## 运行

```bash
npm install        # 安装 Vitest（仅测试需要）
npm start          # 启动静态服务器 → http://localhost:8080
npm test           # 运行全部测试（TDD 验收证据）
```

浏览器打开 `http://localhost:8080` 即可游玩，无需后端。也可直接双击 `index.html`。

## 操作（§10.4）

| 输入 | 动作 |
| --- | --- |
| WASD / 方向键 | 移动 |
| Space | 射击（AUTO 模式自动射击，兼容显式） |
| P / Esc | 暂停 / 继续 |
| 触控拖动 | 移动端移动（§MOB-001） |

## 架构（§7.2 推荐目录）

```
leidian/
├── index.html            # 入口（DOM UI + Canvas）
├── css/game.css          # 样式 / 等比缩放 / touch-action:none
├── js/
│   ├── main.js           # 引导 + requestAnimationFrame 主循环（§10.1）
│   ├── Game.js           # 生命周期编排 + GameState 状态机（§8.1/§6.1）
│   ├── UI.js             # DOM 界面（menu/pause/result）
│   ├── config/gameConfig.js   # 全部数值配置（§9.1，无魔法数字）
│   ├── core/             # InputManager / AudioManager / ResourceManager / StorageAdapter / StateMachine
│   ├── entities/         # Player / Enemy / Boss / Bullet / PowerUp / Particle
│   ├── systems/          # CollisionManager / EnemySpawner / WeaponSystem / StageManager
│   └── utils/            # math / collision（§8.4 AABB）
├── tests/                # Vitest 测试（命名含 Requirement ID，§13.4）
└── server.js             # 零依赖静态服务器
```

## 需求追踪与测试证据（§13.4）

| 里程碑 | 需求 | 测试文件 |
| --- | --- | --- |
| M1 基础可运行 | SYS-001~004, PLY-001~002 | `tests/m1_*.test.js` |
| M2 核心战斗 | PLY-003, ENM-001~004, BLT-001, COL-001, SCR-001 | `tests/m2_core_battle.test.js` |
| M3 生存循环 | BLT-002, COL-002/003, PLY-004/005 | `tests/m3_survival.test.js` |
| M4 成长系统 | WPN-001/002, PWR-001~003, SCR-002 | `tests/m4_growth.test.js` |
| M5 Boss | BOS-001~004 | `tests/m5_boss.test.js` |
| M6 体验与兼容 | AUD-001/002, MOB-001, NFR-* | `tests/m6_experience.test.js` |
| 全流程 | §13.1 AC-001~011 | `tests/integration_full_loop.test.js` |

测试共 **71 项**，覆盖全部 P0/P1 需求。

## 开发流程说明

- **规格驱动**：所有行为来自 SDD，数值集中在 `gameConfig.js`。
- **TDD**：每里程碑先写含 Requirement ID 的失败测试（Red）→ 实现（Green）→ 全量回归。
- **幂等状态机**：§6.1/6.2 转换幂等，一次性副作用（生成 Boss/计分/结算）不重复执行。
- **逻辑分辨率 480×800**（§5.1），页面等比缩放。
- **错误降级**（§12）：资源失败/音频不可用/localStorage 损坏均不阻断游戏。
