// 逐一嘗試 seed，輸出合格關卡（每行一筆 JSON）
import { generate } from '../../src/games/blackhole/generate';
import { HANDMADE } from '../../src/games/blackhole/levels';
import { naiveWins, trial } from './bot';

/** 各難度可接受的隨機玩家成功率 */
const BANDS = [[0.4, 1], [0.15, 0.55], [0.015, 0.3]];
const TRIALS = 200;

const [worker, workers, seconds] = process.argv.slice(2).map(Number);
const emit = (o: object) => process.stdout.write(JSON.stringify(o) + '\n');

if (worker === 0) {
  HANDMADE.forEach((def, i) => {
    const { wins } = trial(def, 1, TRIALS);
    emit({ tier: Math.floor(i / 3), seed: -i - 1, time: def.time, rate: wins / TRIALS, plan: 'hand' });
  });
}
const end = Date.now() + seconds * 1000;
for (let seed = 1 + worker; Date.now() < end; seed += workers) {
  const tier = [0, 2, 1, 2][seed % 4]; // 困難合格率低，分配兩倍時間
  const def = generate(tier, seed);
  const targets = def.items.filter((i) => def.targets.includes(i.kind)).length;
  if (targets < 6 || targets > 45 || naiveWins(def)) continue;
  const [low, high] = BANDS[tier];
  const quick = trial(def, 1, 40);
  if (quick.wins < low * 20 || quick.wins > Math.min(40, high * 48)) continue;
  const rest = trial(def, 41, TRIALS);
  const rate = (quick.wins + rest.wins) / TRIALS;
  if (rate < low || rate > high) continue;
  const best = Math.min(quick.best, rest.best);
  const time = Math.max(25, Math.ceil((best * [4, 3.6, 3.4][tier]) / 5) * 5);
  emit({ tier, seed, time, rate, plan: def.plan, targets: def.targets.join() });
}
