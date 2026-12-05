// 驗證兩款螺絲遊戲各 90 關皆有解且（教學關以外）直覺玩法會失敗；search 參數重新搜尋 seeds
import { writeFileSync } from 'node:fs';
import { makeRng } from '../../src/core/rng';
import * as box from '../../src/games/screw-box/levels';
import * as move from '../../src/games/screw-puzzle/levels';

/** 回傳難度分數；不合格回傳 undefined */
function rateBox(tier: number, level: box.BoxLevel): number | undefined {
  if (level.screws.length % box.BOX_SIZE !== 0 || box.greedy(level)) return undefined;
  const rng = makeRng(7);
  let wins = 0;
  for (let i = 0; i < 60; i++) wins += box.greedy(level, rng) ? 1 : 0;
  if (wins / 60 > [0.6, 0.35, 0.2][tier]) return undefined;
  if (!box.solve(level)) return undefined;
  return level.screws.length * 100 - wins;
}

/** 最短步數範圍 */
const DEPTH = [[3, 6], [6, 10], [8, 30]];

function rateMove(tier: number, level: move.PuzzleLevel): number | undefined {
  if (level.screws.length < 4 || move.greedy(level)) return undefined;
  const path = move.solve(level);
  if (!path || path.length < DEPTH[tier][0] || path.length > DEPTH[tier][1]) return undefined;
  return path.length * 100 + level.plates.length * 10 + level.screws.length;
}

function search<L>(name: string, file: string, tutorials: number,
  build: (tier: number, seed: number) => L, rate: (tier: number, level: L) => number | undefined): void {
  const result = [0, 1, 2].map((tier) => {
    const need = tier === 0 ? 30 - tutorials : 30;
    const found: { seed: number; score: number }[] = [];
    const started = Date.now();
    let seed = 1;
    for (; found.length < need && Date.now() - started < 600000; seed++) {
      const score = rate(tier, build(tier, seed));
      if (score !== undefined) found.push({ seed, score });
    }
    console.log(`${name} 難度 ${tier}: ${found.length}/${need}，試了 ${seed} 個 seed，${Date.now() - started}ms`,
      found.map((f) => f.score).sort((a, b) => a - b).join(' '));
    if (found.length < need) process.exit(1);
    return found.sort((a, b) => a.score - b.score).map((f) => f.seed);
  });
  writeFileSync(file, `/** 由 node tools/screw/run.mjs search 產生，依難度遞增 */\nexport const SEEDS: number[][] = [\n${result
    .map((s) => `  [${s.join(', ')}],`).join('\n')}\n];\n`);
}

if (process.argv[2] === 'search') {
  const only = process.argv[3];
  if (only !== 'move') search('收納盒', 'src/games/screw-box/seeds.ts', box.TUTORIAL_COUNT, box.build, rateBox);
  if (only !== 'box') search('移洞', 'src/games/screw-puzzle/seeds.ts', move.TUTORIAL_COUNT, move.build, rateMove);
} else {
  let ok = true;
  box.TIERS.forEach((tier, t) => {
    for (let i = 0; i < tier.count; i++) {
      const level = box.generateLevel(tier.id, i);
      const path = box.solve(level);
      const trap = (t === 0 && i < box.TUTORIAL_COUNT) || !box.greedy(level);
      ok &&= !!path && trap;
      console.log(`收納盒 ${tier.name} ${i + 1}: ${path ? `可解 ${level.screws.length} 顆` : '無解'}${trap ? '' : '　直覺玩法可過'}`);
    }
  });
  move.TIERS.forEach((tier, t) => {
    for (let i = 0; i < tier.count; i++) {
      const level = move.generateLevel(tier.id, i);
      const path = move.solve(level);
      const trap = (t === 0 && i < move.TUTORIAL_COUNT) || !move.greedy(level);
      ok &&= !!path && trap;
      console.log(`移洞 ${tier.name} ${i + 1}: ${path ? `最少 ${path.length} 步` : '無解'}　${level.plates.length} 板${trap ? '' : '　直覺玩法可過'}`);
    }
  });
  console.log(ok ? '全部合格' : '有關卡不合格');
  process.exit(ok ? 0 : 1);
}
