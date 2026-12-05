/** 版型：由亂數組出地形與一條預期解線（一律先以左右不翻轉的方向描述） */
import type { LevelDef, Point } from '../../src/games/draw-shield/levels';
import { DOG_R } from '../../src/games/draw-shield/sim';
import { pick, randInt } from '../../src/core/rng';

export interface Draft {
  def: LevelDef;
  solution: Point[];
}

type Rng = () => number;
type Terrain = LevelDef['terrain'];

const BOTTOM = 1180;
/** 線中心與支撐面的距離 */
const REST = 10;

interface Shape {
  terrain: Terrain;
  dogs: Point[];
  solution: Point[];
  /** 蜂窩可出現的位置 */
  spots: Point[];
  /** 石頭可落下的水平位置與解線頂端高度 */
  rockAt?: Point;
}

const sit = (x: number, surface: number): Point => [x, surface - DOG_R];

const sky = (rng: Rng): Point[] => [
  [randInt(rng, 80, 170), randInt(rng, 300, 420)],
  [randInt(rng, 300, 420), randInt(rng, 290, 360)],
  [randInt(rng, 550, 640), randInt(rng, 300, 420)],
  [randInt(rng, 60, 110), randInt(rng, 520, 640)],
  [randInt(rng, 610, 660), randInt(rng, 520, 640)],
];

/** 狗狗在坑裡：蓋子要跨過兩邊 */
function pit(rng: Rng): Shape {
  const cx = randInt(rng, 250, 470);
  const width = randInt(rng, 190, 290);
  const rim = randInt(rng, 860, 960);
  const floor = rim + randInt(rng, 95, 140);
  const lip = pick(rng, [0, 0, 40, 70]);
  const left = cx - width / 2;
  const right = cx + width / 2;
  const margin = randInt(rng, 35, 55);
  return {
    terrain: [[0, rim, left, BOTTOM - rim], [right, rim - lip, 720 - right, BOTTOM - rim + lip], [left, floor, width, BOTTOM - floor]],
    dogs: [sit(cx + randInt(rng, -width / 2 + 40, width / 2 - 40), floor)],
    solution: lip
      ? [[left - margin, rim - REST], [right - 14, rim - REST - 2], [right - 14, rim - lip - REST - 2], [right + margin, rim - lip - REST - 2]]
      : [[left - margin, rim - REST], [right + margin, rim - REST]],
    spots: sky(rng),
    rockAt: [cx, rim],
  };
}

function dome(cx: number, base: number, half: number, top: number, height: number): Point[] {
  return [[cx - half, base - REST], [cx - top, base - height], [cx + top, base - height], [cx + half, base - REST]];
}

/** 平地：罩子 */
function open(rng: Rng): Shape {
  const cx = randInt(rng, 220, 500);
  const ground = randInt(rng, 900, 1040);
  const half = randInt(rng, 75, 100);
  const height = randInt(rng, 100, 130);
  const side = pick(rng, [-1, 1]);
  const terrain: Terrain = [[0, ground, 720, BOTTOM - ground]];
  if (rng() < 0.7) terrain.push([cx + side * randInt(rng, 150, 190) - 30, ground - randInt(rng, 60, 180), 60, 24]);
  return {
    terrain,
    dogs: [sit(cx, ground)],
    solution: dome(cx, ground, half, randInt(rng, 45, 55), height),
    spots: [...sky(rng), [cx < 360 ? 650 : 70, ground - 110]],
    rockAt: [cx, ground - height],
  };
}

/** 兩隻狗狗：一個大罩子 */
function pair(rng: Rng): Shape {
  const cx = randInt(rng, 280, 440);
  const ground = randInt(rng, 900, 1040);
  const gap = randInt(rng, 55, 100);
  const height = randInt(rng, 105, 130);
  return {
    terrain: [[0, ground, 720, BOTTOM - ground]],
    dogs: [sit(cx - gap, ground), sit(cx + gap, ground)],
    solution: dome(cx, ground, gap + randInt(rng, 75, 90), gap + 40, height),
    spots: [...sky(rng), [60, ground - 100], [660, ground - 100]],
    rockAt: [cx, ground - height],
  };
}

/** 柱子頂端：ㄇ 字形扣住柱子 */
function pillar(rng: Rng): Shape {
  const cx = randInt(rng, 220, 500);
  const width = randInt(rng, 74, 120);
  const top = randInt(rng, 700, 900);
  const reach = width / 2 + 15;
  const leg = randInt(rng, 55, 100);
  const roof = top - randInt(rng, 76, 86);
  return {
    terrain: [[cx - width / 2, top, width, BOTTOM - top]],
    dogs: [sit(cx, top)],
    solution: [[cx - reach, top + leg], [cx - reach, roof], [cx + reach, roof], [cx + reach, top + leg]],
    spots: [...sky(rng), [80, top + 120], [640, top + 120]],
    rockAt: [cx, roof],
  };
}

/** 懸空平台：罩子，蜜蜂可從下方繞上來 */
function ledge(rng: Rng): Shape {
  const cx = randInt(rng, 250, 470);
  const width = randInt(rng, 230, 330);
  const top = randInt(rng, 680, 880);
  const half = randInt(rng, 72, 92);
  const height = randInt(rng, 100, 125);
  return {
    terrain: [[cx - width / 2, top, width, 34]],
    dogs: [sit(cx + randInt(rng, -10, 10), top)],
    solution: dome(cx, top, half, 48, height),
    spots: [...sky(rng), [cx, top + randInt(rng, 170, 230)], [90, top + 90], [630, top + 90]],
    rockAt: [cx, top - height],
  };
}

/** 靠牆：從牆邊斜蓋到地面 */
function corner(rng: Rng): Shape {
  const wall = randInt(rng, 50, 170);
  const ground = randInt(rng, 900, 1040);
  const dog = wall + randInt(rng, 34, 70);
  const height = randInt(rng, 96, 125);
  const tall = ground - randInt(rng, 200, 330);
  return {
    terrain: [[0, tall, wall, ground - tall], [0, ground, 720, BOTTOM - ground]],
    dogs: [sit(dog, ground)],
    solution: [[wall + 15, ground - height], [dog + 45, ground - height], [dog + randInt(rng, 85, 120), ground - REST]],
    spots: [...sky(rng).slice(1), [640, ground - 110], [wall + 60, tall - 130]],
    rockAt: [dog, ground - height],
  };
}

/** 屋簷下：立一道有底座的牆封住開口 */
function alcove(rng: Rng): Shape {
  const wall = randInt(rng, 60, 130);
  const ground = randInt(rng, 920, 1040);
  const gap = randInt(rng, 95, 150);
  const edge = wall + randInt(rng, 150, 230);
  const door = edge - randInt(rng, 14, 30);
  const roof = ground - gap;
  return {
    terrain: [[0, roof - 46, wall, gap + 46], [0, ground, 720, BOTTOM - ground], [wall, roof - 46, edge - wall, 46]],
    dogs: [sit(wall + randInt(rng, 40, 70), ground)],
    solution: [[door, roof + 19], [door, ground - REST], [door + randInt(rng, 55, 95), ground - REST]],
    spots: [[randInt(rng, 450, 640), randInt(rng, 320, 520)], [650, ground - 120], [randInt(rng, 120, 300), 330], [610, 600]],
  };
}

/** 高低階：兩隻腳落在不同高度 */
function step(rng: Rng): Shape {
  const cx = randInt(rng, 260, 440);
  const ground = randInt(rng, 940, 1040);
  const rise = randInt(rng, 35, 75);
  const edge = cx - randInt(rng, 44, 58);
  const height = randInt(rng, 110, 135);
  const right = cx + randInt(rng, 80, 100);
  return {
    terrain: [[0, ground - rise, edge, BOTTOM - ground + rise], [edge, ground, 720 - edge, BOTTOM - ground]],
    dogs: [sit(cx, ground)],
    solution: [[edge - 38, ground - rise - REST], [cx - 45, ground - height], [cx + 45, ground - height], [right, ground - REST]],
    spots: [...sky(rng), [650, ground - 110]],
    rockAt: [cx, ground - height],
  };
}

const SHAPES = { pit, open, pair, pillar, ledge, corner, alcove, step };
export type Kind = keyof typeof SHAPES;

interface Rule {
  kinds: Kind[];
  hives: [number, number];
  bees: [number, number];
  rock: number;
  /** 墨水相對解線長度的餘裕 */
  margin: number;
}

export const RULES: Rule[] = [
  { kinds: ['pit', 'open', 'corner', 'pillar', 'ledge', 'alcove', 'step'], hives: [1, 1], bees: [6, 9], rock: 0, margin: 1.35 },
  { kinds: ['open', 'corner', 'pillar', 'ledge', 'alcove', 'step', 'pair', 'pit'], hives: [1, 2], bees: [11, 15], rock: 0.3, margin: 1.18 },
  { kinds: ['pair', 'pillar', 'ledge', 'step', 'corner', 'alcove', 'open', 'pit'], hives: [2, 3], bees: [17, 24], rock: 0.55, margin: 1.08 },
];

const length = (points: Point[]) =>
  points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);

export function draft(rng: Rng, tier: number, kind: Kind): Draft | undefined {
  const rule = RULES[tier];
  const shape = SHAPES[kind](rng);
  const count = randInt(rng, ...rule.hives);
  const total = randInt(rng, ...rule.bees);
  const spots = [...shape.spots];
  const hives: LevelDef['hives'] = [];
  while (hives.length < count && spots.length) {
    const [x, y] = spots.splice(Math.floor(rng() * spots.length), 1)[0];
    const clear = hives.every(([hx, hy]) => Math.hypot(hx - x, hy - y) > 160)
      && shape.dogs.every(([dx, dy]) => Math.hypot(dx - x, dy - y) > 280)
      && shape.terrain.every(([tx, ty, w, h]) => x < tx - 46 || x > tx + w + 46 || y < ty - 46 || y > ty + h + 46);
    if (clear) hives.push([x, y, 0]);
  }
  if (hives.length < count) return undefined;
  hives.forEach((h, i) => { h[2] = Math.floor(total / count) + (i < total % count ? 1 : 0); });
  let rocks: LevelDef['rocks'];
  if (shape.rockAt && rng() < rule.rock) {
    const r = randInt(rng, 28, tier === 2 ? 44 : 36);
    const x = shape.rockAt[0] + randInt(rng, -30, 30);
    const y = shape.rockAt[1] - randInt(rng, 190, 320);
    if (hives.some(([hx, hy]) => Math.hypot(hx - x, hy - y) < 60 + r)) return undefined;
    rocks = [[x, y, r]];
  }
  // 左右翻轉
  const flip = rng() < 0.5;
  const fx = (x: number) => Math.round(flip ? 720 - x : x);
  const point = ([x, y]: Point): Point => [fx(x), Math.round(y)];
  const solution = shape.solution.map(point);
  return {
    solution,
    def: {
      kind,
      ink: Math.ceil((length(solution) * rule.margin) / 10) * 10,
      terrain: shape.terrain.map(([x, y, w, h]) => [Math.round(flip ? 720 - x - w : x), Math.round(y), Math.round(w), Math.round(h)]),
      dogs: shape.dogs.map(point),
      hives: hives.map(([x, y, n]) => [fx(x), Math.round(y), n]),
      ...(rocks ? { rocks: rocks.map(([x, y, r]) => [fx(x), Math.round(y), r] as [number, number, number]) } : {}),
    },
  };
}
