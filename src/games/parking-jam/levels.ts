import { makeRng, pick, randInt } from '../../core/rng';
import { SEEDS } from './seeds';

/** 停車場邊長（格） */
export const SIZE = 6;
/** 紅車固定停在出口那一列 */
export const EXIT_ROW = 2;
/** 位置為此值代表車子已離場 */
export const GONE = -1;

export interface Car {
  horizontal: boolean;
  /** 橫車的列、直車的欄 */
  line: number;
  /** 沿車身方向的起始格 */
  start: number;
  len: number;
  /** 經典模式的車頭方向 */
  dir: 1 | -1;
}

/** 第 0 台固定是紅車；經典與紅車模式共用同一批佈局 */
export type Layout = Car[];

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x4cc38a, minCars: 5, maxCars: 8 },
  { id: 'normal', name: '中等', count: 30, color: 0xff9f1c, minCars: 8, maxCars: 11 },
  { id: 'hard', name: '困難', count: 30, color: 0xef476f, minCars: 10, maxCars: 13 },
];

export const MODES = [{ name: '經典' }, { name: '紅車' }];
export const CLASSIC = 0;

const cellOf = (car: Car, p: number) => (car.horizontal ? car.line * SIZE + p : p * SIZE + car.line);

function occupancy(cars: Layout, pos: readonly number[]): boolean[] {
  const grid = Array<boolean>(SIZE * SIZE).fill(false);
  cars.forEach((car, i) => {
    if (pos[i] === GONE) return;
    for (let k = 0; k < car.len; k++) grid[cellOf(car, pos[i] + k)] = true;
  });
  return grid;
}

/** 車子往 dir 方向的連續空格數，以及是否一路通到場邊 */
function clearance(car: Car, p: number, grid: boolean[], dir: number): { free: number; open: boolean } {
  let at = dir > 0 ? p + car.len : p - 1;
  let free = 0;
  while (at >= 0 && at < SIZE) {
    if (grid[cellOf(car, at)]) return { free, open: false };
    free++;
    at += dir;
  }
  return { free, open: true };
}

/** 經典模式：車子往車頭開，通到場邊就離場，否則停在障礙前；動不了回傳 null */
export function driveTarget(cars: Layout, pos: readonly number[], i: number): number | null {
  if (pos[i] === GONE) return null;
  const { free, open } = clearance(cars[i], pos[i], occupancy(cars, pos), cars[i].dir);
  if (open) return GONE;
  return free > 0 ? pos[i] + cars[i].dir * free : null;
}

/** 紅車模式：可滑動的起始格範圍；canExit 代表紅車前方通到出口 */
export function slideRange(cars: Layout, pos: readonly number[], i: number): { min: number; max: number; canExit: boolean } {
  const grid = occupancy(cars, pos);
  const back = clearance(cars[i], pos[i], grid, -1);
  const front = clearance(cars[i], pos[i], grid, 1);
  return { min: pos[i] - back.free, max: pos[i] + front.free, canExit: i === 0 && front.open };
}

export const startPositions = (cars: Layout): number[] => cars.map((c) => c.start);

/** 經典模式：在可動的車裡亂點直到結束的過關機率；0 代表無解，狀態數超過上限回傳 -1 */
export function classicOdds(cars: Layout, limit = 150000): number {
  const memo = new Map<number, number>();
  let overflow = false;
  const visit = (pos: number[]): number => {
    if (pos.every((p) => p === GONE)) return 1;
    const key = pos.reduce((k, p) => k * 7 + p + 1, 0);
    const known = memo.get(key);
    if (known !== undefined) return known;
    if (overflow || memo.size >= limit) {
      overflow = true;
      return 0;
    }
    let sum = 0;
    let moves = 0;
    for (let i = 0; i < cars.length; i++) {
      const to = driveTarget(cars, pos, i);
      if (to === null) continue;
      const next = [...pos];
      next[i] = to;
      sum += visit(next);
      moves++;
    }
    const odds = moves > 0 ? sum / moves : 0;
    memo.set(key, odds);
    return odds;
  };
  const result = visit(startPositions(cars));
  return overflow ? -1 : result;
}

/** 紅車模式最少步數（一次滑動任意格算一步，含最後開出場）；無解回傳 -1 */
export function redMoves(cars: Layout): number {
  const encode = (pos: number[]) => pos.reduce((k, p) => k * SIZE + p, 0);
  let frontier = [startPositions(cars)];
  const seen = new Set<number>([encode(frontier[0])]);
  for (let depth = 0; frontier.length > 0; depth++) {
    const next: number[][] = [];
    for (const pos of frontier) {
      for (let i = 0; i < cars.length; i++) {
        const { min, max, canExit } = slideRange(cars, pos, i);
        if (canExit) return depth + 1;
        for (let p = min; p <= max; p++) {
          if (p === pos[i]) continue;
          const moved = [...pos];
          moved[i] = p;
          const key = encode(moved);
          if (seen.has(key)) continue;
          seen.add(key);
          next.push(moved);
        }
      }
    }
    frontier = next;
  }
  return -1;
}

/** 同一條線上兩車車頭相對，經典模式永遠開不出去 */
const faceOff = (a: Car, b: Car) =>
  a.horizontal === b.horizontal && a.line === b.line && (a.start < b.start ? a.dir > b.dir : b.dir > a.dir);

// 改動此函式或各難度車數會讓 seeds.ts 的所有關卡失效
export function makeLayout(tier: number, seed: number): Layout {
  const rng = makeRng(seed);
  const total = randInt(rng, TIERS[tier].minCars, TIERS[tier].maxCars);
  const cars: Layout = [{ horizontal: true, line: EXIT_ROW, start: randInt(rng, 0, 2), len: 2, dir: 1 }];
  for (let tries = 0; cars.length < total && tries < 400; tries++) {
    const horizontal = rng() < 0.5;
    const len = rng() < 0.25 ? 3 : 2;
    const car: Car = {
      horizontal,
      line: randInt(rng, 0, SIZE - 1),
      start: randInt(rng, 0, SIZE - len),
      len,
      dir: pick(rng, [1, -1] as const),
    };
    if (horizontal && car.line === EXIT_ROW) continue;
    const grid = occupancy(cars, startPositions(cars));
    if (Array.from({ length: len }, (_, k) => cellOf(car, car.start + k)).some((c) => grid[c])) continue;
    if (cars.some((other) => faceOff(car, other))) continue;
    cars.push(car);
  }
  return cars;
}

export function generateLevel(groupId: string, index: number): Layout {
  const tier = Math.max(0, TIERS.findIndex((t) => t.id === groupId));
  return makeLayout(tier, SEEDS[tier][index]);
}

if (import.meta.env.DEV) {
  TIERS.forEach((t) => {
    for (let i = 0; i < t.count; i++) {
      const cars = generateLevel(t.id, i);
      if (classicOdds(cars) <= 0 || redMoves(cars) < 0) console.warn(`parking-jam 關卡無法驗證：${t.id} 第 ${i + 1} 關`);
    }
  });
}
