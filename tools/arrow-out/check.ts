// 驗證箭頭解謎 90 關皆有解且符合難度條件
import { TIERS, generateLevel, levelQualifies, solvable, stats } from '../../src/games/arrow-out/levels';

let ok = true;
TIERS.forEach((tier, t) => {
  for (let i = 0; i < tier.count; i++) {
    const level = generateLevel(tier.id, i);
    const { free, decoys } = stats(level);
    const good = solvable(level) && levelQualifies(t, i);
    ok &&= good;
    console.log(`${tier.name} ${i + 1}: ${level.cols}x${level.rows} 箭頭 ${level.arrows.length}　可滑 ${free}　假空路 ${decoys}${good ? '' : '　不合格'}`);
  }
});
console.log(ok ? '全部合格' : '有關卡不合格');
process.exit(ok ? 0 : 1);
