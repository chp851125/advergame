import { makeRng, randInt } from '../../core/rng';

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x4cc38a },
  { id: 'normal', name: '中等', count: 30, color: 0xff9f1c },
  { id: 'hard', name: '困難', count: 30, color: 0xef476f },
];

/** 開口方向位元，順時針排列：上、右、下、左 */
export const DIRS = [1, 2, 4, 8];
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

export interface PipeLevel {
  cols: number;
  rows: number;
  source: number;
  /** 每格在解答狀態下的開口 */
  shapes: number[];
  /** 開局時每格順時針轉了幾次 */
  turns: number[];
}

/** 順時針轉 times 次 */
export function rotate(mask: number, times: number): number {
  const t = ((times % 4) + 4) % 4;
  return ((mask << t) | (mask >> (4 - t))) & 15;
}

export const degree = (mask: number): number => DIRS.filter((d) => mask & d).length;

const opposite = (d: number) => rotate(d, 2);

/** 相鄰格索引；超出盤面回傳 -1 */
export function neighbor(i: number, dir: number, cols: number, rows: number): number {
  const x = (i % cols) + DX[dir];
  const y = Math.floor(i / cols) + DY[dir];
  return x < 0 || y < 0 || x >= cols || y >= rows ? -1 : y * cols + x;
}

/** 從水源出發可通水的格子，以及通水管線上的缺口 */
export function flow(masks: readonly number[], cols: number, rows: number, source: number) {
  const wet = masks.map(() => false);
  const leaks: { cell: number; dir: number }[] = [];
  wet[source] = true;
  const queue = [source];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    DIRS.forEach((bit, dir) => {
      if (!(masks[i] & bit)) return;
      const n = neighbor(i, dir, cols, rows);
      if (n < 0 || !(masks[n] & opposite(bit))) {
        leaks.push({ cell: i, dir });
      } else if (!wet[n]) {
        wet[n] = true;
        queue.push(n);
      }
    });
  }
  return { wet, leaks };
}

/** 全部通水且沒有缺口 */
export function isSolved(masks: readonly number[], cols: number, rows: number, source: number): boolean {
  const { wet, leaks } = flow(masks, cols, rows, source);
  return leaks.length === 0 && wet.every(Boolean);
}

// 以下參數只能依 (難度, index) 計算，不得依關卡總數，否則加關卡會改掉舊關卡
type Size = [cols: number, rows: number];

const TUTORIAL: Size[] = [[3, 3], [3, 4], [4, 4]];
/** 各難度每 10 關放大一次 */
const SIZES: Size[][] = [
  [[4, 5], [5, 5], [5, 6]],
  [[5, 6], [6, 6], [6, 7]],
  [[6, 8], [7, 8], [7, 9]],
];

function size(tier: number, i: number): Size {
  if (tier === 0 && i < TUTORIAL.length) return TUTORIAL[i];
  return SIZES[tier][Math.min(Math.floor(i / 10), 2)];
}

/** 隨機生成樹；每格最多 3 個開口（十字管怎麼轉都一樣，沒有決策） */
function growTree(rng: () => number, cols: number, rows: number, start: number): number[] | undefined {
  const masks = Array<number>(cols * rows).fill(0);
  const seen = masks.map(() => false);
  seen[start] = true;
  const active = [start];
  let count = 1;
  while (active.length > 0) {
    // 一半接續最新的格子（長彎路），一半隨機挑（多分岔）
    const at = rng() < 0.5 ? active.length - 1 : randInt(rng, 0, active.length - 1);
    const i = active[at];
    const open = [0, 1, 2, 3].filter((dir) => {
      const n = neighbor(i, dir, cols, rows);
      return n >= 0 && !seen[n];
    });
    if (open.length === 0 || degree(masks[i]) >= 3) {
      active.splice(at, 1);
      continue;
    }
    const dir = open[randInt(rng, 0, open.length - 1)];
    const n = neighbor(i, dir, cols, rows);
    masks[i] |= DIRS[dir];
    masks[n] |= opposite(DIRS[dir]);
    seen[n] = true;
    active.push(n);
    count++;
  }
  return count === masks.length ? masks : undefined;
}

/** 依相鄰格刪去不可能的方向；出現無選項的格子回傳 false */
function propagate(domains: number[][], cols: number, rows: number): boolean {
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < domains.length; i++) {
      const kept = domains[i].filter((m) => DIRS.every((bit, dir) => {
        const n = neighbor(i, dir, cols, rows);
        if (n < 0) return !(m & bit);
        const back = opposite(bit);
        if (!(m & bit)) return domains[n].some((o) => !(o & back));
        // 兩個端點互接會自成一區，不可能是解
        return domains[n].some((o) => o & back && !(degree(m) === 1 && degree(o) === 1));
      }));
      if (kept.length === 0) return false;
      if (kept.length < domains[i].length) {
        domains[i] = kept;
        changed = true;
      }
    }
  }
  return true;
}

const SEARCH_LIMIT = 400;

/** open：只靠相鄰推理仍無法確定的格數；unique：在搜尋上限內確認只有一組解 */
function analyze(shapes: number[], cols: number, rows: number, source: number): { open: number; unique: boolean } {
  const start = shapes.map((s) => [...new Set([0, 1, 2, 3].map((t) => rotate(s, t)))]);
  propagate(start, cols, rows);
  const open = start.filter((d) => d.length > 1).length;
  let solutions = 0;
  let nodes = 0;
  const search = (domains: number[][]): void => {
    if (solutions > 1 || ++nodes > SEARCH_LIMIT) return;
    let pick = -1;
    domains.forEach((d, i) => {
      if (d.length > 1 && (pick < 0 || d.length < domains[pick].length)) pick = i;
    });
    if (pick < 0) {
      if (isSolved(domains.map((d) => d[0]), cols, rows, source)) solutions++;
      return;
    }
    for (const m of domains[pick]) {
      const next = domains.slice();
      next[pick] = [m];
      if (propagate(next, cols, rows)) search(next);
    }
  };
  search(start);
  return { open, unique: solutions === 1 && nodes <= SEARCH_LIMIT };
}

function build(tier: number, index: number): PipeLevel {
  const [cols, rows] = size(tier, index);
  const rng = makeRng(tier * 100003 + index * 7919 + 29);
  const tutorial = tier === 0 && index < 3;
  const source = Math.floor(rows / 2) * cols + Math.floor(cols / 2);

  // 多取幾個候選：優先唯一解，其次挑最需要推理的
  let shapes: number[] = [];
  let best = -Infinity;
  for (let found = 0; found < (tutorial ? 1 : 60); ) {
    const tree = growTree(rng, cols, rows, source);
    if (!tree) continue;
    found++;
    const { open, unique } = analyze(tree, cols, rows, source);
    const score = open + (unique ? 1000 : 0);
    if (score > best) {
      best = score;
      shapes = tree;
    }
  }

  // 打亂：至少七成格子的開口與解答不同
  let turns: number[];
  do {
    turns = shapes.map(() => randInt(rng, 0, 3));
  } while (shapes.filter((s, i) => rotate(s, turns[i]) !== s).length < shapes.length * 0.7);

  return { cols, rows, source, shapes, turns };
}

const cache = new Map<string, PipeLevel>();

export function generateLevel(groupId: string, index: number): PipeLevel {
  const key = `${groupId}:${index}`;
  let level = cache.get(key);
  if (!level) {
    level = build(Math.max(0, TIERS.findIndex((t) => t.id === groupId)), index);
    cache.set(key, level);
  }
  return level;
}
