/** 產生 90 關寫入 data.ts。用法：node tools/draw-shield/run.mjs search */
import { writeFileSync } from 'node:fs';
import { makeRng } from '../../src/core/rng';
import { idleWins, naiveWins, solves } from './judge';
import { type Draft, type Kind, RULES, draft } from './templates';

const PER_TIER = 30;
const levels: Draft[] = [];

function find(tier: number, kind: Kind, seed: number, tutorial: boolean): Draft | undefined {
  const d = draft(makeRng(seed), tier, kind);
  if (!d || idleWins(d.def) || !solves(d.def, d.solution)) return undefined;
  if (!tutorial && naiveWins(d.def)) return undefined;
  return d;
}

RULES.forEach((rule, tier) => {
  const chosen: Draft[] = [];
  // 簡單前兩關是教學：坑上蓋蓋子、平地罩子
  const tutorials: Kind[] = tier === 0 ? ['pit', 'open'] : [];
  let seed = (tier + 1) * 100000;
  for (const kind of tutorials) {
    let d: Draft | undefined;
    while (!d) d = find(tier, kind, seed++, true);
    chosen.push(d);
  }
  const tally = new Map<Kind, [number, number]>();
  for (let i = 0; chosen.length < PER_TIER; i++) {
    const kind = rule.kinds[i % rule.kinds.length];
    const [tried, won] = tally.get(kind) ?? [0, 0];
    let d: Draft | undefined;
    let n = 0;
    while (!d && n < 150) {
      d = find(tier, kind, seed++, false);
      n++;
    }
    tally.set(kind, [tried + n, won + (d ? 1 : 0)]);
    if (d) chosen.push(d);
    if (i > 600) throw new Error(`第 ${tier} 組湊不滿`);
  }
  console.log(`tier ${tier}`, Object.fromEntries([...tally].map(([k, [t, w]]) => [k, `${w}/${t}`])));
  // 難度遞增：蜜蜂、石頭、狗狗越多越後面
  const weight = (d: Draft) => d.def.hives.reduce((n, h) => n + h[2], 0) + (d.def.rocks ? 4 : 0) + d.def.dogs.length * 3;
  const head = chosen.splice(0, tutorials.length);
  chosen.sort((a, b) => weight(a) - weight(b));
  // 避免相鄰兩關版型相同
  for (let i = 1; i < chosen.length; i++) {
    const j = chosen.findIndex((d, at) => at >= i && d.def.kind !== chosen[i - 1].def.kind);
    if (j > i && j - i <= 4) chosen.splice(i, 0, ...chosen.splice(j, 1));
  }
  levels.push(...head, ...chosen);
});

const body = levels.map((d) => `  ${JSON.stringify(d.def)},`).join('\n');
writeFileSync('src/games/draw-shield/data.ts',
  `// 由 tools/draw-shield/run.mjs search 產生\nimport type { LevelDef } from './levels';\n\nexport const DATA: LevelDef[] = [\n${body}\n];\n`);
writeFileSync('tools/draw-shield/solutions.json', `${JSON.stringify(levels.map((d) => d.solution))}\n`);
