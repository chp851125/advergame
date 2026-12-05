/**
 * 關卡描述（不依賴 Phaser）。資料由 tools/pin-pull/search.ts 搜尋產生，
 * 每一關都經過物理模擬確認有解。
 */
import { DATA } from './data';

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x3ecf8e },
  { id: 'normal', name: '中等', count: 30, color: 0xffb22e },
  { id: 'hard', name: '困難', count: 30, color: 0xff5a5a },
];

export interface LevelDef {
  /** 上方直管：兩管、左寬兩管、三管 */
  shape: 'two' | 'wide' | 'three';
  /** 三管時左邊兩管先匯入上層水槽 */
  merge?: boolean;
  /** 整座井左右翻轉 */
  mirror?: boolean;
  /** 井底：直通寶藏屋、有閘門、寶藏屋在左／右（另一邊是廢料坑） */
  floor: 'open' | 'gate' | 'houseL' | 'houseR';
  /**
   * 每根直管由下往上各層的內容，一層一根插銷。
   * g20 寶藏 20 顆　w 水　l 岩漿　M 怪物　空字串 空層
   */
  tanks: string[][];
  /** 上層水槽與底層一開始就有的東西 */
  upper?: string;
  basin?: string;
}

export const LEVELS: LevelDef[] = DATA;

export function hintFor(def: LevelDef, index: number): string {
  if (index === 0) return '點插銷拔掉它，七成寶藏進屋就過關';
  const all = [...def.tanks.flat(), def.upper ?? '', def.basin ?? ''].map((c) => c[0]);
  if (all.includes('M')) return '怪物怕岩漿，也會要你的命';
  if (all.includes('w')) return '水能把岩漿變成石頭';
  return '沒有水，岩漿要往哪裡去？';
}
