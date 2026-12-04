import { pick, randInt } from '../../core/rng';

export type Opt =
  | { type: 'gate'; op: '+' | '*' | '-' | '/'; v: number }
  | { type: 'enemy'; n: number };
export interface Seg { k: 'gates' | 'enemies'; opts: Opt[] }
export interface Block { segs: Seg[]; boss: number }

type Gate = Extract<Opt, { type: 'gate' }>;
type Op = Gate['op'];

export interface Rules {
  /** 第 1 波每列到達人群的間隔秒數 */
  rowSeconds: number;
  /** BOSS 人數佔最佳路徑的比例：起始值、每波增加、上限 */
  boss: [number, number, number];
  /** 每個閘門列出現 ×0 的機率 */
  zeroChance: number;
  /** 從第幾波起每列 3 個選項／出現敵人列 */
  wideFrom: number;
  enemyFrom: number;
  /** 從第幾波起固定走同一欄必須失敗 */
  strictFrom: number;
}

export const RULES: Record<string, Rules> = {
  easy: { rowSeconds: 2.9, boss: [0.3, 0.02, 0.6], zeroChance: 0, wideFrom: 6, enemyFrom: 4, strictFrom: Infinity },
  normal: { rowSeconds: 1.8, boss: [0.45, 0.03, 0.82], zeroChance: 0.15, wideFrom: 3, enemyFrom: 2, strictFrom: 2 },
  hard: { rowSeconds: 1, boss: [0.6, 0.04, 0.93], zeroChance: 0.3, wideFrom: 2, enemyFrom: 1, strictFrom: 1 },
};

export const ROWS_PER_WAVE = 10;
/** 每波最多幾列含乘法，避免人數爆炸 */
const MAX_MULTIPLY_ROWS = 2;
const TRILLION = 1e12;
const MAX_ATTEMPTS = 200;
const SAMPLES = 200;
const OP_WEIGHTS: [Op, number][] = [['+', 40], ['*', 25], ['-', 25], ['/', 10]];

/** 回傳通過選項後的人數，≤ 0 代表全滅 */
export function applyOpt(count: number, opt: Opt): number {
  if (opt.type === 'enemy') return count - opt.n;
  switch (opt.op) {
    case '+': return count + opt.v;
    case '-': return count - opt.v;
    case '*': return count * opt.v;
    case '/': return Math.floor(count / opt.v);
  }
}

/**
 * 波次結算：人數滿 1 兆就除以 1 兆重新輪迴，避免數值溢出。
 * 下一波的閘門、敵人、BOSS 都依人數產生，因此整體一起縮小。
 */
export function settle(count: number): number {
  return count >= TRILLION ? Math.floor(count / TRILLION) : count;
}

/** 依固定策略走完整個區塊，0 代表中途全滅 */
function walk(start: number, segs: Seg[], choose: (count: number, seg: Seg) => Opt): number {
  return segs.reduce((c, seg) => (c > 0 ? Math.max(0, applyOpt(c, choose(c, seg))) : 0), start);
}

/**
 * 最佳路徑的最終人數。所有運算都是「人數越多結果越大或相等」，
 * 因此逐列挑最大值即為全域最佳，不需窮舉。
 */
export function bestFinal(start: number, segs: Seg[]): number {
  return walk(start, segs, (count, seg) =>
    seg.opts.reduce((a, b) => (applyOpt(count, b) > applyOpt(count, a) ? b : a)));
}

const between = (rng: () => number, min: number, max: number) => min + rng() * (max - min);

function makeGate(op: Op, ref: number, rng: () => number): Gate {
  switch (op) {
    case '+': return { type: 'gate', op, v: Math.max(3, Math.round(ref * between(rng, 0.2, 0.7))) };
    case '*': return { type: 'gate', op, v: rng() < 0.3 ? 3 : 2 };
    case '-': return { type: 'gate', op, v: Math.max(2, Math.round(ref * between(rng, 0.15, 0.45))) };
    case '/': return { type: 'gate', op, v: 2 };
  }
}

function weightedOp(multiply: boolean, rng: () => number): Op {
  const table = OP_WEIGHTS.filter(([op]) => multiply || op !== '*');
  let roll = rng() * table.reduce((sum, [, w]) => sum + w, 0);
  for (const [op, w] of table) {
    roll -= w;
    if (roll < 0) return op;
  }
  return '+';
}

const isGain = (op: Op) => op === '+' || op === '*';

function makeGateSeg(size: number, multiply: boolean, zero: boolean, ref: number, rng: () => number): Seg {
  for (;;) {
    const ops = Array.from({ length: size }, () => weightedOp(multiply, rng));
    const zeroAt = zero ? randInt(rng, 0, size - 1) : -1;
    if (!ops.some((o, i) => i !== zeroAt && isGain(o))) continue;
    if (zeroAt < 0 && ops.every((o) => o === ops[0])) continue;
    const opts = ops.map((o, i): Opt => (i === zeroAt ? { type: 'gate', op: '*', v: 0 } : makeGate(o, ref, rng)));
    return { k: 'gates', opts };
  }
}

function makeEnemySeg(size: number, multiply: boolean, ref: number, rng: () => number): Seg {
  const opts: Opt[] = Array.from({ length: size }, () => ({
    type: 'enemy',
    n: Math.max(3, Math.round(ref * between(rng, 0.15, 0.55))),
  }));
  if (rng() < 0.5) {
    const op = pick<Op>(rng, multiply ? ['+', '*', '-', '/'] : ['+', '-', '/']);
    opts[randInt(rng, 0, size - 1)] = makeGate(op, ref, rng);
  }
  return { k: 'enemies', opts };
}

function makeBlock(wave: number, startCount: number, rng: () => number, rules: Rules): Block {
  const size = wave < rules.wideFrom ? 2 : 3;
  const enemyChance = wave < rules.enemyFrom ? 0 : Math.min(0.2 + 0.04 * (wave - rules.enemyFrom), 0.45);
  const segs: Seg[] = [];
  let ref = startCount;
  let multiplyRows = 0;
  for (let i = 0; i < ROWS_PER_WAVE; i++) {
    const multiply = multiplyRows < MAX_MULTIPLY_ROWS;
    const seg = i > 0 && rng() < enemyChance
      ? makeEnemySeg(size, multiply, ref, rng)
      : makeGateSeg(size, multiply, i > 0 && rng() < rules.zeroChance, ref, rng);
    if (seg.opts.some((o) => o.type === 'gate' && o.op === '*' && o.v > 0)) multiplyRows++;
    segs.push(seg);
    ref = bestFinal(ref, [seg]);
  }
  const [base, step, max] = rules.boss;
  const ratio = Math.min(base + step * (wave - 1), max) + between(rng, -0.03, 0.03);
  return { segs, boss: Math.max(3, Math.floor(ref * ratio)) };
}

/** 困難度檢查：固定走同一欄打不贏，且亂走的勝率偏低 */
function isChallenging(block: Block, wave: number, start: number, rng: () => number, rules: Rules): boolean {
  if (wave < rules.strictFrom) return true;
  const { segs, boss } = block;
  for (let k = 0; k < 3; k++) {
    if (walk(start, segs, (_, seg) => seg.opts[Math.min(k, seg.opts.length - 1)]) > boss) return false;
  }
  let wins = 0;
  for (let i = 0; i < SAMPLES; i++) {
    if (walk(start, segs, (_, seg) => pick(rng, seg.opts)) > boss) wins++;
  }
  return wins <= SAMPLES * 0.25;
}

export function generateBlock(wave: number, startCount: number, rng: () => number, rules: Rules): Block {
  let fallback: Block | undefined;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const block = makeBlock(wave, startCount, rng, rules);
    if (bestFinal(startCount, block.segs) <= block.boss) continue;
    if (isChallenging(block, wave, startCount, rng, rules)) return block;
    fallback ??= block;
  }
  // 保底：人數 ≥ 1 時，這個區塊必定能打贏
  const seg: Seg = { k: 'gates', opts: [{ type: 'gate', op: '+', v: 10 }, { type: 'gate', op: '-', v: 2 }] };
  return fallback ?? { segs: Array.from({ length: ROWS_PER_WAVE }, () => seg), boss: 3 };
}
