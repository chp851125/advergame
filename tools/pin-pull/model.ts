/** 拔針救人的抽象流向模型：用來快速評估難度與找出候選解，最後仍以物理模擬驗證 */
import type { LevelDef } from '../../src/games/pin-pull/levels';

interface Bag { g: number; w: number; l: number; r: number; M: number }
interface State { pins: string[]; bags: Record<string, Bag>; got: number }

const empty = (): Bag => ({ g: 0, w: 0, l: 0, r: 0, M: 0 });

function bagOf(content: string): Bag {
  const bag = empty();
  if (content) bag[content[0] as keyof Bag] = content[0] === 'M' ? 1 : Number(content.slice(1));
  return bag;
}

function mix(a: Bag, b: Bag): Bag {
  const out = { g: a.g + b.g, w: a.w + b.w, l: a.l + b.l, r: a.r + b.r, M: a.M + b.M };
  const q = Math.min(out.w, out.l);
  out.w -= q; out.l -= q; out.r += q;
  if (out.l > 0) { out.g = 0; out.M = 0; }
  return out;
}

/** 以未翻轉的座標建模；翻轉關卡最後再對調 m、n */
function initial(def: LevelDef): State {
  const pins: string[] = [];
  const bags: Record<string, Bag> = {};
  def.tanks.forEach((tank, i) => tank.forEach((c, k) => {
    pins.push(`${i}-${k}`);
    bags[`${i}-${k}`] = bagOf(c);
  }));
  if (def.merge) { pins.push('u'); bags.u = bagOf(def.upper ?? ''); }
  if (def.floor === 'gate') pins.push('g');
  if (def.floor === 'houseL' || def.floor === 'houseR') pins.push('m', 'n');
  bags.basin = bagOf(def.basin ?? '');
  return { pins, bags, got: 0 };
}

type Result = State | 'win' | 'lose';

function pull(def: LevelDef, state: State, id: string, need: number): Result {
  const pins = state.pins.filter((p) => p !== id);
  const bags = { ...state.bags };
  let got = state.got;
  const has = (p: string) => pins.includes(p);
  const split = def.floor === 'houseL' || def.floor === 'houseR';
  let from: string;
  let tank = -1;
  let level = 0;
  if (id === 'm' || id === 'n' || id === 'g') from = 'basin';
  else if (id === 'u') from = 'u';
  else { from = id; [tank, level] = id.split('-').map(Number); }
  const bag = bags[from];
  bags[from] = empty();
  if (bag.g + bag.w + bag.l + bag.r + bag.M > 0) {
    let dest = '';
    for (let k = level - 1; tank >= 0 && k >= 0 && !dest; k--) if (has(`${tank}-${k}`)) dest = `${tank}-${k}`;
    if (!dest && def.merge && has('u') && tank >= 0 && tank < 2) dest = 'u';
    if (!dest && (has('g') || (split && has('m') && has('n')))) dest = 'basin';
    if (dest) bags[dest] = mix(bags[dest], bag);
    else {
      let house = true;
      if (split) {
        if (!has('m') && !has('n')) return 'lose'; // 兩邊都開會分流，結果不可靠
        const side = has('n') ? 'houseL' : 'houseR';
        house = side === def.floor;
      }
      if (house) {
        if (bag.l > 0 || bag.M > 0) return 'lose';
        got += bag.g;
      }
    }
  }
  if (got >= need) return 'win';
  const left = Object.values(bags).reduce((s, b) => s + b.g, 0);
  if (got + left < need || pins.length === 0) return 'lose';
  return { pins, bags, got };
}

export interface Analysis {
  pins: number;
  /** 隨機順序拔針的過關機率 */
  chance: number;
  minPulls: number;
  /** 由短到長的若干組解 */
  solutions: string[][];
}

export function analyse(def: LevelDef): Analysis {
  const start = initial(def);
  const total = Object.values(start.bags).reduce((s, b) => s + b.g, 0);
  const need = Math.ceil(total * 0.7);
  const memo = new Map<string, { chance: number; paths: string[][] }>();
  const solve = (state: State): { chance: number; paths: string[][] } => {
    const key = JSON.stringify(state);
    const hit = memo.get(key);
    if (hit) return hit;
    let chance = 0;
    const paths: string[][] = [];
    for (const id of state.pins) {
      const next = pull(def, state, id, need);
      if (next === 'win') { chance += 1; paths.push([id]); }
      else if (next !== 'lose') {
        const sub = solve(next);
        chance += sub.chance;
        for (const p of sub.paths.slice(0, 3)) paths.push([id, ...p]);
      }
    }
    paths.sort((a, b) => a.length - b.length);
    const result = { chance: chance / state.pins.length, paths: paths.slice(0, 8) };
    memo.set(key, result);
    return result;
  };
  const { chance, paths } = solve(start);
  const swap = (id: string) => (!def.mirror ? id : id === 'm' ? 'n' : id === 'n' ? 'm' : id);
  return {
    pins: start.pins.length,
    chance,
    minPulls: paths[0]?.length ?? 0,
    solutions: paths.map((p) => p.map(swap)),
  };
}
