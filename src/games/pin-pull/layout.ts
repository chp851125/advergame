/**
 * 由關卡描述組出井道幾何（不依賴 Phaser）。
 * 上方 2～3 條直管（每條可分多層），下方匯流，最底是寶藏屋（或加上廢料坑）。
 */
import type { LevelDef } from './levels';

export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Slot {
  /** 對應關卡描述裡的內容字串 */
  content: string;
  x: number;
  floor: number;
  perRow: number;
}

export interface Layout {
  walls: Line[];
  pins: (Line & { id: string })[];
  slots: Slot[];
  /** 井內背景多邊形 */
  areas: [number, number][][];
  heroX: number;
  /** 廢料坑在哪一側；沒有廢料坑為 undefined */
  pit?: 'left' | 'right';
}

export const WALL_T = 18;
export const PIN_T = 18;
export const BALL_R = 11;
export const TANK_TOP = 250;
export const TANK_BOTTOM = 640;
export const FLOOR_Y = 1150;
/** 直管由下往上各層的插銷高度 */
const PIN_Y = [580, 470, 360];

const COLUMNS: Record<LevelDef['shape'], [number, number][]> = {
  two: [[110, 330], [390, 610]],
  wide: [[90, 370], [430, 630]],
  three: [[90, 240], [310, 460], [480, 630]],
};

const line = (x1: number, y1: number, x2: number, y2: number): Line => ({ x1, y1, x2, y2 });

function path(points: [number, number][]): Line[] {
  return points.slice(1).map(([x, y], i) => line(points[i][0], points[i][1], x, y));
}

const perRow = (width: number): number => Math.min(7, Math.floor((width - WALL_T) / (BALL_R * 2 + 1)));

export function buildLayout(def: LevelDef): Layout {
  const cols = COLUMNS[def.shape];
  const last = cols.length - 1;
  const walls: Line[] = [];
  const pins: Layout['pins'] = [];
  const slots: Slot[] = [];
  const areas: Layout['areas'] = [];

  cols.forEach(([left, right], i) => {
    // 外側直管的外牆與頂蓋
    walls.push(line(left, TANK_TOP + 20, left, TANK_BOTTOM), line(right, TANK_TOP + 20, right, TANK_BOTTOM));
    if (i < last) {
      const next = cols[i + 1][0];
      walls.push(line(right, TANK_TOP + 20, next, TANK_TOP + 20), line(right, TANK_BOTTOM, next, TANK_BOTTOM));
    }
    areas.push([[left, TANK_TOP + 20], [right, TANK_TOP + 20], [right, TANK_BOTTOM], [left, TANK_BOTTOM]]);
    def.tanks[i].forEach((content, level) => {
      const y = PIN_Y[level];
      // 最右邊的直管插銷從右側拉出，其餘從左側
      const [from, to] = i === last ? [right + 8, left - 6] : [left - 8, right + 6];
      pins.push({ id: `${i}-${level}`, ...line(from, y, to, y) });
      if (content) slots.push({ content, x: (left + right) / 2, floor: y - 9, perRow: perRow(right - left) });
    });
  });

  const outerL = cols[0][0];
  const outerR = cols[last][1];
  if (def.merge) {
    // 左邊兩管先匯入上層水槽，第三管直接落到底層
    const [mid, third] = [cols[1][1], cols[2][0]];
    const center = (outerL + mid) / 2;
    const [a, b] = [center - 65, center + 65];
    walls.push(
      ...path([[outerL, 640], [a, 722], [a, 756], [255, 800], [255, 880]]),
      ...path([[mid, 640], [b, 722], [b, 756], [third, 724], [third, 640]]),
      ...path([[outerR, 640], [outerR, 700], [465, 830], [465, 880]]),
    );
    pins.push({ id: 'u', ...line(a - 8, 740, b + 6, 740) });
    if (def.upper) slots.push({ content: def.upper, x: center, floor: 731, perRow: 5 });
    areas.push(
      [[outerL, 640], [mid, 640], [b, 722], [b, 756], [a, 756], [a, 722]],
      [[a, 756], [b, 756], [third, 724], [third, 640], [outerR, 640], [outerR, 700], [465, 830], [465, 880], [255, 880], [255, 800]],
    );
  } else {
    walls.push(
      ...path([[outerL, 640], [255, 780], [255, 880]]),
      ...path([[outerR, 640], [465, 780], [465, 880]]),
    );
    areas.push([[outerL, 640], [outerR, 640], [465, 780], [465, 880], [255, 880], [255, 780]]);
  }

  let heroX = 360;
  let pit: Layout['pit'];
  if (def.floor === 'open' || def.floor === 'gate') {
    walls.push(...path([[255, 880], [255, FLOOR_Y], [465, FLOOR_Y], [465, 880]]));
    areas.push([[255, 880], [465, 880], [465, FLOOR_Y], [255, FLOOR_Y]]);
    if (def.floor === 'gate') pins.push({ id: 'g', ...line(247, 862, 471, 862) });
  } else {
    walls.push(
      ...path([[255, 880], [150, 1000], [150, FLOOR_Y], [570, FLOOR_Y], [570, 1000], [465, 880]]),
      line(360, 960, 360, FLOOR_Y),
    );
    areas.push([[255, 880], [465, 880], [570, 1000], [570, FLOOR_Y], [150, FLOOR_Y], [150, 1000]]);
    pins.push({ id: 'm', ...line(244, 838, 362, 894) }, { id: 'n', ...line(476, 838, 358, 894) });
    pit = def.floor === 'houseL' ? 'right' : 'left';
    heroX = pit === 'right' ? 205 : 515;
  }
  if (def.basin) slots.push({ content: def.basin, x: 360, floor: def.floor === 'gate' ? 853 : 835, perRow: 7 });

  if (!def.mirror) return { walls, pins, slots, areas, heroX, pit };
  const flip = (l: Line) => ({ ...l, x1: 720 - l.x1, x2: 720 - l.x2 });
  return {
    walls: walls.map(flip),
    pins: pins.map((p) => {
      // 左右翻轉時兩根底部插銷對調名稱
      const id = p.id === 'm' ? 'n' : p.id === 'n' ? 'm' : p.id;
      return { ...flip(p), id };
    }),
    slots: slots.map((s) => ({ ...s, x: 720 - s.x })),
    areas: areas.map((a) => a.map(([x, y]) => [720 - x, y] as [number, number])),
    heroX: 720 - heroX,
    pit: pit === 'left' ? 'right' : pit === 'right' ? 'left' : undefined,
  };
}
