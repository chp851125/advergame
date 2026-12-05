// 驗證 90 關皆有解，且（教學關以外）「看到什麼吞什麼」會失敗
import { TIERS, levelAt } from '../../src/games/blackhole/levels';
import { naiveWins, trial } from './bot';

let ok = true;
TIERS.forEach((tier, t) => {
  for (let i = 0; i < tier.count; i++) {
    const def = levelAt(t, i);
    const { wins, best } = trial(def, 1, 200);
    const solvable = wins > 0 && best * 1.4 <= def.time;
    const trap = (t === 0 && i < 2) || !naiveWins(def);
    ok &&= solvable;
    console.log(`${tier.name} ${i + 1}: ${solvable ? '可解' : '不合格'} 最佳 ${best.toFixed(1)}s / 限時 ${def.time}s`
      + `　成功率 ${(wins / 2).toFixed(1)}%${trap ? '' : '　直覺玩法可過'}`);
  }
});
console.log(ok ? '全部有解' : '有關卡不合格');
process.exit(ok ? 0 : 1);
