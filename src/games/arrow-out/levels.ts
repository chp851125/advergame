/** 箭頭解謎：關卡產生與規則（不依賴 Phaser） */
import { makeRng, pick, randInt } from '../../core/rng';

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x4cc38a },
  { id: 'normal', name: '中等', count: 30, color: 0xff9f1c },
  { id: 'hard', name: '困難', count: 30, color: 0xef476f },
];

export const TUTORIAL_COUNT = 2;
export const LIVES = 3;

export interface Cell {
  x: number;
  y: number;
}

export interface Arrow {
  /** 由尾到頭，相鄰格上下左右相連 */
  cells: Cell[];
  dir: Cell;
}

export interface ArrowLevel {
  cols: number;
  rows: number;
  arrows: Arrow[];
}

const DIRS: Cell[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

interface Spec {
  cols: number;
  rows: number;
  maxLen: number;
  /** 一開始可滑出的箭頭比例上限 */
  freeRatio: number;
  /** 前方一格是空的、其實被擋住的箭頭數下限 */
  decoys: number;
}

function specOf(tier: number, index: number): Spec {
  const t = index / 29;
  if (tier === 0 && index < TUTORIAL_COUNT) {
    return { cols: 4 + index, rows: 5 + index, maxLen: 3, freeRatio: 1, decoys: index };
  }
  const grow = (a: number, b: number) => Math.round(a + (b - a) * t);
  if (tier === 0) return { cols: grow(6, 7), rows: grow(8, 9), maxLen: 4, freeRatio: 0.4, decoys: 2 };
  if (tier === 1) return { cols: grow(7, 9), rows: grow(10, 12), maxLen: 6, freeRatio: 0.3, decoys: 3 };
  return { cols: grow(9, 11), rows: grow(12, 15), maxLen: 8, freeRatio: 0.24, decoys: 4 };
}

const key = (level: { cols: number }, c: Cell) => c.y * level.cols + c.x;
const inside = (level: ArrowLevel, c: Cell) => c.x >= 0 && c.y >= 0 && c.x < level.cols && c.y < level.rows;

/** 箭頭前方直到邊界的格子 */
export function ray(level: ArrowLevel, arrow: Arrow): Cell[] {
  const out: Cell[] = [];
  const head = arrow.cells[arrow.cells.length - 1];
  for (let c = { x: head.x + arrow.dir.x, y: head.y + arrow.dir.y }; inside(level, c);
    c = { x: c.x + arrow.dir.x, y: c.y + arrow.dir.y }) {
    out.push(c);
  }
  return out;
}

/** 格子 → 佔用它的箭頭索引 */
export function occupancy(level: ArrowLevel, removed: boolean[]): Map<number, number> {
  const map = new Map<number, number>();
  level.arrows.forEach((arrow, i) => {
    if (!removed[i]) arrow.cells.forEach((c) => map.set(key(level, c), i));
  });
  return map;
}

/** 擋住指定箭頭的第一支箭頭；可滑出時回傳 undefined */
export function blocker(level: ArrowLevel, removed: boolean[], index: number): number | undefined {
  const used = occupancy(level, removed);
  for (const c of ray(level, level.arrows[index])) {
    const hit = used.get(key(level, c));
    if (hit !== undefined) return hit;
  }
  return undefined;
}

export const cellAt = (level: ArrowLevel, removed: boolean[], c: Cell): number | undefined =>
  inside(level, c) ? occupancy(level, removed).get(key(level, c)) : undefined;

/** 能滑的先滑，回傳是否清空 */
export function solvable(level: ArrowLevel): boolean {
  const removed = level.arrows.map(() => false);
  for (let moved = true; moved;) {
    moved = false;
    level.arrows.forEach((_, i) => {
      if (!removed[i] && blocker(level, removed, i) === undefined) removed[i] = moved = true;
    });
  }
  return removed.every(Boolean);
}

export function stats(level: ArrowLevel): { free: number; decoys: number } {
  const removed = level.arrows.map(() => false);
  const used = occupancy(level, removed);
  let free = 0;
  let decoys = 0;
  level.arrows.forEach((arrow, i) => {
    if (blocker(level, removed, i) === undefined) free++;
    else {
      const next = ray(level, arrow)[0];
      if (next && !used.has(key(level, next))) decoys++;
    }
  });
  return { free, decoys };
}

/** 依移除順序的相反方向放置：新箭頭的前方不得有先放的箭頭，因此一定有解 */
export function build(spec: Spec, seed: number): ArrowLevel {
  const rng = makeRng(seed);
  const level: ArrowLevel = { cols: spec.cols, rows: spec.rows, arrows: [] };
  const used = new Set<number>();
  const empty = (c: Cell) => inside(level, c) && !used.has(key(level, c));

  const candidate = (head: Cell, dir: Cell): Arrow | undefined => {
    const arrow: Arrow = { cells: [head], dir };
    const ahead = ray(level, arrow);
    if (!ahead.every(empty)) return undefined;
    const banned = new Set(ahead.map((c) => key(level, c)));
    const free = (c: Cell) => empty(c) && !banned.has(key(level, c)) && !arrow.cells.some((o) => o.x === c.x && o.y === c.y);
    const neck = { x: head.x - dir.x, y: head.y - dir.y };
    if (!free(neck)) return undefined;
    arrow.cells.unshift(neck);
    const length = randInt(rng, 2, spec.maxLen);
    while (arrow.cells.length < length) {
      const tail = arrow.cells[0];
      const options = DIRS.map((d) => ({ x: tail.x + d.x, y: tail.y + d.y })).filter(free);
      if (options.length === 0) break;
      // 優先鑽進角落，避免留下填不滿的零碎空格
      const room = (c: Cell) => DIRS.filter((d) => free({ x: c.x + d.x, y: c.y + d.y })).length;
      const tight = Math.min(...options.map(room));
      arrow.cells.unshift(pick(rng, rng() < 0.7 ? options.filter((c) => room(c) === tight) : options));
    }
    return arrow;
  };

  for (;;) {
    const all: { head: Cell; dir: Cell }[] = [];
    for (let y = 0; y < spec.rows; y++) {
      for (let x = 0; x < spec.cols; x++) {
        if (!empty({ x, y })) continue;
        for (const dir of DIRS) all.push({ head: { x, y }, dir });
      }
    }
    const removed = level.arrows.map(() => false);
    const freeRays = level.arrows
      .map((arrow, i) => (blocker(level, removed, i) === undefined ? ray(level, arrow).map((c) => key(level, c)) : []))
      .filter((r) => r.length > 0);
    // 抽幾個候選，挑最能擋住目前可滑箭頭的
    let best: Arrow | undefined;
    let bestScore = -1;
    for (let found = 0; found < 40 && all.length > 0;) {
      const [option] = all.splice(Math.floor(rng() * all.length), 1);
      const arrow = candidate(option.head, option.dir);
      if (!arrow) continue;
      found++;
      const cells = new Set(arrow.cells.map((c) => key(level, c)));
      // 前方空路越長，之後越容易被別的箭頭擋住
      const score = freeRays.filter((r) => r.some((k) => cells.has(k))).length * 10 + ray(level, arrow).length * 3
        + arrow.cells.length + rng() * 8;
      if (score > bestScore) {
        best = arrow;
        bestScore = score;
      }
    }
    if (!best) return level;
    level.arrows.push(best);
    best.cells.forEach((c) => used.add(key(level, c)));
  }
}

export function qualifies(spec: Spec, level: ArrowLevel): boolean {
  const filled = level.arrows.reduce((n, a) => n + a.cells.length, 0) / (level.cols * level.rows);
  const { free, decoys } = stats(level);
  return filled >= 0.75 && free <= Math.max(1, level.arrows.length * spec.freeRatio) && decoys >= spec.decoys;
}

export function generateLevel(tierId: string, index: number): ArrowLevel {
  const tier = Math.max(0, TIERS.findIndex((t) => t.id === tierId));
  const spec = specOf(tier, index);
  const base = (tier * 100 + index + 1) * 7919;
  let level = build(spec, base);
  for (let i = 1; i < 400 && !qualifies(spec, level); i++) level = build(spec, base + i);
  return level;
}

export const levelQualifies = (tier: number, index: number): boolean =>
  qualifies(specOf(tier, index), generateLevel(TIERS[tier].id, index));
