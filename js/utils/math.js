// 数学工具（无 DOM 依赖，可单测）
import { GAME_WIDTH, GAME_HEIGHT } from '../config/gameConfig.js';

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function clampToWorld(value, min = 0, max = GAME_WIDTH) {
  return clamp(value, min, max);
}

// 角度（度）转弧度
export function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

// 以 angle(度) 与 speed(px/s) 计算速度分量；angle=0 表示正上方（-y）
export function vectorFromAngle(angleDeg, speed) {
  const rad = degToRad(angleDeg);
  return {
    vx: Math.sin(rad) * speed,
    vy: -Math.cos(rad) * speed,
  };
}

export function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

// 从 A 指向 B 的角度（度），0°=正上方，顺时针为正（屏幕坐标）
export function angleTo(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
}

// 逻辑分辨率内是否越界（离屏回收用，含少许余量）
export function isOffscreen(entity, margin = 40) {
  return (
    entity.y + entity.height < -margin ||
    entity.y - entity.height > GAME_HEIGHT + margin ||
    entity.x + entity.width < -margin ||
    entity.x - entity.width > GAME_WIDTH + margin
  );
}

// 随机 [min, max]（含）
export function randRange(min, max) {
  return min + Math.random() * (max - min);
}

// 按权重表随机取一个 key
export function weightedPick(weights) {
  let total = 0;
  for (const key in weights) total += weights[key];
  let roll = Math.random() * total;
  for (const key in weights) {
    roll -= weights[key];
    if (roll <= 0) return key;
  }
  const keys = Object.keys(weights);
  return keys[keys.length - 1];
}

// 生成唯一 id（§9.2：运行期唯一）
let idCounter = 0;
export function nextId(prefix = 'ent') {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}
