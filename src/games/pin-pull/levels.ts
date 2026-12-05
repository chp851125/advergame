/**
 * 手工關卡（不依賴 Phaser）。所有關卡共用同一座井：
 * 左右兩條直管匯入中央漏斗，底部是寶藏屋。
 * 直管插銷：a 左下　b 左上　c 右下　d 右上；x 是一開始就在井底的東西
 * split 關卡的井底另有兩根插銷：m（左，通往寶藏屋）　n（右，通往廢料坑）
 */
export const TIERS = [
  { id: 'easy', name: '簡單', count: 3, color: 0x3ecf8e },
  { id: 'normal', name: '中等', count: 3, color: 0xffb22e },
  { id: 'hard', name: '困難', count: 3, color: 0xff5a5a },
];

export type PinId = 'a' | 'b' | 'c' | 'd' | 'm' | 'n';
export type SlotId = 'a' | 'b' | 'c' | 'd' | 'x';
export type Content = 'gold' | 'water' | 'lava' | 'monster';

export interface LevelDef {
  /** open：井底直通寶藏屋　split：寶藏屋與廢料坑 */
  floor: 'open' | 'split';
  pins: PinId[];
  /** 各位置放的東西與數量（怪物固定一隻） */
  slots: Partial<Record<SlotId, [Content, number]>>;
  hint: string;
}

export const LEVELS: LevelDef[] = [
  { floor: 'open', pins: ['a'], slots: { a: ['gold', 24] }, hint: '點插銷拔掉它，讓寶藏掉給主角' },
  {
    floor: 'open',
    pins: ['a', 'c'],
    slots: { a: ['gold', 24], c: ['lava', 18] },
    hint: '岩漿碰到主角就完了',
  },
  {
    floor: 'split',
    pins: ['a', 'c', 'm', 'n'],
    slots: { a: ['gold', 24], c: ['water', 18] },
    hint: '右邊的洞是廢料坑，寶藏掉進去就沒了',
  },
  {
    floor: 'split',
    pins: ['a', 'c', 'm', 'n'],
    slots: { a: ['gold', 24], c: ['water', 24], x: ['lava', 14] },
    hint: '水能讓岩漿變成石頭',
  },
  {
    floor: 'split',
    pins: ['a', 'b', 'c', 'm', 'n'],
    slots: { a: ['lava', 18], b: ['gold', 24], c: ['water', 24] },
    hint: '寶藏壓在岩漿上面',
  },
  {
    floor: 'split',
    pins: ['a', 'c', 'm', 'n'],
    slots: { c: ['gold', 24], x: ['lava', 14] },
    hint: '沒有水，岩漿要往哪裡去？',
  },
  {
    floor: 'split',
    pins: ['c', 'd', 'm', 'n'],
    slots: { x: ['monster', 1], c: ['lava', 16], d: ['gold', 24] },
    hint: '怪物怕岩漿',
  },
  {
    floor: 'split',
    pins: ['a', 'b', 'c', 'd', 'm', 'n'],
    slots: { a: ['lava', 16], b: ['gold', 24], c: ['water', 20], d: ['lava', 16] },
    hint: '水只夠對付一份岩漿',
  },
  {
    floor: 'split',
    pins: ['a', 'b', 'c', 'd', 'm', 'n'],
    slots: { a: ['lava', 16], b: ['gold', 24], c: ['monster', 1], d: ['water', 22] },
    hint: '怪物、岩漿、水，誰先誰後？',
  },
];
