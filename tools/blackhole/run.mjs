// 用法：node tools/blackhole/run.mjs            驗證現有 90 關
//       node tools/blackhole/run.mjs search 秒數  重新搜尋並寫入 seeds.ts
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const search = process.argv[2] === 'search';
const out = join(tmpdir(), 'blackhole-tool.cjs');
await build({ entryPoints: [`tools/blackhole/${search ? 'search' : 'check'}.ts`], bundle: true, platform: 'node', format: 'cjs', outfile: out });
if (!search) process.exit(spawnSync(process.execPath, [out], { stdio: 'inherit' }).status ?? 1);

const seconds = Number(process.argv[3] ?? 300);
const workers = Math.max(1, cpus().length - 2);
// 結果累積在暫存檔，數量不足時再跑一次即可接續（改了產生器要先換掉檔名版本）
const cache = join(tmpdir(), 'blackhole-found-v1.jsonl');
const found = existsSync(cache) ? readFileSync(cache, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
const known = new Set(found.map((f) => `${f.tier}:${f.seed}`));
await Promise.all(Array.from({ length: workers }, (_, i) => new Promise((done) => {
  const child = spawn(process.execPath, [out, i, workers, seconds].map(String), { stdio: ['ignore', 'pipe', 'inherit'] });
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    const lines = (buffer + chunk).split('\n');
    buffer = lines.pop();
    for (const l of lines) {
      const f = JSON.parse(l);
      if (known.has(`${f.tier}:${f.seed}`)) continue;
      known.add(`${f.tier}:${f.seed}`);
      found.push(f);
      appendFileSync(cache, `${l}\n`);
    }
  });
  child.on('close', done);
})));

let short = false;
const tiers = [0, 1, 2].map((tier) => {
  const hand = found.filter((f) => f.tier === tier && f.plan === 'hand');
  const pool = found.filter((f) => f.tier === tier && f.plan !== 'hand').sort((a, b) => a.seed - b.seed);
  const chosen = [];
  const seen = new Map();
  // 版型與目標組合盡量不重複，不夠再放寬
  for (let limit = 1; chosen.length < 30 - hand.length && limit <= 30; limit++) {
    for (const f of pool) {
      const key = f.plan + f.targets;
      const n = seen.get(key) ?? 0;
      if (chosen.length >= 30 - hand.length || chosen.includes(f) || n >= limit) continue;
      seen.set(key, n + 1);
      chosen.push(f);
    }
  }
  console.log(`tier ${tier}: pool ${pool.length}, chosen ${chosen.length}`);
  if (chosen.length < 30 - hand.length) short = true;
  // 簡單的前兩個手工關是教學，固定在最前面；其餘依成功率由高到低
  const tutorial = tier === 0 ? hand.filter((f) => f.seed >= -2).sort((a, b) => b.seed - a.seed) : [];
  const rest = [...chosen, ...hand.filter((f) => !tutorial.includes(f))].sort((a, b) => b.rate - a.rate);
  // 避免相鄰兩關版型相同
  for (let i = 1; i < rest.length; i++) {
    const j = rest.findIndex((f, at) => at >= i && f.plan !== rest[i - 1].plan);
    if (j > i && j - i <= 3) rest.splice(i, 0, ...rest.splice(j, 1));
  }
  return [...tutorial, ...rest];
});
if (short) process.exit(1);
const body = tiers.map((t) => `  [\n    ${t.map((f) => `[${f.seed}, ${f.time}]`).join(', ')},\n  ],`).join('\n');
writeFileSync('src/games/blackhole/seeds.ts', `// 由 tools/blackhole/run.mjs search 產生：各難度依序 [seed, 限時秒數]\nexport const SLOTS: [seed: number, time: number][][] = [\n${body}\n];\n`);
