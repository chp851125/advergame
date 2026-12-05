import { makeRng, pick, randInt } from '../../core/rng';

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x4cc38a },
  { id: 'normal', name: '中等', count: 30, color: 0xff9f1c },
  { id: 'hard', name: '困難', count: 30, color: 0xef476f },
];

export type Kind = 'monster' | 'add' | 'mul' | 'sub' | 'div';

export interface Room {
  kind: Kind;
  v: number;
  boss?: boolean;
}

export interface TowerLevel {
  power: number;
  /** 依序攻打；每座塔清空才能前往下一座。房間陣列由下往上 */
  towers: Room[][];
}

/** 進房後的戰力；null 代表勇者倒下（怪物與扣血陷阱要「大於」才撐得住） */
export function apply(power: number, room: Room): number | null {
  switch (room.kind) {
    case 'monster':
      return power > room.v ? power + room.v : null;
    case 'add':
      return power + room.v;
    case 'mul':
      return power * room.v;
    case 'sub':
      return power > room.v ? power - room.v : null;
    case 'div':
      return power >= room.v ? Math.floor(power / room.v) : null;
  }
}

/** 清空整座塔後的最高戰力；無法清空回傳 null。所有房間對戰力都是單調的，保留各狀態最大值即可 */
export function solveTower(power: number, rooms: readonly Room[]): number | null {
  const best = Array<number>(1 << rooms.length).fill(-1);
  best[0] = power;
  for (let mask = 0; mask < best.length; mask++) {
    if (best[mask] < 0) continue;
    rooms.forEach((room, i) => {
      if (mask & (1 << i)) return;
      const next = apply(best[mask], room);
      if (next !== null) best[mask | (1 << i)] = Math.max(best[mask | (1 << i)], next);
    });
  }
  const end = best[best.length - 1];
  return end < 0 ? null : end;
}

export function solve(level: TowerLevel): number | null {
  let power: number | null = level.power;
  for (const rooms of level.towers) {
    if (power === null) break;
    power = solveTower(power, rooms);
  }
  return power;
}

type Choose = (safe: Room[]) => Room;

/** 依 choose 一路挑打得贏的房間，回傳是否通關 */
export function playOut(level: TowerLevel, choose: Choose): boolean {
  let power = level.power;
  for (const rooms of level.towers) {
    const left = [...rooms];
    while (left.length > 0) {
      const safe = left.filter((r) => apply(power, r) !== null);
      if (safe.length === 0) return false;
      const room = choose(safe);
      power = apply(power, room)!;
      left.splice(left.indexOf(room), 1);
    }
  }
  return true;
}

const byRank = (rank: (r: Room) => number): Choose => (safe) => safe.reduce((a, b) => (rank(b) < rank(a) ? b : a));

/** 直覺玩法一：寶物先拿、挑最大的怪打、陷阱留到最後 */
export const greedy = byRank((r) =>
  ({ mul: 0, add: 1e9, monster: 2e9 - r.v, sub: 3e9, div: 4e9 })[r.kind]);

/** 直覺玩法二：由弱打到強、打不動才喝倍數藥水、陷阱留到最後 */
export const cautious = byRank((r) =>
  ({ add: 0, monster: 1e8 + r.v, mul: 1e9 - r.v, sub: 2e9, div: 3e9 })[r.kind]);

/** 只避開當下會死的房間、其餘亂選的通關比例 */
export function randomRate(level: TowerLevel, runs: number, seed: number): number {
  const rng = makeRng(seed);
  let wins = 0;
  for (let i = 0; i < runs; i++) if (playOut(level, (safe) => pick(rng, safe))) wins++;
  return wins / runs;
}

const m = (v: number, boss?: boolean): Room => ({ kind: 'monster', v, boss });

/** 簡單前 3 關為手工教學 */
const TUTORIAL: TowerLevel[] = [
  { power: 10, towers: [[m(8), m(15), m(30)], [m(55), { kind: 'add', v: 20 }, m(90, true)]] },
  { power: 10, towers: [[{ kind: 'mul', v: 3 }, m(9), m(18)], [m(100, true)]] },
  { power: 20, towers: [[{ kind: 'div', v: 2 }, m(8), m(15), m(25)], [m(50, true)]] },
];

interface Spec {
  towers: number;
  rooms: number;
  /** 下一座塔入口與魔王比最佳戰力弱多少；越小越不容許浪費 */
  slack: number;
  adds: [number, number];
  muls: [number, number];
  traps: [number, number];
  /** 亂選的通關比例上限 */
  maxRate: number;
}

// 以下參數只能依 (難度, index) 計算，不得依關卡總數，否則加關卡會改掉舊關卡
function spec(tier: number, i: number): Spec {
  const stage = Math.min(Math.floor(i / 10), 2);
  const t = Math.min(i / 29, 1);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  if (tier === 0) {
    return { towers: stage < 1 ? 2 : 3, rooms: stage < 2 ? 4 : 5, slack: lerp(0.35, 0.2),
      adds: [0, 1], muls: [1, 1], traps: [stage < 1 ? 0 : 1, 1], maxRate: lerp(0.6, 0.35) };
  }
  if (tier === 1) {
    return { towers: stage < 2 ? 3 : 4, rooms: stage < 1 ? 5 : 6, slack: lerp(0.15, 0.08),
      adds: [0, 1], muls: [1, 1], traps: [1, 2], maxRate: lerp(0.2, 0.08) };
  }
  return { towers: stage < 1 ? 3 : 4, rooms: stage < 2 ? 6 : 7, slack: lerp(0.07, 0.03),
    adds: [1, 1], muls: [1, 2], traps: [2, 2], maxRate: lerp(0.07, 0.025) };
}

function shuffle<T>(rng: () => number, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** 先排出一條可行順序（扣血在倍數之後、折半趁早），再沿著順序配數值 */
function plan(rng: () => number, s: Spec, gated: boolean): Kind[] {
  const muls = randInt(rng, ...s.muls);
  const traps = randInt(rng, ...s.traps);
  const adds = randInt(rng, ...s.adds);
  const div = traps > 0 && (traps > 1 || rng() < 0.7);
  const subs = traps - (div ? 1 : 0);
  const monsters = Math.max(2, s.rooms - muls - traps - adds);
  const order = shuffle<Kind>(rng, [...Array<Kind>(monsters - 1).fill('monster'), ...Array<Kind>(adds).fill('add')]);
  order.unshift('monster');
  for (let i = 0; i < muls; i++) order.splice(randInt(rng, 1, order.length - 1), 0, 'mul');
  for (let i = 0; i < subs; i++) order.splice(randInt(rng, order.indexOf('mul') + 1, order.length), 0, 'sub');
  if (div) order.splice(gated ? 1 : 0, 0, 'div');
  return order;
}

function candidate(rng: () => number, s: Spec): TowerLevel {
  const start = randInt(rng, 10, 20);
  const towers: Room[][] = [];
  let entry = start;
  for (let t = 0; t < s.towers; t++) {
    const order = plan(rng, s, t > 0);
    let p = entry;
    const between = (lo: number, hi: number) => Math.max(1, Math.min(p - 1, Math.floor(p * (lo + rng() * (hi - lo)))));
    let gate = t > 0;
    const rooms = order.map((kind): Room => {
      let v: number;
      if (kind === 'monster') {
        v = gate ? between(1 - s.slack, 1 - s.slack) : between(0.35, 0.95);
        gate = false;
      } else if (kind === 'add') v = between(0.2, 0.5);
      else if (kind === 'sub') v = between(0.3, 0.6);
      else if (kind === 'mul') v = rng() < 0.65 ? 2 : 3;
      else v = 2;
      const room = { kind, v };
      p = apply(p, room) ?? p;
      return room;
    });
    if (t === s.towers - 1) {
      const rest = solveTower(entry, rooms) ?? p;
      const boss = m(Math.max(1, Math.min(rest - 1, Math.floor(rest * (1 - s.slack)))), true);
      towers.push([...shuffle(rng, rooms), boss]);
    } else {
      towers.push(shuffle(rng, rooms));
    }
    entry = solveTower(entry, rooms) ?? p;
  }
  return { power: start, towers };
}

const ATTEMPTS = 600;
const RUNS = 200;

function build(tier: number, index: number): TowerLevel {
  if (tier === 0 && index < TUTORIAL.length) return TUTORIAL[index];
  const s = spec(tier, index);
  const seed = tier * 100003 + index * 7919 + 53;
  const rng = makeRng(seed);
  // 取第一個夠難的候選；找不到就用亂選最不容易過的那個
  let fallback: TowerLevel | undefined;
  let lowest = Infinity;
  for (let i = 0; i < ATTEMPTS || !fallback; i++) {
    const level = candidate(rng, s);
    if (solve(level) === null || playOut(level, greedy) || (tier > 0 && playOut(level, cautious))) continue;
    const rate = randomRate(level, RUNS, seed);
    if (rate <= s.maxRate) return level;
    if (rate < lowest) {
      lowest = rate;
      fallback = level;
    }
  }
  return fallback;
}

const cache = new Map<string, TowerLevel>();

export function generateLevel(groupId: string, index: number): TowerLevel {
  const key = `${groupId}:${index}`;
  let level = cache.get(key);
  if (!level) {
    level = build(Math.max(0, TIERS.findIndex((t) => t.id === groupId)), index);
    cache.set(key, level);
  }
  return level;
}
