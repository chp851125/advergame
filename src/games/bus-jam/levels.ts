/** 公車載客：關卡產生、規則與解法搜尋（不依賴 Phaser） */
import { makeRng, randInt } from '../../core/rng';
import { SEEDS } from './seeds';

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x4cc38a },
  { id: 'normal', name: '中等', count: 30, color: 0xff9f1c },
  { id: 'hard', name: '困難', count: 30, color: 0xef476f },
];

export const TUTORIAL_COUNT = 2;
export const SEATS = 3;

/** 格子內容：顏色索引、空地或障礙物 */
export const EMPTY = -1;
export const WALL = -2;

export interface BusLevel {
  cols: number;
  rows: number;
  /** 列優先排列；第 0 列緊鄰公車站 */
  grid: number[];
  /** 公車依序出現的顏色 */
  buses: number[];
  /** 候車區格數 */
  cap: number;
}

export interface State {
  grid: number[];
  waiting: number[];
  /** 目前公車索引與已上車人數 */
  bus: number;
  seated: number;
}

export const initialState = (level: BusLevel): State => ({ grid: [...level.grid], waiting: [], bus: 0, seated: 0 });

export const cloneState = (s: State): State => ({ ...s, grid: [...s.grid], waiting: [...s.waiting] });

function neighbors(cols: number, rows: number, i: number): number[] {
  const x = i % cols;
  const y = Math.floor(i / cols);
  const out: number[] = [];
  if (y > 0) out.push(i - cols);
  if (x > 0) out.push(i - 1);
  if (x < cols - 1) out.push(i + 1);
  if (y < rows - 1) out.push(i + cols);
  return out;
}

/** 指定乘客走到第 0 列的路徑（含起點）；走不出去回傳 undefined */
export function pathOut(level: BusLevel, grid: number[], from: number): number[] | undefined {
  const prev = new Map<number, number>([[from, from]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    if (at < level.cols) {
      const path = [at];
      while (path[0] !== from) path.unshift(prev.get(path[0])!);
      return path;
    }
    for (const next of neighbors(level.cols, level.rows, at)) {
      if (grid[next] !== EMPTY || prev.has(next)) continue;
      prev.set(next, at);
      queue.push(next);
    }
  }
  return undefined;
}

/** 所有走得出去的乘客 */
export function accessible(level: BusLevel, grid: number[]): number[] {
  const seen = new Set<number>();
  const queue: number[] = [];
  const out: number[] = [];
  const visit = (i: number) => {
    if (seen.has(i)) return;
    seen.add(i);
    if (grid[i] === EMPTY) queue.push(i);
    else if (grid[i] >= 0) out.push(i);
  };
  for (let x = 0; x < level.cols; x++) visit(x);
  for (let head = 0; head < queue.length; head++) neighbors(level.cols, level.rows, queue[head]).forEach(visit);
  return out;
}

export const matches = (level: BusLevel, state: State, cell: number): boolean =>
  state.grid[cell] === level.buses[state.bus];

export const canTake = (level: BusLevel, state: State, cell: number): boolean =>
  matches(level, state, cell) || state.waiting.length < level.cap;

export const isWon = (level: BusLevel, state: State): boolean => state.bus >= level.buses.length;

export const isStuck = (level: BusLevel, state: State): boolean =>
  !isWon(level, state) && !accessible(level, state.grid).some((i) => canTake(level, state, i));

export type Event =
  | { type: 'board'; color: number; from: number | 'cell'; seat: number }
  | { type: 'wait'; color: number }
  | { type: 'depart'; bus: number };

/** 讓走得出去的乘客離開格子；公車坐滿就開走，候車區同色乘客自動上車 */
export function take(level: BusLevel, state: State, cell: number): Event[] {
  const color = state.grid[cell];
  const events: Event[] = [];
  const boarding = matches(level, state, cell);
  state.grid[cell] = EMPTY;
  if (!boarding) {
    state.waiting.push(color);
    return [{ type: 'wait', color }];
  }
  events.push({ type: 'board', color, from: 'cell', seat: state.seated++ });
  while (state.seated === SEATS) {
    events.push({ type: 'depart', bus: state.bus });
    state.bus++;
    state.seated = 0;
    if (isWon(level, state)) break;
    const next = level.buses[state.bus];
    for (let i = 0; i < state.waiting.length && state.seated < SEATS;) {
      if (state.waiting[i] !== next) {
        i++;
        continue;
      }
      state.waiting.splice(i, 1);
      events.push({ type: 'board', color: next, from: i, seat: state.seated++ });
    }
  }
  return events;
}

/** 回傳依序點擊的格子；無解或超過搜尋上限回傳 undefined */
export function solve(level: BusLevel, limit = 60000): number[] | undefined {
  const seen = new Set<string>();
  const path: number[] = [];
  const dfs = (state: State): boolean => {
    if (isWon(level, state)) return true;
    const key = state.grid.map((c) => (c === EMPTY ? '.' : 'o')).join('');
    if (seen.has(key) || seen.size >= limit) return false;
    seen.add(key);
    const moves = accessible(level, state.grid)
      .filter((i) => canTake(level, state, i))
      .sort((a, b) => Number(matches(level, state, b)) - Number(matches(level, state, a)));
    for (const move of moves) {
      const next = cloneState(state);
      take(level, next, move);
      path.push(move);
      if (dfs(next)) return true;
      path.pop();
    }
    return false;
  };
  return dfs(initialState(level)) ? path : undefined;
}

/** 直覺玩法：有同色就點，否則點最靠近車站的一位（給 rng 則隨便點） */
export function greedy(level: BusLevel, rng?: () => number): boolean {
  const state = initialState(level);
  while (!isWon(level, state)) {
    const open = accessible(level, state.grid).filter((i) => canTake(level, state, i));
    if (open.length === 0) return false;
    const same = open.filter((i) => matches(level, state, i));
    const pool = same.length > 0 ? same : open;
    take(level, state, rng ? pool[Math.floor(rng() * pool.length)] : Math.min(...pool));
  }
  return true;
}

interface Spec {
  cols: number;
  rows: number;
  buses: number;
  colors: number;
  walls: number;
  cap: number;
  /** 解法中最多提前取幾班車之後的乘客 */
  depth: number;
}

function specOf(tier: number, index: number): Spec {
  if (tier === 0 && index < TUTORIAL_COUNT) {
    return { cols: 3, rows: 2 + index, buses: 2 + index, colors: 2 + index, walls: 0, cap: 5, depth: index };
  }
  const t = index / 29;
  const grow = (a: number, b: number) => Math.round(a + (b - a) * t);
  if (tier === 0) return { cols: 5, rows: grow(3, 5), buses: grow(4, 7), colors: grow(3, 4), walls: 0, cap: 5, depth: 2 };
  if (tier === 1) return { cols: 6, rows: grow(5, 6), buses: grow(7, 9), colors: grow(4, 5), walls: grow(2, 4), cap: 5, depth: 3 };
  return { cols: 7, rows: grow(6, 7), buses: grow(10, 13), colors: grow(5, 6), walls: grow(4, 7), cap: 5, depth: 4 };
}

/** 先決定一條可行的點擊順序，再照順序分配顏色，因此一定有解 */
export function build(tier: number, index: number, seed: number): BusLevel {
  const spec = specOf(tier, index);
  const rng = makeRng(seed);
  const size = spec.cols * spec.rows;
  const people = spec.buses * SEATS;
  const level: BusLevel = { cols: spec.cols, rows: spec.rows, grid: [], buses: [], cap: spec.cap };

  // 版面：乘客靠近車站側填滿，穿插障礙物與少量空格
  level.grid = Array.from({ length: size }, () => 0);
  const spare = Math.max(0, size - people);
  let blanks = 0;
  for (let guard = 0; blanks < spare && guard < 500; guard++) {
    const i = randInt(rng, spec.cols, size - 1);
    if (level.grid[i] !== 0) continue;
    level.grid[i] = blanks < spec.walls ? WALL : EMPTY;
    blanks++;
  }

  const order: number[] = [];
  const peel = [...level.grid];
  for (;;) {
    const open = accessible(level, peel);
    if (open.length === 0) break;
    const cell = open[Math.floor(rng() * open.length)];
    order.push(cell);
    peel[cell] = EMPTY;
  }

  const buses = Math.floor(order.length / SEATS);
  for (let b = 0; b < buses; b++) {
    let color = randInt(rng, 0, spec.colors - 1);
    if (b > 0 && color === level.buses[b - 1]) color = (color + 1) % spec.colors;
    level.buses.push(color);
  }

  // 依解法順序排出乘客顏色：偶爾先放後面班次的人進候車區
  const need = level.buses.map(() => SEATS);
  const waiting: number[] = [];
  const colors: number[] = [];
  let bus = 0;
  while (bus < buses) {
    const ahead: number[] = [];
    for (let b = bus + 1; b <= Math.min(buses - 1, bus + spec.depth); b++) {
      if (level.buses[b] !== level.buses[bus] && need[b] > 0) ahead.push(b);
    }
    if (ahead.length > 0 && waiting.length < spec.cap && rng() < 0.6) {
      const b = ahead[Math.floor(rng() * ahead.length)];
      need[b]--;
      waiting.push(b);
      colors.push(level.buses[b]);
      continue;
    }
    need[bus]--;
    colors.push(level.buses[bus]);
    while (bus < buses && need[bus] === 0) {
      bus++;
      for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i] === bus) waiting.splice(i, 1);
    }
  }
  order.forEach((cell, i) => (level.grid[cell] = i < colors.length ? colors[i] : EMPTY));
  // 走不到的位置視為障礙物
  level.grid.forEach((_, i) => {
    if (level.grid[i] === 0 && !order.includes(i)) level.grid[i] = WALL;
  });
  return level;
}

export const generateLevel = (tierId: string, index: number): BusLevel => {
  const tier = Math.max(0, TIERS.findIndex((t) => t.id === tierId));
  const seeds = SEEDS[tier];
  // 簡單關的前幾關是固定教學
  if (tier === 0 && index < TUTORIAL_COUNT) return build(0, index, 11 + index);
  return build(tier, index, seeds[tier === 0 ? index - TUTORIAL_COUNT : index]);
};
