// 驗證 90 關皆有解，且（教學關以外）直覺玩法會失敗
import { TIERS, cautious, generateLevel, greedy, playOut, randomRate, solve } from '../../src/games/number-tower/levels';

let ok = true;
TIERS.forEach((tier, t) => {
  for (let i = 0; i < tier.count; i++) {
    const started = Date.now();
    const level = generateLevel(tier.id, i);
    const ms = Date.now() - started;
    const best = solve(level);
    const tutorial = t === 0 && i < 3;
    const trap = tutorial || (!playOut(level, greedy) && (t === 0 || !playOut(level, cautious)));
    ok &&= best !== null && trap;
    console.log(`${tier.name} ${i + 1}: ${best === null ? '無解' : `可解 最高 ${best}`}`
      + `　亂選成功率 ${(randomRate(level, 2000, 1) * 100).toFixed(1)}%　${ms}ms${trap ? '' : '　直覺玩法可過'}`);
  }
});
console.log(ok ? '全部合格' : '有關卡不合格');
process.exit(ok ? 0 : 1);
