import { makeRng, pick, randInt } from '../../core/rng';

export type GateOp = '+' | '-' | '*' | '/';
export interface Gate { op: GateOp; v: number; }
export interface CrowdLevel { start: number; rows: Gate[][]; boss: number; }
export const TOTAL_LEVELS = 24;

const MAX_ATTEMPTS = 3000;
const OPS: readonly GateOp[] = ['+', '-', '*', '/'];
const cache = new Map<number, CrowdLevel>();

/** 回傳通過閘門後的人數，0 代表全滅 */
export function applyGate(count: number, gate: Gate): number {
  switch (gate.op) {
    case '+': return count + gate.v;
    case '-': return Math.max(0, count - gate.v);
    case '*': return count * gate.v;
    case '/': return Math.floor(count / gate.v);
  }
}

function makeGate(rng: () => number, index: number): Gate {
  const op = pick(rng, OPS);
  switch (op) {
    case '+': return { op, v: randInt(rng, 5, 20 + index * 3) };
    case '-': return { op, v: randInt(rng, 3, 15 + index * 2) };
    case '*': return { op, v: randInt(rng, 2, index >= 16 ? 4 : 3) };
    case '/': return { op, v: randInt(rng, 2, 3) };
  }
}

function makeRow(rng: () => number, index: number): Gate[] {
  const size = index < 12 ? 2 : 3;
  for (;;) {
    const row = Array.from({ length: size }, () => makeGate(rng, index));
    if (row.some((g) => g.op !== '-') && row.some((g) => g.op !== row[0].op)) return row;
  }
}

/** 窮舉所有路徑的最終人數 */
function allResults(start: number, rows: Gate[][]): number[] {
  let counts = [start];
  for (const row of rows) {
    counts = counts.flatMap((c) => row.map((g) => (c > 0 ? applyGate(c, g) : 0)));
  }
  return counts;
}

function greedyResult(start: number, rows: Gate[][]): number {
  return rows.reduce((c, row) => (c > 0 ? Math.max(...row.map((g) => applyGate(c, g))) : 0), start);
}

function createCandidate(index: number, seed: number): { level: CrowdLevel; solvable: boolean; strict: boolean } {
  const rng = makeRng(seed);
  const rowCount = index < 3 ? 3 : Math.min(4 + Math.floor((index - 3) / 4), 8);
  const start = randInt(rng, 5, 20);
  const rows = Array.from({ length: rowCount }, () => makeRow(rng, index));
  const results = allResults(start, rows);
  const best = results.reduce((a, b) => Math.max(a, b), 0);
  const ratio = index < 3 ? 0.6 : 0.85 + rng() * 0.12;
  const boss = Math.floor(best * ratio);
  const wins = results.filter((r) => r > boss).length;
  const solvable = wins >= 1;
  let strict = solvable;
  if (strict && index >= 3) {
    const maxShare = index < 6 ? 0.25 : 0.1;
    strict = greedyResult(start, rows) <= boss && wins <= results.length * maxShare;
  }
  return { level: { start, rows, boss }, solvable, strict };
}

/** index 0 起算 */
export function generateLevel(index: number): CrowdLevel {
  const cached = cache.get(index);
  if (cached) return cached;
  let seed = index * 7919 + 13;
  let fallback: CrowdLevel | undefined;
  let found: CrowdLevel | undefined;
  for (let i = 0; i < MAX_ATTEMPTS && !found; i++, seed++) {
    const c = createCandidate(index, seed);
    if (c.strict) found = c.level;
    else if (c.solvable) fallback ??= c.level;
  }
  // 極端情況：連可解的都沒有時繼續換 seed，確保不出現無解關卡
  while (!found && !fallback) {
    const c = createCandidate(index, seed++);
    if (c.solvable) fallback = c.level;
  }
  const level = (found ?? fallback)!;
  cache.set(index, level);
  return level;
}
