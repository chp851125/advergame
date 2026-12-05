/** 遊戲規則（不依賴 Phaser），遊戲場景與 tools/blackhole 驗證共用 */
import { FIELD_H, FIELD_W, type Item, KINDS, type LevelDef } from './levels';

/** 升到各等級所需的累計能量（索引 0 = 等級 1） */
export const THRESHOLDS = [0, 8, 22, 45, 80];
export const RADII = [30, 40, 52, 66, 82];
export const SPEED = 340;

export interface State {
  x: number;
  y: number;
  points: number;
  items: (Item | undefined)[];
  left: number; // 尚未吞下的目標數
}

export function createState(def: LevelDef): State {
  return {
    x: def.start[0],
    y: def.start[1],
    points: 0,
    items: [...def.items],
    left: def.items.filter((i) => def.targets.includes(i.kind)).length,
  };
}

export function levelOf(points: number): number {
  let level = 1;
  while (level < THRESHOLDS.length && points >= THRESHOLDS[level]) level++;
  return level;
}

export const radiusOf = (points: number): number => RADII[levelOf(points) - 1];

/** 物件中心落在這個距離內就掉進洞裡 */
export const swallowRange = (item: Item, points: number): number => radiusOf(points) - KINDS[item.kind].radius * 0.5;

/** 朝 (tx, ty) 移動 dt 秒，回傳這一步吞下的物件索引；吞到炸彈即停止 */
export function step(s: State, def: LevelDef, tx: number, ty: number, dt: number): number[] {
  const dx = tx - s.x;
  const dy = ty - s.y;
  const dist = Math.hypot(dx, dy);
  const move = dist > 0 ? Math.min(1, (SPEED * dt) / dist) : 0;
  s.x = Math.min(FIELD_W, Math.max(0, s.x + dx * move));
  s.y = Math.min(FIELD_H, Math.max(0, s.y + dy * move));
  const eaten: number[] = [];
  for (let i = 0; i < s.items.length; i++) {
    const item = s.items[i];
    if (!item || KINDS[item.kind].size > levelOf(s.points)) continue;
    if (Math.hypot(item.x - s.x, item.y - s.y) > swallowRange(item, s.points)) continue;
    s.items[i] = undefined;
    eaten.push(i);
    if (item.kind === 'bomb') break;
    s.points += KINDS[item.kind].size;
    if (def.targets.includes(item.kind)) s.left--;
  }
  return eaten;
}
