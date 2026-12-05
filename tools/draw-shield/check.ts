/** 驗證 90 關：解線可過關、直覺解法會失敗（前兩個教學關除外） */
import { readFileSync } from 'node:fs';
import { LEVELS, TIERS, type Point } from '../../src/games/draw-shield/levels';
import { idleWins, naiveWins, solves } from './judge';

const solutions: Point[][] = JSON.parse(readFileSync('tools/draw-shield/solutions.json', 'utf8'));
let bad = LEVELS.length === TIERS.reduce((n, t) => n + t.count, 0) ? 0 : 1;
LEVELS.forEach((def, i) => {
  const problems = [
    !solves(def, solutions[i]) && '解線失敗',
    idleWins(def) && '不擋也能過',
    i > 1 && naiveWins(def) && '直覺解法可過',
  ].filter(Boolean);
  if (problems.length) {
    bad++;
    console.log(i, def.kind, problems.join('、'));
  }
});
console.log(`${LEVELS.length} 關，問題 ${bad}`);
process.exit(bad ? 1 : 0);
