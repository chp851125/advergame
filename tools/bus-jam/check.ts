// 驗證公車載客 90 關皆有解且（教學關以外）直覺玩法會失敗；search 參數重新搜尋 seeds
import { writeFileSync } from 'node:fs';
import { makeRng } from '../../src/core/rng';
import * as bus from '../../src/games/bus-jam/levels';

/** 隨便點（但同色優先）的容許過關率 */
const MAX_LUCK = [0.5, 0.25, 0.12];
const TRIES = 60;

function luck(level: bus.BusLevel): number {
  const rng = makeRng(7);
  let wins = 0;
  for (let i = 0; i < TRIES; i++) wins += bus.greedy(level, rng) ? 1 : 0;
  return wins / TRIES;
}

if (process.argv[2] === 'search') {
  const result = bus.TIERS.map((tier, t) => {
    const seeds: number[] = [];
    const first = t === 0 ? bus.TUTORIAL_COUNT : 0;
    let seed = 1;
    for (let index = first; index < tier.count; index++) {
      const started = Date.now();
      for (;; seed++) {
        if (Date.now() - started > 120000) throw new Error(`${tier.name} ${index + 1} 找不到合格關卡`);
        const level = bus.build(t, index, seed);
        if (!bus.greedy(level) && luck(level) <= MAX_LUCK[t] && bus.solve(level)) break;
      }
      seeds.push(seed++);
    }
    console.log(`${tier.name} 完成，試了 ${seed} 個 seed`);
    return seeds;
  });
  writeFileSync('src/games/bus-jam/seeds.ts', `/** 由 node tools/bus-jam/run.mjs search 產生 */\nexport const SEEDS: number[][] = [\n${result
    .map((s) => `  [${s.join(', ')}],`).join('\n')}\n];\n`);
} else {
  let ok = true;
  bus.TIERS.forEach((tier, t) => {
    for (let i = 0; i < tier.count; i++) {
      const level = bus.generateLevel(tier.id, i);
      const path = bus.solve(level);
      const tutorial = t === 0 && i < bus.TUTORIAL_COUNT;
      const trap = tutorial || (!bus.greedy(level) && luck(level) <= MAX_LUCK[t]);
      ok &&= !!path && trap;
      console.log(`${tier.name} ${i + 1}: ${path ? `可解 ${path.length} 人` : '無解'}　${level.buses.length} 班　亂點過關率 ${Math.round(luck(level) * 100)}%${trap ? '' : '　直覺玩法可過'}`);
    }
  });
  console.log(ok ? '全部合格' : '有關卡不合格');
  process.exit(ok ? 0 : 1);
}
