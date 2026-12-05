/** 螺絲移洞：關卡產生、擺盪規則與解法搜尋（不依賴 Phaser） */
import { type Pt, type Seg, dist, distToPlate, hangAngle, pathPoints, randomShape, rotateAbout, rotateSegs } from '../../core/plate';
import { makeRng, randInt } from '../../core/rng';
import { SEEDS } from './seeds';

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x4cc38a },
  { id: 'normal', name: '中等', count: 30, color: 0xff9f1c },
  { id: 'hard', name: '困難', count: 30, color: 0xef476f },
];

export const PLATE_HALF = 29;
export const SCREW_R = 23;
/** 中軸距螺絲中心小於此值即算蓋住；擺盪碰撞用同一值，蓋住的螺絲必定穿過木板 */
const COVER = PLATE_HALF + 13;
/** 板孔與牆孔視為對齊的容許距離 */
const ALIGN = 12;
const SWING_STEP = Math.PI / 60;

const COLS = 5;
const ROWS = 6;
const CELL = 125;
const LEFT = 360 - ((COLS - 1) * CELL) / 2;
const TOP = 420;

export const gridPoint = (x: number, y: number): Pt => ({ x: LEFT + x * CELL, y: TOP + y * CELL });

export interface PuzzleLevel {
  /** 牆上的孔位 */
  holes: Pt[];
  /** 開局有螺絲的孔位索引 */
  screws: number[];
  plates: { segs: Seg[]; holes: Pt[] }[];
}

export interface PlateState {
  segs: Seg[];
  holes: Pt[];
  fallen: boolean;
}

/** 木板擺盪紀錄，供動畫使用 */
export interface Swing {
  plate: number;
  pivot: Pt;
  angle: number;
}

export interface State {
  /** 各孔位是否有螺絲 */
  filled: boolean[];
  plates: PlateState[];
}

export const initialState = (level: PuzzleLevel): State => ({
  filled: level.holes.map((_, i) => level.screws.includes(i)),
  plates: level.plates.map((p) => ({ segs: p.segs, holes: p.holes, fallen: false })),
});

export const cloneState = (s: State): State => ({ filled: [...s.filled], plates: s.plates.map((p) => ({ ...p })) });

const covers = (plate: PlateState, p: Pt): boolean => distToPlate(p, plate.segs) < COVER;

export const pinsOf = (level: PuzzleLevel, state: State, plate: PlateState): number[] =>
  level.holes.map((_, i) => i).filter((i) => state.filled[i] && covers(plate, level.holes[i]));

/** 空孔且蓋在上面的木板都有對齊的板孔 */
export function isOpen(level: PuzzleLevel, state: State, hole: number): boolean {
  if (state.filled[hole]) return false;
  const p = level.holes[hole];
  return state.plates.every((plate) => plate.fallen || !covers(plate, p) || plate.holes.some((h) => dist(h, p) < ALIGN));
}

/** 沒有螺絲的木板掉落，只剩一顆的往下擺到垂直或被其他螺絲擋住 */
function settle(level: PuzzleLevel, state: State, log?: Swing[]): void {
  for (let changed = true; changed; ) {
    changed = false;
    state.plates.forEach((plate, i) => {
      if (plate.fallen) return;
      const pins = pinsOf(level, state, plate);
      if (pins.length === 0) {
        plate.fallen = true;
        changed = true;
        return;
      }
      if (pins.length > 1) return;
      const pivot = level.holes[pins[0]];
      const target = hangAngle(plate.segs, pivot);
      if (Math.abs(target) < 0.01) return;
      const others = level.holes.filter((_, h) => state.filled[h] && h !== pins[0]);
      let reached = 0;
      while (Math.abs(target - reached) > 1e-6) {
        const step = Math.sign(target) * Math.min(SWING_STEP, Math.abs(target - reached));
        const segs = rotateSegs(plate.segs, pivot, reached + step);
        if (others.some((p) => distToPlate(p, segs) < COVER)) break;
        reached += step;
      }
      if (reached === 0) return;
      plate.segs = rotateSegs(plate.segs, pivot, reached);
      plate.holes = plate.holes.map((h) => rotateAbout(h, pivot, reached));
      log?.push({ plate: i, pivot, angle: reached });
      changed = true;
    });
  }
}

/** 把螺絲從 from 移到 to；呼叫前須確認 isOpen(to) */
export function move(level: PuzzleLevel, state: State, from: number, to: number, log?: Swing[]): void {
  state.filled[from] = false;
  state.filled[to] = true;
  settle(level, state, log);
}

export function moves(level: PuzzleLevel, state: State): [number, number][] {
  const open = level.holes.map((_, i) => i).filter((i) => isOpen(level, state, i));
  const list: [number, number][] = [];
  state.filled.forEach((has, from) => {
    if (has) for (const to of open) list.push([from, to]);
  });
  return list;
}

export const isWon = (state: State): boolean => state.plates.every((p) => p.fallen);

const keyOf = (state: State): string =>
  state.filled.map((f) => (f ? 1 : 0)).join('') +
  state.plates.map((p) => (p.fallen ? '-' : p.segs.map(([a, b]) => `${Math.round(a.x)},${Math.round(a.y)},${Math.round(b.x)},${Math.round(b.y)}`).join(';'))).join('|');

/** 廣度優先找最短解；無解或超過狀態上限回傳 undefined */
export function solve(level: PuzzleLevel, limit = 40000): [number, number][] | undefined {
  const start = initialState(level);
  const seen = new Set([keyOf(start)]);
  const queue: { state: State; path: [number, number][] }[] = [{ state: start, path: [] }];
  for (let head = 0; head < queue.length && seen.size <= limit; head++) {
    const { state, path } = queue[head];
    for (const [from, to] of moves(level, state)) {
      const next = cloneState(state);
      move(level, next, from, to);
      const key = keyOf(next);
      if (seen.has(key)) continue;
      seen.add(key);
      const nextPath: [number, number][] = [...path, [from, to]];
      if (isWon(next)) return nextPath;
      queue.push({ state: next, path: nextPath });
    }
  }
  return undefined;
}

/** 直覺玩法：每步挑眼前掉最多板、剩最少固定點的走法，不走回頭路 */
export function greedy(level: PuzzleLevel, maxSteps = 40): boolean {
  let state = initialState(level);
  const seen = new Set([keyOf(state)]);
  for (let step = 0; step < maxSteps; step++) {
    let best: State | undefined;
    let bestScore = -Infinity;
    for (const [from, to] of moves(level, state)) {
      const next = cloneState(state);
      move(level, next, from, to);
      if (seen.has(keyOf(next))) continue;
      const score = next.plates.reduce((sum, p) => sum + (p.fallen ? 100 : -pinsOf(level, next, p).length), 0);
      if (score > bestScore) {
        bestScore = score;
        best = next;
      }
    }
    if (!best) return false;
    state = best;
    if (isWon(state)) return true;
    seen.add(keyOf(state));
  }
  return false;
}

// 以下參數改動後需重新搜尋 seeds
const PARAMS = [
  { plates: [3, 3], spare: [2, 3], bend: 20 },
  { plates: [4, 5], spare: [2, 2], bend: 30 },
  { plates: [5, 6], spare: [1, 2], bend: 35 },
];

export function build(tier: number, seed: number): PuzzleLevel {
  const p = PARAMS[tier];
  const rng = makeRng(seed * 2246822519 + tier);
  const int = (min: number, max: number) => randInt(rng, min, max);
  const count = int(p.plates[0], p.plates[1]);
  const key = ([x, y]: [number, number]) => y * COLS + x;

  const shapes: { path: [number, number][]; cells: number[]; holes: Set<number>; pins: number[] }[] = [];
  const screws = new Set<number>();
  for (let tries = 0; shapes.length < count && tries < 300; tries++) {
    const path = randomShape(int, COLS, ROWS, 3, p.bend);
    const cells = pathPoints(path).map(key);
    // 蓋在既有螺絲上的位置一定是釘穿的
    const pins = cells.filter((c) => screws.has(c));
    const ends = [cells[0], cells[cells.length - 1]];
    const want = 2;
    for (const c of [...ends, ...cells]) {
      if (pins.length >= want) break;
      // 新螺絲不能落在沒有對應板孔的舊木板上
      if (!pins.includes(c) && shapes.every((s) => !s.cells.includes(c) || s.holes.has(c))) pins.push(c);
    }
    if (pins.length < want || pins.length > 3) continue;
    const holes = new Set([...ends, ...pins]);
    for (const c of cells) if (rng() < 0.4) holes.add(c);
    for (const c of pins) {
      screws.add(c);
      for (const s of shapes) if (s.cells.includes(c)) s.pins.push(c);
    }
    shapes.push({ path, cells, holes, pins });
  }

  const point = (c: number) => gridPoint(c % COLS, Math.floor(c / COLS));
  const wall = new Set(screws);
  // 空孔：至少一個在木板外可直接使用，其餘可能藏在板孔下
  const all = Array.from({ length: COLS * ROWS }, (_, i) => i);
  const outside = all.filter((c) => shapes.every((s) => !s.cells.includes(c)));
  const inside = all.filter((c) => !screws.has(c) && shapes.some((s) => s.holes.has(c)) &&
    shapes.every((s) => !s.cells.includes(c) || s.holes.has(c)));
  const draw = (pool: number[]) => {
    if (pool.length > 0) wall.add(pool.splice(int(0, pool.length - 1), 1)[0]);
  };
  const spare = int(p.spare[0], p.spare[1]);
  draw(outside);
  for (let i = 1; i < spare; i++) draw(inside.length > 0 && rng() < 0.6 ? inside : outside);

  const holes = [...wall].sort((a, b) => a - b);
  return {
    holes: holes.map(point),
    screws: [...screws].map((c) => holes.indexOf(c)),
    plates: shapes.map((s) => ({
      segs: s.path.slice(1).map((end, i): Seg => [gridPoint(...s.path[i]), gridPoint(...end)]),
      holes: [...s.holes].map(point),
    })),
  };
}

/** 教學關：牆孔、螺絲孔（[x, y]）與木板路徑 */
const TUTORIALS: { screws: [number, number][]; empty: [number, number][]; plates: [number, number][][] }[] = [
  { screws: [[1, 2], [3, 2]], empty: [[0, 4], [4, 4]], plates: [[[1, 2], [3, 2]]] },
  { screws: [[1, 1], [3, 1], [1, 3], [3, 3]], empty: [[4, 5]], plates: [[[1, 1], [3, 1]], [[1, 3], [3, 3]]] },
  { screws: [[1, 1], [1, 3], [3, 3]], empty: [[4, 0]], plates: [[[1, 1], [1, 3]], [[1, 3], [3, 3]]] },
];

function tutorial(index: number): PuzzleLevel {
  const def = TUTORIALS[index];
  const cells = [...def.screws, ...def.empty];
  return {
    holes: cells.map(([x, y]) => gridPoint(x, y)),
    screws: def.screws.map((_, i) => i),
    plates: def.plates.map((path) => ({
      segs: [[gridPoint(...path[0]), gridPoint(...path[1])]],
      holes: path.map(([x, y]) => gridPoint(x, y)),
    })),
  };
}

export const TUTORIAL_COUNT = TUTORIALS.length;

export function generateLevel(groupId: string, index: number): PuzzleLevel {
  const tier = Math.max(0, TIERS.findIndex((t) => t.id === groupId));
  if (tier === 0 && index < TUTORIAL_COUNT) return tutorial(index);
  return build(tier, SEEDS[tier][tier === 0 ? index - TUTORIAL_COUNT : index]);
}
