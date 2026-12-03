import { pick, randInt } from '../../core/rng';

export type Opt =
  | { type: 'gate'; op: '+' | '*' | '-' | '/'; v: number }
  | { type: 'enemy'; n: number };
export interface Seg { k: 'gates' | 'enemies'; opts: Opt[] }
export interface Block { segs: Seg[]; boss: number }

type Gate = Extract<Opt, { type: 'gate' }>;
type Op = Gate['op'];

const MAX_ATTEMPTS = 400;
const OP_WEIGHTS: [Op, number][] = [['+', 35], ['*', 35], ['-', 20], ['/', 10]];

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

/** 所有存活路徑的最終人數 */
function finalCounts(start: number, segs: Seg[]): number[] {
  let counts = [start];
  for (const seg of segs) {
    counts = counts.flatMap((c) => seg.opts.map((o) => applyOpt(c, o)).filter((n) => n > 0));
  }
  return counts;
}

/** 最佳路徑的最終人數，0 代表全部路徑都會死 */
export function bestFinal(start: number, segs: Seg[]): number {
  return finalCounts(start, segs).reduce((a, b) => Math.max(a, b), 0);
}

/** 依固定策略走完整個區塊 */
function walk(start: number, segs: Seg[], choose: (count: number, seg: Seg) => Opt): number {
  return segs.reduce((c, seg) => (c > 0 ? Math.max(0, applyOpt(c, choose(c, seg))) : 0), start);
}

const greedy = (count: number, seg: Seg): Opt =>
  seg.opts.reduce((a, b) => (applyOpt(count, b) > applyOpt(count, a) ? b : a));

const between = (rng: () => number, min: number, max: number) => min + rng() * (max - min);

function makeGate(op: Op, wave: number, ref: number, rng: () => number): Gate {
  switch (op) {
    case '+': return { type: 'gate', op, v: Math.max(3, Math.round(ref * between(rng, 0.4, 1.6))) };
    case '*': return { type: 'gate', op, v: wave >= 6 && rng() < 0.2 ? 4 : randInt(rng, 2, 3) };
    case '-': return { type: 'gate', op, v: Math.max(2, Math.round(ref * between(rng, 0.15, 0.45))) };
    case '/': return { type: 'gate', op, v: 2 };
  }
}

function weightedOp(wave: number, rng: () => number): Op {
  const table = OP_WEIGHTS.filter(([op]) => wave >= 2 || op === '+' || op === '*');
  let roll = rng() * table.reduce((sum, [, w]) => sum + w, 0);
  for (const [op, w] of table) {
    roll -= w;
    if (roll < 0) return op;
  }
  return '+';
}

function makeGateSeg(size: number, wave: number, ref: number, rng: () => number): Seg {
  for (;;) {
    const ops = Array.from({ length: size }, () => weightedOp(wave, rng));
    if (ops.some((o) => o === '+' || o === '*') && ops.some((o) => o !== ops[0])) {
      return { k: 'gates', opts: ops.map((o) => makeGate(o, wave, ref, rng)) };
    }
  }
}

function makeEnemySeg(size: number, wave: number, ref: number, rng: () => number): Seg {
  const opts: Opt[] = Array.from({ length: size }, () => ({
    type: 'enemy',
    n: Math.max(3, Math.round(ref * between(rng, 0.2, 0.7))),
  }));
  if (rng() < 0.5) {
    opts[randInt(rng, 0, size - 1)] = makeGate(pick<Op>(rng, ['+', '*', '-', '/']), wave, ref, rng);
  }
  return { k: 'enemies', opts };
}

function makeBlock(wave: number, startCount: number, rng: () => number): Block {
  const rows = Math.min(3 + Math.floor((wave - 1) / 2), 6);
  const size = wave < 4 ? 2 : 3;
  const enemyChance = wave < 3 ? 0 : Math.min(0.2 + 0.04 * (wave - 3), 0.45);
  const segs: Seg[] = [];
  let counts = [startCount];
  let ref = startCount;
  for (let i = 0; i < rows; i++) {
    const seg = i > 0 && rng() < enemyChance
      ? makeEnemySeg(size, wave, ref, rng)
      : makeGateSeg(size, wave, ref, rng);
    segs.push(seg);
    counts = counts.flatMap((c) => seg.opts.map((o) => applyOpt(c, o)).filter((n) => n > 0));
    ref = counts.reduce((a, b) => Math.max(a, b), 0);
  }
  const ratio = Math.min(0.5 + 0.04 * (wave - 1), 0.92) + between(rng, -0.03, 0.03);
  return { segs, boss: Math.max(3, Math.floor(ref * ratio)) };
}

function isWinnable(block: Block, start: number): boolean {
  return bestFinal(start, block.segs) > block.boss;
}

function isChallenging(block: Block, wave: number, start: number): boolean {
  const { segs, boss } = block;
  const wins = finalCounts(start, segs).filter((c) => c > boss).length;
  if (wins === 0) return false;
  if (wave >= 3 && walk(start, segs, greedy) > boss) return false;
  if (wave >= 2) {
    for (let k = 0; k < 3; k++) {
      if (walk(start, segs, (_, seg) => seg.opts[Math.min(k, seg.opts.length - 1)]) > boss) return false;
    }
  }
  if (wave >= 5) {
    const total = segs.reduce((n, seg) => n * seg.opts.length, 1);
    if (wins > total * 0.25) return false;
  }
  return true;
}

export function generateBlock(wave: number, startCount: number, rng: () => number): Block {
  let fallback: Block | undefined;
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const block = makeBlock(wave, startCount, rng);
    if (isChallenging(block, wave, startCount)) return block;
    if (!fallback && isWinnable(block, startCount)) fallback = block;
  }
  // 保底：人數 ≥ 1 時，這一列必定能打贏
  return fallback ?? {
    segs: [{ k: 'gates', opts: [{ type: 'gate', op: '+', v: 10 }, { type: 'gate', op: '*', v: 2 }] }],
    boss: 3,
  };
}
