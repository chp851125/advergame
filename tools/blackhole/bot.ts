// 自動玩家：避開炸彈走最短路，用來驗證關卡有解
import { FIELD_H, FIELD_W, KINDS, type LevelDef } from '../../src/games/blackhole/layout';
import { type State, createState, levelOf, moveTo, swallowRange } from '../../src/games/blackhole/sim';
import { makeRng } from '../../src/core/rng';

const CELL = 10;
const COLS = FIELD_W / CELL + 1;
const ROWS = FIELD_H / CELL + 1;
const DT = 1 / 60;
/** 自動玩家的移動速度（px/s），限時以它的成績為基準 */
const SPEED = 340;

/** 避開炸彈的最短路；回傳第一個「走到就吞得下想要物件」的路徑 */
function route(s: State, want: (i: number) => boolean, skip: number): { path: number[]; item: number } | undefined {
  const level = levelOf(s.points);
  const blocked = new Uint8Array(COLS * ROWS);
  const goal = new Int16Array(COLS * ROWS).fill(-1);
  s.items.forEach((item, i) => {
    if (!item) return;
    const bomb = item.kind === 'bomb';
    if (!bomb && (KINDS[item.kind].size > level || !want(i))) return;
    const r = swallowRange(item, s.points) + (bomb ? 1 : -2);
    for (let y = Math.max(0, Math.ceil((item.y - r) / CELL)); y <= Math.min(ROWS - 1, (item.y + r) / CELL); y++) {
      for (let x = Math.max(0, Math.ceil((item.x - r) / CELL)); x <= Math.min(COLS - 1, (item.x + r) / CELL); x++) {
        if (Math.hypot(x * CELL - item.x, y * CELL - item.y) > r) continue;
        if (bomb) blocked[y * COLS + x] = 1;
        else goal[y * COLS + x] = i;
      }
    }
  });
  const start = Math.round(s.y / CELL) * COLS + Math.round(s.x / CELL);
  const prev = new Int32Array(COLS * ROWS).fill(-1);
  prev[start] = start;
  const queue = [start];
  let found = 0;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    if (goal[at] >= 0 && !blocked[at] && found++ >= skip) {
      const path: number[] = [];
      for (let p = at; p !== start; p = prev[p]) path.unshift(p);
      return { path, item: goal[at] };
    }
    const x = at % COLS;
    const y = Math.floor(at / COLS);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const n = ny * COLS + nx;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || prev[n] >= 0 || blocked[n]) continue;
      prev[n] = at;
      queue.push(n);
    }
  }
  return undefined;
}

type Pick = (s: State) => ReturnType<typeof route>;

/** 回傳過關秒數；失敗回傳 undefined */
function play(def: LevelDef, choose: Pick): number | undefined {
  const s = createState(def);
  let t = 0;
  while (t < 200) {
    const r = choose(s);
    if (!r) return undefined;
    const level = levelOf(s.points);
    for (const cell of r.path.length ? r.path : [Math.round(s.y / CELL) * COLS + Math.round(s.x / CELL)]) {
      const tx = (cell % COLS) * CELL;
      const ty = Math.floor(cell / COLS) * CELL;
      do {
        const far = Math.hypot(tx - s.x, ty - s.y);
        const k = far > 0 ? Math.min(1, (SPEED * DT) / far) : 0;
        const eaten = moveTo(s, def, s.x + (tx - s.x) * k, s.y + (ty - s.y) * k);
        t += DT;
        if (eaten.some((i) => def.items[i].kind === 'bomb')) return undefined;
        if (s.left === 0) return t;
      } while (Math.hypot(tx - s.x, ty - s.y) > 0.5);
      if (!s.items[r.item] || levelOf(s.points) !== level) break;
    }
  }
  return undefined;
}

/** 直覺玩法：永遠吞最近、吞得下的東西 */
const naive: Pick = (s) => route(s, () => true, 0);

/** 隨機化的規劃玩法：每個種類給固定偏好，偶爾改挑稍遠的 */
function planner(def: LevelDef, seed: number): Pick {
  const rng = makeRng(seed);
  const region = () => Math.floor(rng() * 3);
  const rank = new Map<string, number>();
  const rankOf = (i: number) => {
    const item = def.items[i];
    const key = `${item.kind}:${Math.floor(item.x / 227)}:${Math.floor(item.y / 307)}`;
    if (!rank.has(key)) rank.set(key, def.targets.includes(item.kind) ? region() : 1 + region() * 2);
    return rank.get(key)!;
  };
  return (s) => {
    for (let r = 0; r < 6; r++) {
      const found = route(s, (i) => rankOf(i) <= r, rng() < 0.1 ? 5 : 0) ?? route(s, (i) => rankOf(i) <= r, 0);
      if (found) return found;
    }
    return undefined;
  };
}

export interface Report {
  best?: number;
  rate: number;
  naiveWins: boolean;
}

export function trial(def: LevelDef, from: number, to: number): { wins: number; best: number } {
  let wins = 0;
  let best = Infinity;
  for (let seed = from; seed <= to; seed++) {
    const t = play(def, planner(def, seed * 97));
    if (t === undefined) continue;
    wins++;
    best = Math.min(best, t);
  }
  return { wins, best };
}

export const naiveWins = (def: LevelDef): boolean => play(def, naive) !== undefined;
