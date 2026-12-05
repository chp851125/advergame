/** 遊戲規則（不依賴 Phaser），遊戲場景與 tools/blackhole 驗證共用 */
import { FIELD_H, FIELD_W, type Item, KINDS, type LevelDef } from './layout';

/** 升到各等級所需的累計能量（索引 0 = 等級 1） */
export const THRESHOLDS = [0, 8, 22, 45, 80];
export const RADII = [30, 40, 52, 66, 82];
/** 掃掠時每段的最大距離，快速移動也不會跳過物件或炸彈 */
const SWEEP = 4;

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

/** 黑洞直線移到 (tx, ty)，回傳沿途吞下的物件索引；吞到炸彈或吞完目標即停在原地 */
export function moveTo(s: State, def: LevelDef, tx: number, ty: number): number[] {
  const x = Math.min(FIELD_W, Math.max(0, tx));
  const y = Math.min(FIELD_H, Math.max(0, ty));
  const fromX = s.x;
  const fromY = s.y;
  const n = Math.max(1, Math.ceil(Math.hypot(x - fromX, y - fromY) / SWEEP));
  const eaten: number[] = [];
  for (let k = 1; k <= n; k++) {
    s.x = fromX + ((x - fromX) * k) / n;
    s.y = fromY + ((y - fromY) * k) / n;
    for (let i = 0; i < s.items.length; i++) {
      const item = s.items[i];
      if (!item || KINDS[item.kind].size > levelOf(s.points)) continue;
      if (Math.hypot(item.x - s.x, item.y - s.y) > swallowRange(item, s.points)) continue;
      s.items[i] = undefined;
      eaten.push(i);
      if (item.kind === 'bomb') return eaten;
      s.points += KINDS[item.kind].size;
      if (def.targets.includes(item.kind)) s.left--;
    }
    if (s.left === 0) break;
  }
  return eaten;
}
