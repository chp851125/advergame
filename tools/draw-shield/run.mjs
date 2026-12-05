// 用法：node tools/draw-shield/run.mjs         驗證現有 90 關
//       node tools/draw-shield/run.mjs search  重新產生 data.ts
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const entry = process.argv[2] === 'search' ? 'search' : 'check';
const out = join(tmpdir(), `draw-shield-${entry}.cjs`);
await build({ entryPoints: [`tools/draw-shield/${entry}.ts`], bundle: true, platform: 'node', format: 'cjs', outfile: out });
process.exit(spawnSync(process.execPath, [out], { stdio: 'inherit' }).status ?? 1);
