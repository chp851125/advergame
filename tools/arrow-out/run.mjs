// 用法：node tools/arrow-out/run.mjs
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const out = join(tmpdir(), 'arrow-out-tool.cjs');
await build({ entryPoints: ['tools/arrow-out/check.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: out });
process.exit(spawnSync(process.execPath, [out, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1);
