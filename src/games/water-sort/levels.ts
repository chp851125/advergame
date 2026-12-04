import { makeRng, pick, randInt } from '../../core/rng';

export const CAPACITY = 4;

export interface WaterLevel {
  tubes: number[][]; // 由下到上、長度 ≤ 4
  hidden: boolean[];
}

export const TIERS = [
  { id: 'easy', name: '簡單', count: 20, color: 0x4cc38a },
  { id: 'normal', name: '中等', count: 20, color: 0xff9f1c },
  { id: 'hard', name: '困難', count: 20, color: 0xef476f },
];

/** 最上層同色連續段數 */
export function topRun(tube: readonly number[]): number {
  let n = 0;
  while (n < tube.length && tube[tube.length - 1 - n] === tube[tube.length - 1]) n++;
  return n;
}

/** 從 from 倒到 to 的段數；不合法回傳 0 */
export function pourAmount(from: readonly number[], to: readonly number[]): number {
  if (from.length === 0 || to.length >= CAPACITY) return 0;
  if (to.length > 0 && to[to.length - 1] !== from[from.length - 1]) return 0;
  return Math.min(topRun(from), CAPACITY - to.length);
}

export function isComplete(tube: readonly number[]): boolean {
  return tube.length === CAPACITY && topRun(tube) === CAPACITY;
}

export function isSolved(tubes: readonly number[][]): boolean {
  return tubes.every((t) => t.length === 0 || isComplete(t));
}

// 以下參數只能依 (難度, index) 計算，不得依關卡總數，否則加關卡會改掉舊關卡
function params(tier: number, i: number): { colors: number; empty: number; mystery: number } {
  if (tier === 0) return { colors: Math.min(3 + Math.floor(i / 5), 8), empty: 2, mystery: 0 };
  if (tier === 1) {
    const mystery = i < 8 ? 0 : Math.min(1 + Math.floor((i - 8) / 6), 3);
    return { colors: Math.min(6 + Math.floor(i / 4), 10), empty: 2, mystery };
  }
  return { colors: Math.min(9 + Math.floor(i / 4), 12), empty: 1, mystery: Math.min(2 + Math.floor(i / 6), 5) };
}

/** 逆向步驟：從 b 取 k 段放到 a；其反向是合法的正向倒水 a → b */
type Step = [a: number, b: number, k: number];

function scramble(rng: () => number, colors: number, empty: number, count: number): { tubes: number[][]; steps: Step[] } {
  const tubes: number[][] = Array.from({ length: colors + empty }, (_, c) =>
    c < colors ? Array<number>(CAPACITY).fill(c) : []);
  const ids = tubes.map((_, i) => i);
  const steps: Step[] = [];
  for (let tries = 0; steps.length < count && tries < count * 5; tries++) {
    const b = pick(rng, ids);
    const from = tubes[b];
    const m = topRun(from);
    if (m === 0) continue;
    const k = randInt(rng, 1, m);
    if (k === m && from.length !== m) continue;
    const color = from[from.length - 1];
    const targets = ids.filter((a) => {
      const t = tubes[a];
      return a !== b && CAPACITY - t.length >= k && t[t.length - 1] !== color;
    });
    if (targets.length === 0) continue;
    const a = pick(rng, targets);
    tubes[a].push(...from.splice(from.length - k, k));
    steps.push([a, b, k]);
  }
  return { tubes, steps };
}

function isMessy(tubes: number[][], colors: number): boolean {
  if (tubes.some(isComplete)) return false;
  let pairs = 0;
  let mixed = 0;
  for (const t of tubes) {
    for (let j = 1; j < t.length; j++) {
      pairs++;
      if (t[j] !== t[j - 1]) mixed++;
    }
  }
  return pairs > 0 && mixed / pairs >= 0.6 && new Set(tubes.flat()).size === colors;
}

function build(tier: number, index: number): { level: WaterLevel; steps: Step[] } {
  const { colors, empty, mystery } = params(tier, index);
  const count = 60 + 5 * index + 100 * tier;
  let attempt = 0;
  let rng: () => number;
  let result: ReturnType<typeof scramble>;
  do {
    rng = makeRng(tier * 100003 + index * 7919 + 13 + attempt);
    result = scramble(rng, colors, empty, count);
    attempt++;
  } while (attempt < 300 && !isMessy(result.tubes, colors));

  const hidden = result.tubes.map(() => false);
  const candidates = result.tubes.map((_, i) => i).filter((i) => result.tubes[i].length > 0);
  for (let n = 0; n < mystery && candidates.length > 0; n++) {
    hidden[candidates.splice(randInt(rng, 0, candidates.length - 1), 1)[0]] = true;
  }
  return { level: { tubes: result.tubes, hidden }, steps: result.steps };
}

const cache = new Map<string, WaterLevel>();

export function generateLevel(groupId: string, index: number): WaterLevel {
  const key = `${groupId}:${index}`;
  let level = cache.get(key);
  if (!level) {
    level = build(Math.max(0, TIERS.findIndex((t) => t.id === groupId)), index).level;
    cache.set(key, level);
  }
  return level;
}

/** 反向重播逆向步驟，必須每步都是合法倒水且回到已解狀態 */
function verify(level: WaterLevel, steps: Step[]): boolean {
  const tubes = level.tubes.map((t) => [...t]);
  for (let i = steps.length - 1; i >= 0; i--) {
    const [a, b, k] = steps[i];
    if (pourAmount(tubes[a], tubes[b]) !== k) return false;
    tubes[b].push(...tubes[a].splice(tubes[a].length - k, k));
  }
  return isSolved(tubes);
}

if (import.meta.env.DEV) {
  TIERS.forEach((t, tier) => {
    for (let i = 0; i < t.count; i++) {
      const { level, steps } = build(tier, i);
      if (!verify(level, steps)) console.warn(`water-sort 關卡無法驗證：${t.id} 第 ${i + 1} 關`);
    }
  });
}
