/** 解繩子：關卡產生、規則與解法搜尋（不依賴 Phaser） */
import { makeRng, randInt } from '../../core/rng';
import { SEEDS } from './seeds';

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x4cc38a },
  { id: 'normal', name: '中等', count: 30, color: 0xff9f1c },
  { id: 'hard', name: '困難', count: 30, color: 0xef476f },
];

export const TUTORIAL_COUNT = 2;

/** 第 i 條繩子兩端為 ends[2i]、ends[2i+1] 所在的洞；解開後為 -1 */
export type State = number[];

export interface RopeLevel {
  /** 洞在橢圓上依序排列的總數 */
  holes: number;
  ends: State;
  /** 被釘死、不能移動的繩頭 */
  pinned: number[];
  /** 步數上限 */
  moves: number;
}

export interface Move {
  end: number;
  hole: number;
}

/** 洞都在凸曲線上：兩條弦的端點交錯即相交 */
export function crosses(ends: State, i: number, j: number): boolean {
  if (ends[2 * i] < 0 || ends[2 * j] < 0) return false;
  const lo = Math.min(ends[2 * i], ends[2 * i + 1]);
  const hi = Math.max(ends[2 * i], ends[2 * i + 1]);
  const a = ends[2 * j] > lo && ends[2 * j] < hi;
  const b = ends[2 * j + 1] > lo && ends[2 * j + 1] < hi;
  return a !== b;
}

export function crossings(ends: State): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < ends.length / 2; i++) {
    for (let j = i + 1; j < ends.length / 2; j++) if (crosses(ends, i, j)) out.push([i, j]);
  }
  return out;
}

/** 移除沒有任何交叉的繩子，回傳被解開的索引 */
export function settle(ends: State): number[] {
  const tangled = new Set(crossings(ends).flat());
  const freed: number[] = [];
  for (let i = 0; i < ends.length / 2; i++) {
    if (ends[2 * i] >= 0 && !tangled.has(i)) {
      ends[2 * i] = ends[2 * i + 1] = -1;
      freed.push(i);
    }
  }
  return freed;
}

export const isWon = (ends: State): boolean => ends.every((h) => h < 0);

export function legalMoves(holes: number, ends: State, pinned: number[] = []): Move[] {
  const used = new Set(ends);
  const empty: number[] = [];
  for (let h = 0; h < holes; h++) if (!used.has(h)) empty.push(h);
  return ends.flatMap((at, end) => (at < 0 || pinned.includes(end) ? [] : empty.map((hole) => ({ end, hole }))));
}

export function apply(ends: State, move: Move): { ends: State; freed: number[] } {
  const next = [...ends];
  next[move.end] = move.hole;
  return { ends: next, freed: settle(next) };
}

/** 每個交叉至少要移動其中一條繩子，所以最小點覆蓋是步數下限 */
function lowerBound(ends: State): number {
  const pairs = crossings(ends);
  const cover = (from: number, mask: number, size: number, best: number): number => {
    if (size >= best) return best;
    let k = from;
    while (k < pairs.length && (mask & ((1 << pairs[k][0]) | (1 << pairs[k][1])))) k++;
    if (k === pairs.length) return size;
    for (const rope of pairs[k]) best = cover(k + 1, mask | (1 << rope), size + 1, best);
    return best;
  };
  return cover(0, 0, 0, ends.length / 2);
}

/** 在 max 步內的最短解；沒有或超過搜尋上限回傳 undefined */
export function solve(holes: number, ends: State, max: number, pinned: number[] = [], limit = 200000): Move[] | undefined {
  let nodes = 0;
  const path: Move[] = [];
  const failed = new Map<string, number>();
  const dfs = (state: State, left: number): boolean => {
    if (isWon(state)) return true;
    if (++nodes > limit || lowerBound(state) > left) return false;
    const key = state.join(',');
    if ((failed.get(key) ?? -1) >= left) return false;
    for (const move of legalMoves(holes, state, pinned)) {
      path.push(move);
      if (dfs(apply(state, move).ends, left - 1)) return true;
      path.pop();
    }
    failed.set(key, left);
    return false;
  };
  for (let depth = lowerBound(ends); depth <= max && nodes <= limit; depth++) {
    if (dfs(ends, depth)) return path;
  }
  return undefined;
}

/** 直覺玩法：每步都挑讓交叉數最少的移法（給 rng 則在同分中隨機） */
export function greedy(level: RopeLevel, rng?: () => number): boolean {
  let ends = level.ends;
  for (let used = 0; used < level.moves && !isWon(ends); used++) {
    let best: State[] = [];
    let score = Infinity;
    for (const move of legalMoves(level.holes, ends, level.pinned)) {
      const next = apply(ends, move).ends;
      const n = crossings(next).length;
      if (n < score) {
        score = n;
        best = [];
      }
      if (n === score) best.push(next);
    }
    if (best.length === 0) return false;
    ends = best[rng ? Math.floor(rng() * best.length) : 0];
  }
  return isWon(ends);
}

export interface Spec {
  ropes: number;
  empty: number;
  /** 有一端被釘死的繩子數 */
  pins: number;
  /** 最短步數範圍 */
  depth: [number, number];
  /** 超出最短步數的餘裕 */
  slack: number;
}

export function specOf(tier: number, index: number): Spec {
  if (tier === 0 && index < TUTORIAL_COUNT) {
    return { ropes: 2 + index, empty: 2, pins: index, depth: [1, 1 + index], slack: 3 };
  }
  const late = index >= 15;
  if (tier === 0) return { ropes: late ? 5 : 4, empty: 2, pins: late ? 3 : 2, depth: late ? [3, 3] : [2, 3], slack: 0 };
  if (tier === 1) return { ropes: 6, empty: 2, pins: late ? 5 : 4, depth: late ? [4, 4] : [3, 4], slack: 0 };
  return { ropes: 7, empty: 2, pins: 6, depth: late ? [5, 7] : [4, 5], slack: 0 };
}

/** 隨機插繩；不合條件回傳 undefined */
export function build(tier: number, index: number, seed: number): RopeLevel | undefined {
  const spec = specOf(tier, index);
  const rng = makeRng(seed);
  const holes = spec.ropes * 2 + spec.empty;
  const order = Array.from({ length: holes }, (_, i) => i);
  for (let i = holes - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const ends = order.slice(0, spec.ropes * 2);
  if (settle([...ends]).length > 0) return undefined;
  const ropes = Array.from({ length: spec.ropes }, (_, i) => i);
  const pinned: number[] = [];
  while (pinned.length < spec.pins) {
    const [rope] = ropes.splice(randInt(rng, 0, ropes.length - 1), 1);
    pinned.push(2 * rope + randInt(rng, 0, 1));
  }
  const path = solve(holes, ends, spec.depth[1], pinned, 100000);
  if (!path || path.length < spec.depth[0]) return undefined;
  return { holes, ends, pinned, moves: path.length + spec.slack };
}

export const generateLevel = (tierId: string, index: number): RopeLevel => {
  const tier = Math.max(0, TIERS.findIndex((t) => t.id === tierId));
  return build(tier, index, SEEDS[tier][index])!;
};
