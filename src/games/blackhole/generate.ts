/** 由 seed 產生關卡（不依賴 Phaser）；限時由 tools/blackhole/search.ts 依自動玩家成績決定 */
import { makeRng, pick, randInt } from '../../core/rng';
import {
  type Door, DOORS, type Item, type Kind, KINDS, type LevelDef, grid, wallH, wallV,
} from './layout';

type Rect = [x0: number, y0: number, x1: number, y1: number];
type Rng = () => number;

interface Plan {
  walls: Item[];
  rooms: Rect[];
  home: number; // 起點所在房間
}

type Width = keyof typeof DOORS;
const WIDTHS = Object.keys(DOORS) as Width[];
const FOOD: Kind[] = ['candy', 'berry', 'donut', 'duck', 'cupcake', 'tree', 'car', 'house'];

const door = (rng: Rng, from: number, to: number): Door => [randInt(rng, from + 80, to - 80), pick(rng, WIDTHS)];

const PLANS: Record<string, (rng: Rng) => Plan> = {
  split(rng) {
    const y = randInt(rng, 340, 520);
    return {
      walls: wallH(y, 20, 660, door(rng, 20, 660)),
      rooms: [[0, 0, 680, y], [0, y, 680, 920]],
      home: 1,
    };
  },
  bands(rng) {
    const a = randInt(rng, 270, 320);
    const b = randInt(rng, 590, 640);
    return {
      walls: [...wallH(a, 20, 660, door(rng, 20, 660)), ...wallH(b, 20, 660, door(rng, 20, 660))],
      rooms: [[0, 0, 680, a], [0, a, 680, b], [0, b, 680, 920]],
      home: randInt(rng, 1, 2),
    };
  },
  twin(rng) {
    const y = randInt(rng, 400, 500);
    return {
      walls: [...wallH(y, 20, 660, door(rng, 20, 340), door(rng, 340, 660)), ...wallV(340, 20, y - 36)],
      rooms: [[0, 0, 340, y], [340, 0, 680, y], [0, y, 680, 920]],
      home: 2,
    };
  },
  corridors(rng) {
    return {
      walls: [230, 450].flatMap((x) => wallV(x, 20, 900, door(rng, 20, 460), door(rng, 460, 900))),
      rooms: [[0, 0, 230, 920], [230, 0, 450, 920], [450, 0, 680, 920]],
      home: 1,
    };
  },
  quad(rng) {
    return {
      walls: [
        ...wallH(460, 20, 660, door(rng, 20, 340), door(rng, 340, 660)),
        ...wallV(340, 20, 424, door(rng, 20, 424)),
        ...wallV(340, 496, 900, door(rng, 496, 900)),
      ],
      rooms: [[0, 0, 340, 460], [340, 0, 680, 460], [0, 460, 340, 920], [340, 460, 680, 920]],
      home: randInt(rng, 2, 3),
    };
  },
  pens(rng) {
    const a = randInt(rng, 330, 390);
    const b = randInt(rng, 540, 600);
    return {
      walls: [
        ...wallH(a, 20, 340, door(rng, 20, 340)), ...wallV(340, 20, a - 36),
        ...wallH(b, 340, 660, door(rng, 340, 660)), ...wallV(340, b + 36, 900),
      ],
      // 兩間小房間，其餘空地分成上下兩塊
      rooms: [[0, 0, 340, a], [340, b, 680, 920], [340, 0, 680, b], [0, a, 340, 920]],
      home: 3,
    };
  },
};

const TIER_PLANS = [
  ['split', 'bands', 'twin', 'pens'],
  ['bands', 'twin', 'corridors', 'pens', 'quad'],
  ['twin', 'corridors', 'quad', 'pens', 'bands'],
];
const TIER_TARGETS: [number, number][] = [[1, 2], [2, 2], [2, 3]];

/** 在區塊內放一叢同類物件；放不下回傳空陣列 */
function cluster(rng: Rng, kind: Kind, [x0, y0, x1, y1]: Rect): Item[] {
  const r = KINDS[kind].radius;
  const gap = r * 2 + randInt(rng, 6, 14);
  const fit = (size: number) => Math.floor((size - 2 * (r + 22)) / gap) + 1;
  const max = r >= 40 ? 2 : 5;
  const cols = Math.min(max, fit(x1 - x0));
  const rows = Math.min(max - 1 || 1, fit(y1 - y0));
  if (cols < 1 || rows < 1) return [];
  return grid(kind, (x0 + x1) / 2, (y0 + y1) / 2, randInt(rng, Math.min(2, cols), cols),
    randInt(rng, Math.min(2, rows), rows), gap);
}

function fill(rng: Rng, [x0, y0, x1, y1]: Rect, kinds: Kind[]): Item[] {
  const nx = x1 - x0 >= 440 ? 2 : 1;
  const ny = y1 - y0 >= 400 ? 2 : 1;
  const items: Item[] = [];
  for (let i = 0; i < nx * ny; i++) {
    const w = (x1 - x0) / nx;
    const h = (y1 - y0) / ny;
    const x = x0 + (i % nx) * w;
    const y = y0 + Math.floor(i / nx) * h;
    items.push(...cluster(rng, pick(rng, kinds), [x, y, x + w, y + h]));
  }
  return items;
}

export interface Generated extends LevelDef {
  plan: string;
}

export function generate(tier: number, seed: number): Generated {
  const rng = makeRng(seed * 3 + tier);
  const name = pick(rng, TIER_PLANS[tier]);
  const plan = PLANS[name](rng);
  const mirror = rng() < 0.5;

  // 每關只用幾種食物，其中一定有小的可以起步
  const kinds: Kind[] = [pick(rng, ['candy', 'berry'])];
  const count = randInt(rng, 4, 5);
  while (kinds.length < count) {
    const k = pick(rng, FOOD);
    if (!kinds.includes(k)) kinds.push(k);
  }

  const [x0, y0, x1, y1] = plan.rooms[plan.home];
  const start: [number, number] = [(x0 + x1) / 2, y1 - Math.min(90, (y1 - y0) / 2)];
  const food = plan.rooms
    .flatMap((room) => fill(rng, room, kinds))
    .filter((i) => Math.hypot(i.x - start[0], i.y - start[1]) > KINDS[i.kind].radius + 45);

  const present = kinds.filter((k) => food.some((i) => i.kind === k));
  const wanted = Math.min(present.length, randInt(rng, ...TIER_TARGETS[tier]));
  const targets: Kind[] = [];
  while (targets.length < wanted) {
    const k = pick(rng, present);
    if (!targets.includes(k)) targets.push(k);
  }

  const flip = (x: number) => (mirror ? 680 - x : x);
  return {
    plan: name,
    time: 0,
    start: [flip(start[0]), start[1]],
    targets,
    items: [...plan.walls, ...food].map((i) => ({ ...i, x: flip(i.x) })),
    hint: targets.length > 1 ? '先看哪扇門過得去，再決定吞什麼' : '吞太多會鑽不過缺口，也別碰炸彈',
  };
}
