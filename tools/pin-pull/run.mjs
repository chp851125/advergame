// 平行搜尋關卡、挑出版型多樣的 90 關寫入 data.ts
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const seconds = Number(process.argv[2] ?? 400);
const out = join(tmpdir(), 'pin-pull-search.cjs');
await build({ entryPoints: ['tools/pin-pull/search.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: out });

const found = [];
await Promise.all(Array.from({ length: Math.max(1, cpus().length - 2) }, (_, i) => new Promise((done) => {
  const child = spawn(process.execPath, [out, String(i), String(seconds)], { stdio: ['ignore', 'pipe', 'inherit'] });
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    const lines = (buffer + chunk).split('\n');
    buffer = lines.pop();
    for (const l of lines) found.push(JSON.parse(l));
  });
  child.on('close', done);
})));

const kinds = (d) => JSON.stringify([d.shape, d.merge, d.floor, d.tanks.map((t) => t.map((c) => c[0] ?? '')), d.upper?.[0], d.basin?.[0]]);
const frame = (d) => JSON.stringify([d.shape, d.merge, d.floor, d.mirror, d.tanks.map((t) => t.length)]);
const used = new Set();
const levels = [];
for (let tier = 0; tier < 3; tier++) {
  const pool = found.filter((f) => f.tier === tier);
  const frames = new Map();
  const chosen = [];
  // 先每種版型各取一關，不夠再放寬
  for (let limit = 1; limit <= 4 && chosen.length < 30; limit++) {
    for (const f of pool) {
      if (chosen.length >= 30) break;
      const k = kinds(f.def);
      const n = frames.get(frame(f.def)) ?? 0;
      if (used.has(k) || n >= limit) continue;
      used.add(k);
      frames.set(frame(f.def), n + 1);
      chosen.push(f);
    }
  }
  console.log(`tier ${tier}: pool ${pool.length}, chosen ${chosen.length}, frames ${frames.size}`);
  if (chosen.length < 30) process.exit(1);
  // 難度遞增，並避免相鄰兩關長得像
  chosen.sort((a, b) => a.score - b.score);
  for (let i = 1; i < chosen.length; i++) {
    const prev = chosen[i - 1].def;
    const alike = (f) => f.def.shape === prev.shape && !f.def.merge === !prev.merge;
    const j = chosen.findIndex((f, at) => at >= i && !alike(f));
    if (j > i) chosen.splice(i, 0, ...chosen.splice(j, 1));
  }
  levels.push(...chosen);
}
const body = levels.map((f) => `  ${JSON.stringify(f.def)},`).join('\n');
writeFileSync('src/games/pin-pull/data.ts', `// 由 tools/pin-pull/run.mjs 產生\nimport type { LevelDef } from './levels';\n\nexport const DATA: LevelDef[] = [\n${body}\n];\n`);
writeFileSync('tools/pin-pull/solutions.json', JSON.stringify(levels.map((f) => f.solution)) + '\n');
