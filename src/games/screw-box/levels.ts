/** 螺絲收納盒：關卡產生、規則與解法搜尋（不依賴 Phaser） */
import { type Pt, type Seg, distToPlate, hangAngle, pathPoints, randomShape, rotateSegs } from '../../core/plate';
import { makeRng, randInt } from '../../core/rng';
import { SEEDS } from './seeds';

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x4cc38a },
  { id: 'normal', name: '中等', count: 30, color: 0xff9f1c },
  { id: 'hard', name: '困難', count: 30, color: 0xef476f },
];

export const BOX_SIZE = 3;
export const ACTIVE_BOXES = 2;
export const PLATE_HALF = 29;
export const SCREW_R = 22;
const COVER = PLATE_HALF + 8;

const COLS = 7;
const ROWS = 9;
const CELL = 84;
const LEFT = 360 - ((COLS - 1) * CELL) / 2;
const TOP = 500;

export const gridPoint = (x: number, y: number): Pt => ({ x: LEFT + x * CELL, y: TOP + y * CELL });

export interface Screw extends Pt {
  plate: number;
  color: number;
}

export interface BoxLevel {
  /** 索引即層次，越大越上層 */
  plates: { segs: Seg[]; screws: number[] }[];
  screws: Screw[];
  /** 收納盒依序出現的顏色 */
  queue: number[];
  /** 暫存格數 */
  cap: number;
}

export interface Box {
  index: number;
  color: number;
  fill: number;
}

export interface State {
  removed: boolean[];
  /** 依畫面位置排列；用完佇列後為 undefined */
  boxes: (Box | undefined)[];
  next: number;
  buffer: number[];
}

export interface Move {
  /** 螺絲去處：收納盒索引，暫存則為 undefined */
  box?: number;
  /** 暫存格自動收進盒子的螺絲顏色與盒子索引 */
  drained: { color: number; box: number }[];
}

function openBox(level: BoxLevel, index: number): Box | undefined {
  return index < level.queue.length ? { index, color: level.queue[index], fill: 0 } : undefined;
}

export function initialState(level: BoxLevel): State {
  return {
    removed: level.screws.map(() => false),
    boxes: Array.from({ length: ACTIVE_BOXES }, (_, i) => openBox(level, i)),
    next: ACTIVE_BOXES,
    buffer: [],
  };
}

export function cloneState(s: State): State {
  return { removed: [...s.removed], boxes: s.boxes.map((b) => b && { ...b }), next: s.next, buffer: [...s.buffer] };
}

export const remaining = (level: BoxLevel, removed: boolean[], plate: number): number[] =>
  level.plates[plate].screws.filter((i) => !removed[i]);

/** 木板目前的轉角與支點；還有兩顆以上螺絲時不轉 */
export function pose(level: BoxLevel, removed: boolean[], plate: number): { pivot: Pt; angle: number } {
  const left = remaining(level, removed, plate);
  if (left.length !== 1) return { pivot: { x: 0, y: 0 }, angle: 0 };
  const pivot = level.screws[left[0]];
  return { pivot, angle: hangAngle(level.plates[plate].segs, pivot) };
}

/** 沒有被上層木板蓋住的螺絲 */
export function accessible(level: BoxLevel, removed: boolean[]): number[] {
  const shapes = level.plates.map((p, i) => {
    if (remaining(level, removed, i).length === 0) return undefined;
    const { pivot, angle } = pose(level, removed, i);
    return angle === 0 ? p.segs : rotateSegs(p.segs, pivot, angle);
  });
  return level.screws
    .map((_, i) => i)
    .filter((i) => {
      if (removed[i]) return false;
      const screw = level.screws[i];
      for (let q = screw.plate + 1; q < shapes.length; q++) {
        const segs = shapes[q];
        if (segs && distToPlate(screw, segs) < COVER) return false;
      }
      return true;
    });
}

/** 各盒中可收指定顏色且最早出現者 */
function boxFor(state: State, color: number): number {
  let best = -1;
  state.boxes.forEach((box, slot) => {
    if (box && box.color === color && (best < 0 || box.index < state.boxes[best]!.index)) best = slot;
  });
  return best;
}

export const canTake = (level: BoxLevel, state: State, screw: number): boolean =>
  boxFor(state, level.screws[screw].color) >= 0 || state.buffer.length < level.cap;

function fillBox(level: BoxLevel, state: State, slot: number): void {
  const box = state.boxes[slot]!;
  if (++box.fill === BOX_SIZE) state.boxes[slot] = openBox(level, state.next++);
}

/** 拆下一顆可拆的螺絲；呼叫前須確認 canTake */
export function take(level: BoxLevel, state: State, screw: number): Move {
  state.removed[screw] = true;
  const color = level.screws[screw].color;
  const slot = boxFor(state, color);
  const move: Move = { drained: [] };
  if (slot < 0) {
    state.buffer.push(color);
    return move;
  }
  move.box = state.boxes[slot]!.index;
  fillBox(level, state, slot);
  for (let i = 0; i < state.buffer.length; ) {
    const to = boxFor(state, state.buffer[i]);
    if (to < 0) {
      i++;
      continue;
    }
    move.drained.push({ color: state.buffer[i], box: state.boxes[to]!.index });
    state.buffer.splice(i, 1);
    fillBox(level, state, to);
    i = 0;
  }
  return move;
}

export const isWon = (state: State): boolean => state.removed.every(Boolean);

export const isStuck = (level: BoxLevel, state: State): boolean =>
  !isWon(state) && !accessible(level, state.removed).some((i) => canTake(level, state, i));

/** 深度優先找解；超過節點上限回傳 undefined */
export function solve(level: BoxLevel, limit = 40000): number[] | undefined {
  const dead = new Set<string>();
  const path: number[] = [];
  let nodes = 0;
  const search = (state: State): boolean => {
    if (isWon(state)) return true;
    const key = state.removed.map((r) => (r ? 1 : 0)).join('');
    if (dead.has(key) || ++nodes > limit) return false;
    const matches = (i: number) => (boxFor(state, level.screws[i].color) >= 0 ? 1 : 0);
    const moves = accessible(level, state.removed)
      .filter((i) => canTake(level, state, i))
      .sort((a, b) => matches(b) - matches(a) || level.screws[b].plate - level.screws[a].plate);
    for (const i of moves) {
      const next = cloneState(state);
      take(level, next, i);
      path.push(i);
      if (search(next)) return true;
      path.pop();
    }
    dead.add(key);
    return false;
  };
  return search(initialState(level)) ? path : undefined;
}

/** 直覺玩法：能收進盒子就收，否則拆最上層的；rng 用來打破平手 */
export function greedy(level: BoxLevel, rng?: () => number): boolean {
  const state = initialState(level);
  while (!isWon(state)) {
    const open = accessible(level, state.removed).filter((i) => canTake(level, state, i));
    if (open.length === 0) return false;
    const matched = open.filter((i) => boxFor(state, level.screws[i].color) >= 0);
    const pool = matched.length > 0 ? matched : open;
    const choice = rng ? pool[randInt(rng, 0, pool.length - 1)]
      : pool.reduce((a, b) => (level.screws[b].plate > level.screws[a].plate ? b : a));
    take(level, state, choice);
  }
  return true;
}

// 以下參數改動後需重新搜尋 seeds
const PARAMS = [
  { screws: [15, 18], colors: 4, cap: 5, ahead: 3, bend: 20 },
  { screws: [24, 30], colors: 5, cap: 5, ahead: 4, bend: 30 },
  { screws: [33, 39], colors: 6, cap: 5, ahead: 5, bend: 35 },
];

export function build(tier: number, seed: number): BoxLevel {
  const p = PARAMS[tier];
  const rng = makeRng(seed * 2654435761 + tier);
  const int = (min: number, max: number) => randInt(rng, min, max);
  const total = randInt(rng, p.screws[0] / 3, p.screws[1] / 3) * 3;

  const level: BoxLevel = { plates: [], screws: [], queue: [], cap: p.cap };
  const used = new Set<string>();
  for (let tries = 0; level.screws.length < total && tries < 600; tries++) {
    const path = randomShape(int, COLS, ROWS, 4, p.bend);
    const free = pathPoints(path).filter(([x, y]) => !used.has(`${x},${y}`));
    const want = Math.min(int(2, 3), free.length, total - level.screws.length);
    if (want === 0 || (want === 1 && total - level.screws.length > 1)) continue;
    const plate = { segs: [] as Seg[], screws: [] as number[] };
    for (let i = 1; i < path.length; i++) plate.segs.push([gridPoint(...path[i - 1]), gridPoint(...path[i])]);
    for (let n = 0; n < want; n++) {
      // 先挑兩端，木板看起來才像釘牢
      const at = n < 2 ? (n === 0 ? 0 : free.length - 1) : int(0, free.length - 1);
      const [x, y] = free.splice(at, 1)[0];
      used.add(`${x},${y}`);
      plate.screws.push(level.screws.length);
      level.screws.push({ ...gridPoint(x, y), plate: level.plates.length, color: 0 });
    }
    level.plates.push(plate);
  }
  paint(level, p.colors, p.ahead, rng);
  return level;
}

/** 先決定一組拆法，再依拆法分配顏色，保證暫存格夠用 */
function paint(level: BoxLevel, colors: number, ahead: number, rng: () => number): void {
  const removed = level.screws.map(() => false);
  const order: number[] = [];
  while (order.length < level.screws.length) {
    const open = accessible(level, removed);
    const next = open[randInt(rng, 0, open.length - 1)];
    removed[next] = true;
    order.push(next);
  }
  const boxes = level.screws.length / BOX_SIZE;
  let bag: number[] = [];
  while (level.queue.length < boxes) {
    if (bag.length === 0) bag = Array.from({ length: colors }, (_, i) => i);
    level.queue.push(bag.splice(randInt(rng, 0, bag.length - 1), 1)[0]);
  }
  const fill = level.queue.map(() => 0);
  const active = [0, 1];
  let next = ACTIVE_BOXES;
  let buffered = 0;
  for (const screw of order) {
    const open = active.filter((b) => b < boxes && fill[b] < BOX_SIZE);
    const later: number[] = [];
    for (let b = next; b < Math.min(boxes, next + ahead); b++) if (fill[b] < BOX_SIZE) later.push(b);
    const useLater = later.length > 0 && (open.length === 0 || (buffered < level.cap && rng() < 0.65));
    const pool = useLater ? later : open;
    const box = pool[randInt(rng, 0, pool.length - 1)];
    level.screws[screw].color = level.queue[box];
    fill[box]++;
    if (useLater) buffered++;
    for (let slot = 0; slot < ACTIVE_BOXES; ) {
      const b = active[slot];
      if (b < boxes && fill[b] === BOX_SIZE && next <= boxes) {
        // 遞補下一個盒子，先前暫存的螺絲跟著收走
        active[slot] = next;
        if (next < boxes) buffered -= fill[next];
        next++;
        slot = 0;
      } else slot++;
    }
  }
}

/** 教學關：每塊木板由下層到上層列出，格點與螺絲顏色 */
const TUTORIALS: { plates: { path: [number, number][]; screws: [number, number, number][] }[]; queue: number[]; cap: number }[] = [
  {
    plates: [
      { path: [[1, 2], [5, 2]], screws: [[1, 2, 0], [3, 2, 0], [5, 2, 0]] },
      { path: [[1, 5], [5, 5]], screws: [[1, 5, 1], [3, 5, 1], [5, 5, 1]] },
    ],
    queue: [0, 1],
    cap: 5,
  },
  {
    plates: [
      { path: [[1, 4], [5, 4]], screws: [[1, 4, 1], [3, 4, 1], [5, 4, 1]] },
      { path: [[3, 2], [3, 6]], screws: [[3, 2, 0], [3, 3, 0], [3, 6, 0]] },
    ],
    queue: [1, 0],
    cap: 5,
  },
  {
    plates: [
      { path: [[1, 3], [5, 3]], screws: [[1, 3, 2], [3, 3, 0], [5, 3, 2]] },
      { path: [[1, 6], [5, 6]], screws: [[1, 6, 2], [3, 6, 1], [5, 6, 1]] },
      { path: [[3, 1], [3, 7]], screws: [[3, 1, 0], [3, 4, 0], [3, 7, 1]] },
    ],
    queue: [0, 1, 2],
    cap: 5,
  },
];

function tutorial(index: number): BoxLevel {
  const def = TUTORIALS[index];
  const level: BoxLevel = { plates: [], screws: [], queue: def.queue, cap: def.cap };
  def.plates.forEach((plate, p) => {
    const segs: Seg[] = [[gridPoint(...plate.path[0]), gridPoint(...plate.path[1])]];
    const screws = plate.screws.map(([x, y, color]) => level.screws.push({ ...gridPoint(x, y), plate: p, color }) - 1);
    level.plates.push({ segs, screws });
  });
  return level;
}

export const TUTORIAL_COUNT = TUTORIALS.length;

export function generateLevel(groupId: string, index: number): BoxLevel {
  const tier = Math.max(0, TIERS.findIndex((t) => t.id === groupId));
  if (tier === 0 && index < TUTORIAL_COUNT) return tutorial(index);
  return build(tier, SEEDS[tier][tier === 0 ? index - TUTORIAL_COUNT : index]);
}
