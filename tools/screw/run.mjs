// 用法：node tools/screw/run.mjs          驗證兩款各 90 關
//       node tools/screw/run.mjs search   重新搜尋 seeds.ts
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const out = join(tmpdir(), 'screw-tool.cjs');
await build({ entryPoints: ['tools/screw/check.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: out });
process.exit(spawnSync(process.execPath, [out, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1);
