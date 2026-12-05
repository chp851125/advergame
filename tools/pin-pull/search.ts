/**
 * 搜尋拔針救人關卡。用法（於專案根目錄）：
 *   node tools/pin-pull/run.mjs
 */
import { createRequire } from 'node:module';
import type { LevelDef } from '../../src/games/pin-pull/levels';
import { type MatterLib, Sim } from '../../src/games/pin-pull/sim';
import { makeRng, pick, randInt } from '../../src/core/rng';
import { analyse } from './model';

const require = createRequire(process.cwd() + '/package.json');
const Matter: MatterLib = require('phaser/src/physics/matter-js/CustomMain.js');

export interface Found {
  tier: number;
  def: LevelDef;
  score: number;
  solution: string[];
}

export const RULES = [
  { pins: [4, 5], minPulls: 3, chance: 0.22, sampled: 0.34 },
  { pins: [5, 7], minPulls: 4, chance: 0.1, sampled: 0.2 },
  { pins: [7, 9], minPulls: 5, chance: 0.045, sampled: 0.12 },
];

function randomDef(rng: () => number, tier: number): LevelDef | undefined {
  const shape = pick(rng, ['two', 'wide', 'three', 'three'] as const);
  const merge = shape === 'three' && rng() < 0.5;
  const floor = pick(rng, ['open', 'gate', 'gate', 'houseL', 'houseL', 'houseR', 'houseR', 'houseL', 'houseR'] as const);
  const columns = shape === 'three' ? 3 : 2;
  const depth = Array.from({ length: columns }, () => pick(rng, [1, 1, 2, 2, 3]));
  const floorPins = floor === 'open' ? 0 : floor === 'gate' ? 1 : 2;
  const pins = depth.reduce((a, b) => a + b, 0) + floorPins + (merge ? 1 : 0);
  const rule = RULES[tier];
  if (pins < rule.pins[0] || pins > rule.pins[1]) return undefined;

  const places: string[] = [];
  depth.forEach((d, i) => { for (let k = 0; k < d; k++) places.push(`${i}-${k}`); });
  if (merge) places.push('u');
  if (floor !== 'open') places.push('basin');

  const golds = rng() < (tier === 0 ? 0.2 : 0.4) ? 2 : 1;
  const items: string[] = [];
  for (let i = 0; i < golds; i++) items.push(`g${golds === 1 ? randInt(rng, 16, 20) : randInt(rng, 10, 13)}`);
  const lavas = randInt(rng, 1, tier === 0 ? 2 : 3);
  for (let i = 0; i < lavas; i++) items.push(`l${randInt(rng, 10, 15)}`);
  const waters = randInt(rng, 0, tier === 2 ? 2 : 1);
  for (let i = 0; i < waters; i++) items.push(`w${randInt(rng, 12, 18)}`);
  if (rng() < (tier === 0 ? 0.25 : 0.4)) items.push('M');
  const empties = places.length - items.length;
  if (empties < 0 || empties > (tier === 2 ? 3 : 2)) return undefined;
  while (items.length < places.length) items.push('');
  for (let i = items.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [items[i], items[j]] = [items[j], items[i]];
  }
  const at = new Map(places.map((p, i) => [p, items[i]]));
  const fix = (c: string) => (c && c[0] !== 'M' ? c[0] + Math.min(14, Number(c.slice(1))) : c);
  const def: LevelDef = {
    shape,
    ...(merge ? { merge } : {}),
    ...(rng() < 0.5 ? { mirror: true } : {}),
    floor,
    tanks: depth.map((d, i) => Array.from({ length: d }, (_, k) => at.get(`${i}-${k}`)!)),
  };
  const upper = fix(at.get('u') ?? '');
  const basin = fix(at.get('basin') ?? '');
  if (upper) def.upper = upper;
  if (basin) def.basin = basin;
  // 每根直管至少要有東西
  if (def.tanks.some((t) => t.every((c) => !c))) return undefined;
  return def;
}

/** 照順序拔針；jitter 讓初始位置微幅偏移，用來排除全憑運氣的解 */
function play(def: LevelDef, order: string[], jitter = 0): boolean {
  const sim = new Sim(Matter, def);
  if (jitter) {
    const rng = makeRng(jitter);
    for (const p of sim.pieces) {
      Matter.Body.setPosition(p.body, { x: p.body.position.x + rng() - 0.5, y: p.body.position.y });
    }
  }
  for (const id of order) {
    if (!sim.pull(id)) return false;
    while (sim.status === 'moving') sim.step();
    if (sim.status !== 'idle') break;
  }
  return sim.status === 'win';
}

function verify(def: LevelDef, tier: number, solutions: string[][], seed: number): string[] | undefined {
  const solution = solutions.slice(0, 3).find((s) => [0, 11, 29].every((j) => play(def, s, j)));
  if (!solution) return undefined;
  const ids = new Sim(Matter, def).pins.map((p) => p.id);
  const rng = makeRng(seed);
  const tries = 30;
  let wins = 0;
  for (let t = 0; t < tries; t++) {
    const order = [...ids];
    for (let i = order.length - 1; i > 0; i--) {
      const j = randInt(rng, 0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (play(def, order)) wins++;
    if (wins > RULES[tier].sampled * tries) return undefined;
  }
  return solution;
}

function main(): void {
  const worker = Number(process.argv[2]);
  const deadline = Date.now() + Number(process.argv[3]) * 1000;
  const rng = makeRng(worker * 7919 + 17);
  for (let n = 0; Date.now() < deadline; n++) {
    const tier = (n + worker) % 3;
    const def = randomDef(rng, tier);
    if (!def) continue;
    const info = analyse(def);
    const rule = RULES[tier];
    if (info.minPulls < rule.minPulls || info.chance <= 0 || info.chance > rule.chance) continue;
    const solution = verify(def, tier, info.solutions, n + 1);
    if (!solution) continue;
    const found: Found = { tier, def, score: info.minPulls + info.pins * 0.5 - info.chance * 10, solution };
    process.stdout.write(JSON.stringify(found) + '\n');
  }
}

main();
