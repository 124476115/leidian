// 碰撞工具（§8.4：V1.0 使用 AABB）
// intersects(a, b) 接受任何带 x/y/width/height 的实体或 HitBox。

export function intersects(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

// 实体中心点
export function center(entity) {
  return {
    x: entity.x + entity.width / 2,
    y: entity.y + entity.height / 2,
  };
}

// 将 HitBox 对齐到实体中心（用于视觉尺寸与 HitBox 分离）
export function hitboxAt(entity, hitbox) {
  const c = center(entity);
  return {
    x: c.x - hitbox.width / 2,
    y: c.y - hitbox.height / 2,
    width: hitbox.width,
    height: hitbox.height,
  };
}
