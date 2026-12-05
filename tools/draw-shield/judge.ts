import { createRequire } from 'node:module';
import type { LevelDef, Point } from '../../src/games/draw-shield/levels';
import { DOG_R, type MatterLib, Pen, Sim } from '../../src/games/draw-shield/sim';

const require = createRequire(process.cwd() + '/package.json');
const Matter: MatterLib = require('phaser/src/physics/matter-js/CustomMain.js');

/** 模擬玩家照著這些轉折點畫；畫不出來（被擋住或墨水不足）回傳 undefined */
export function trace(def: LevelDef, path: Point[]): Point[] | undefined {
  const pen = new Pen(def);
  pen.extend(...path[0]);
  if (!pen.points.length) return undefined;
  for (const p of path.slice(1)) {
    pen.extend(...p);
    const end = pen.points[pen.points.length - 1];
    if (Math.hypot(end[0] - p[0], end[1] - p[1]) > 7) return undefined;
  }
  return pen.points;
}

export function play(def: LevelDef, stroke: Point[]): Sim {
  const sim = new Sim(Matter, def, stroke);
  while (sim.status === 'run') sim.step();
  return sim;
}

/** 手畫不會完全精準：整條線稍微偏移仍要能過關 */
const JITTER: Point[] = [[0, 0], [5, -5], [-5, -3], [0, -9]];

export function solves(def: LevelDef, solution: Point[]): boolean {
  return JITTER.every(([dx, dy]) => {
    const stroke = trace(def, solution.map(([x, y]) => [x + dx, y + dy]));
    return !!stroke && play(def, stroke).status === 'win';
  });
}

/** 直覺解法：在每隻狗狗頭上畫一小段橫線（兩隻就畫一條蓋過去） */
export function naiveWins(def: LevelDef): boolean {
  const xs = def.dogs.map((d) => d[0]);
  const y = Math.min(...def.dogs.map((d) => d[1])) - DOG_R - 26;
  const stroke = trace(def, [[Math.max(10, Math.min(...xs) - 60), y], [Math.min(710, Math.max(...xs) + 60), y]]);
  return !!stroke && play(def, stroke).status === 'win';
}

/** 什麼都不擋（遠處的一小段線）也能活就太簡單 */
export function idleWins(def: LevelDef): boolean {
  const x = def.dogs[0][0] < 360 ? 640 : 30;
  for (let y = 240; y < 700; y += 40) {
    const stroke = trace(def, [[x, y], [x + 50, y]]);
    if (stroke) return play(def, stroke).status === 'win';
  }
  return false;
}
