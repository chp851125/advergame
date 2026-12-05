// 用法：node tools/number-tower/run.mjs    驗證 90 關
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const out = join(tmpdir(), 'number-tower-tool.cjs');
await build({ entryPoints: ['tools/number-tower/check.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: out });
process.exit(spawnSync(process.execPath, [out], { stdio: 'inherit' }).status ?? 1);
