/**
 * 關卡描述（不依賴 Phaser）。資料由 tools/draw-shield/search.ts 產生，
 * 每一關都經過物理模擬確認有解。
 */
import { DATA } from './data';

export const TIERS = [
  { id: 'easy', name: '簡單', count: 30, color: 0x3ecf8e },
  { id: 'normal', name: '中等', count: 30, color: 0xffb22e },
  { id: 'hard', name: '困難', count: 30, color: 0xff5a5a },
];

export type Point = [x: number, y: number];

export interface LevelDef {
  /** 版型名稱 */
  kind: string;
  /** 一筆最多能畫的長度 */
  ink: number;
  /** 固定地形，左上角與寬高 */
  terrain: [x: number, y: number, w: number, h: number][];
  dogs: Point[];
  hives: [x: number, y: number, bees: number][];
  /** 畫完才開始往下掉的石頭 */
  rocks?: [x: number, y: number, r: number][];
}

export const LEVELS: LevelDef[] = DATA;

export function hintFor(def: LevelDef, index: number): string {
  if (index === 0) return '按住畫一條線，放開後撐過 4 秒';
  if (index === 1) return '蜜蜂會鑽縫，要把狗狗包好';
  if (def.rocks?.length) return '石頭也會砸下來';
  if (def.dogs.length > 1) return '兩隻狗狗都要保護';
  return '墨水有限，想好再下筆';
}
