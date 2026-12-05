import { TIERS as HOLE_TIERS } from '../games/blackhole/levels';
import { TIERS as SHIELD_TIERS } from '../games/draw-shield/levels';
import { TIERS as TOWER_TIERS } from '../games/number-tower/levels';
import { TIERS as ARROW_TIERS } from '../games/arrow-out/levels';
import { TIERS as BUS_TIERS } from '../games/bus-jam/levels';
import { TIERS as ROPE_TIERS } from '../games/rope-untangle/levels';
import { MODES as PARKING_MODES, TIERS as PARKING_TIERS } from '../games/parking-jam/levels';
import { TIERS as PIN_TIERS } from '../games/pin-pull/levels';
import { TIERS as PIPE_TIERS } from '../games/pipe-connect/levels';
import { TIERS as BOX_TIERS } from '../games/screw-box/levels';
import { TIERS as SCREW_TIERS } from '../games/screw-puzzle/levels';
import { TIERS } from '../games/water-sort/levels';
import { type Difficulty, THREE_LEVELS } from './mode';

export interface GameDef {
  id: string;
  title: string;
  subtitle: string;
  color: number; // 卡片主色
  sceneKey: string;
  status: 'ready' | 'coming';
  kind: 'generated' | 'handmade';
  /** 空陣列代表不分難度，直接進遊戲 */
  difficulties: Difficulty[];
  /** 有選關的遊戲：依難度分組 */
  levelSelect?: {
    playKey: string;
    groups: { id: string; name: string; count: number; color: number }[];
    /** 同一批關卡的多種玩法，第一個為預設 */
    variants?: { name: string }[];
  };
}

function def(id: string, title: string, subtitle: string, color: number, kind: GameDef['kind']): GameDef {
  return { id, title, subtitle, color, sceneKey: id, status: 'coming', kind, difficulties: [] };
}

export const GAMES: GameDef[] = [
  { ...def('crowd-gates', '數字閘門跑酷', '一路滾大人群，打倒擋路的敵人', 0x4f8cff, 'generated'), status: 'ready', difficulties: THREE_LEVELS },
  {
    ...def('water-sort', '水排序', '把顏色倒回同一管', 0x22b8cf, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'water-sort-play', groups: TIERS },
  },
  {
    ...def('parking-jam', '停車場疏通', '依序讓車子開出去', 0xf59f00, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'parking-jam-play', groups: PARKING_TIERS, variants: PARKING_MODES },
  },
  {
    ...def('pipe-connect', '接水管', '轉動水管接通水源', 0x2fb380, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'pipe-connect-play', groups: PIPE_TIERS },
  },
  {
    ...def('number-tower', '數字攻塔', '挑對順序越打越強', 0x845ef7, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'number-tower-play', groups: TOWER_TIERS },
  },
  {
    ...def('blackhole', '黑洞吞噬', '限時吞光指定目標', 0x5c5fc9, 'handmade'),
    status: 'ready',
    levelSelect: { playKey: 'blackhole-play', groups: HOLE_TIERS },
  },
  {
    ...def('pin-pull', '拔針救人', '拔對順序才能脫困', 0xf06595, 'handmade'),
    status: 'ready',
    levelSelect: { playKey: 'pin-pull-play', groups: PIN_TIERS },
  },
  {
    ...def('screw-puzzle', '螺絲移洞', '換孔位讓木板落下', 0xc98a4b, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'screw-puzzle-play', groups: SCREW_TIERS },
  },
  {
    ...def('screw-box', '螺絲收納盒', '同色三顆裝滿一盒', 0x20a4a0, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'screw-box-play', groups: BOX_TIERS },
  },
  {
    ...def('draw-shield', '畫線保護', '一筆畫出你的防線', 0xf76757, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'draw-shield-play', groups: SHIELD_TIERS },
  },
  {
    ...def('arrow-out', '箭頭解謎', '看清去路再點', 0x3b6fd4, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'arrow-out-play', groups: ARROW_TIERS },
  },
  {
    ...def('bus-jam', '公車載客', '排好順序再上車', 0xe8830c, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'bus-jam-play', groups: BUS_TIERS },
  },
  {
    ...def('rope-untangle', '解繩子', '步步都得精打細算', 0xb0589f, 'generated'),
    status: 'ready',
    levelSelect: { playKey: 'rope-untangle-play', groups: ROPE_TIERS },
  },
];
