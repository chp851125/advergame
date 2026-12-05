// 驗證解繩子 90 關皆在步數內有解且（教學關以外）直覺玩法會失敗；search 參數重新搜尋 seeds
import { writeFileSync } from 'node:fs';
import { makeRng } from '../../src/core/rng';
import * as rope from '../../src/games/rope-untangle/levels';

/** 貪心（同分隨機）的容許過關率 */
const MAX_LUCK = [0.5, 0.3, 0.2];
const TRIES = 40;

function luck(level: rope.RopeLevel): number {
  const rng = makeRng(7);
  let wins = 0;
  for (let i = 0; i < TRIES; i++) wins += rope.greedy(level, rng) ? 1 : 0;
  return wins / TRIES;
}

const tutorial = (t: number, i: number) => t === 0 && i < rope.TUTORIAL_COUNT;
const trapped = (t: number, i: number, level: rope.RopeLevel) =>
  tutorial(t, i) || (!rope.greedy(level) && luck(level) <= MAX_LUCK[t]);

if (process.argv[2] === 'search') {
  const result = rope.TIERS.map((tier, t) => {
    const seeds: number[] = [];
    const used = new Set<string>();
    let seed = t * 1000000 + 1;
    for (let index = 0; index < tier.count; index++) {
      const started = Date.now();
      for (;; seed++) {
        if (Date.now() - started > 180000) throw new Error(`${tier.name} ${index + 1} 找不到合格關卡`);
        const level = rope.build(t, index, seed);
        if (level && !used.has(level.ends.join()) && trapped(t, index, level)) {
          used.add(level.ends.join());
          break;
        }
      }
      seeds.push(seed++);
    }
    console.log(`${tier.name} 完成`);
    return seeds;
  });
  writeFileSync('src/games/rope-untangle/seeds.ts', `/** 由 node tools/rope-untangle/run.mjs search 產生 */\nexport const SEEDS: number[][] = [\n${result
    .map((s) => `  [${s.join(', ')}],`).join('\n')}\n];\n`);
} else {
  let ok = true;
  rope.TIERS.forEach((tier, t) => {
    for (let i = 0; i < tier.count; i++) {
      const level = rope.generateLevel(tier.id, i);
      const path = rope.solve(level.holes, level.ends, level.moves, level.pinned);
      const good = !!path && trapped(t, i, level);
      ok &&= good;
      console.log(`${tier.name} ${i + 1}: ${path ? `最少 ${path.length} 步／上限 ${level.moves}` : '無解'}　${level.ends.length / 2} 繩${good ? '' : '　不合格'}`);
    }
  });
  console.log(ok ? '全部合格' : '有關卡不合格');
  process.exit(ok ? 0 : 1);
}
