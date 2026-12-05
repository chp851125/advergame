/**
 * 手工關卡（不依賴 Phaser）。座標以場地左上角為原點，場地 680x920。
 * 炸彈圍牆的缺口寬度決定黑洞最大能到幾級還鑽得過：A≤1、B≤2、C≤3、D≤4
 */
export const TIERS = [
  { id: 'easy', name: '簡單', count: 3, color: 0x3ecf8e },
  { id: 'normal', name: '中等', count: 3, color: 0xffb22e },
  { id: 'hard', name: '困難', count: 3, color: 0xff5a5a },
];

export const FIELD_W = 680;
export const FIELD_H = 920;

export type Kind = 'candy' | 'berry' | 'donut' | 'duck' | 'cupcake' | 'tree' | 'car' | 'house' | 'bomb';

export const KINDS: Record<Kind, { size: number; radius: number }> = {
  candy: { size: 1, radius: 14 },
  berry: { size: 1, radius: 14 },
  donut: { size: 2, radius: 22 },
  duck: { size: 2, radius: 22 },
  cupcake: { size: 3, radius: 30 },
  tree: { size: 3, radius: 30 },
  car: { size: 4, radius: 40 },
  house: { size: 5, radius: 52 },
  bomb: { size: 1, radius: 20 },
};

export interface Item {
  kind: Kind;
  x: number;
  y: number;
}

export interface LevelDef {
  time: number; // 秒，第一次移動才開始倒數
  start: [number, number];
  targets: Kind[]; // 場上這些種類要全部吞掉
  items: Item[];
  hint: string;
}

function grid(kind: Kind, cx: number, cy: number, cols: number, rows: number, gap = KINDS[kind].radius * 2 + 6): Item[] {
  return Array.from({ length: cols * rows }, (_, i) => ({
    kind,
    x: cx + ((i % cols) - (cols - 1) / 2) * gap,
    y: cy + (Math.floor(i / cols) - (rows - 1) / 2) * gap,
  }));
}

const one = (kind: Kind, x: number, y: number): Item => ({ kind, x, y });

const DOORS = { A: 52, B: 72, C: 98, D: 128 };
type Door = [at: number, width: keyof typeof DOORS];

/** 沿一條軸線排滿炸彈，doors 為缺口中心與寬度 */
function spans(from: number, to: number, doors: Door[]): number[] {
  const list: number[] = [];
  let start = from;
  const fill = (end: number) => {
    const n = Math.max(1, Math.ceil((end - start) / 36));
    for (let i = 0; i <= n; i++) list.push(start + ((end - start) * i) / n);
  };
  for (const [at, width] of [...doors].sort((a, b) => a[0] - b[0])) {
    fill(at - DOORS[width] / 2);
    start = at + DOORS[width] / 2;
  }
  fill(to);
  return list;
}

const wallH = (y: number, from: number, to: number, ...doors: Door[]): Item[] =>
  spans(from, to, doors).map((x) => one('bomb', x, y));

const wallV = (x: number, from: number, to: number, ...doors: Door[]): Item[] =>
  spans(from, to, doors).map((y) => one('bomb', x, y));

export const LEVELS: LevelDef[] = [
  // 簡單
  {
    time: 25,
    start: [340, 780],
    targets: ['candy'],
    items: [...grid('candy', 340, 460, 5, 4, 44), ...grid('candy', 150, 220, 3, 3), ...grid('candy', 530, 220, 3, 3)],
    hint: '拖曳移動黑洞，倒數結束前吞完目標',
  },
  {
    time: 25,
    start: [340, 800],
    targets: ['donut'],
    items: [
      ...grid('donut', 340, 180, 5, 2, 66),
      ...grid('candy', 180, 560, 4, 4),
      ...grid('berry', 500, 560, 4, 4),
    ],
    hint: '太大的東西吞不下，先吞小的長大',
  },
  {
    time: 30,
    start: [340, 810],
    targets: ['berry'],
    items: [
      ...wallH(400, 20, 660, [340, 'B']),
      ...grid('berry', 160, 190, 4, 3, 48),
      ...grid('berry', 520, 190, 4, 3, 48),
      ...grid('candy', 180, 610, 5, 4),
      ...grid('donut', 520, 620, 3, 3, 60),
    ],
    hint: '吞到炸彈就失敗；長太大會鑽不過缺口',
  },
  // 中等
  {
    time: 30,
    start: [340, 810],
    targets: ['berry', 'cupcake'],
    items: [
      ...wallH(430, 20, 660, [120, 'B'], [540, 'D']),
      ...wallV(340, 20, 394),
      ...grid('berry', 160, 200, 4, 3, 48),
      ...grid('cupcake', 510, 170, 3, 2, 76),
      ...grid('candy', 200, 620, 5, 3),
      ...grid('donut', 500, 640, 4, 3, 56),
    ],
    hint: '兩間房，趁小的時候該先去哪一間？',
  },
  {
    time: 35,
    start: [340, 460],
    targets: ['duck'],
    items: [
      ...wallH(300, 20, 660, [340, 'C']),
      ...wallH(630, 20, 660, [340, 'C']),
      ...grid('duck', 180, 130, 3, 3, 62),
      ...grid('duck', 500, 780, 3, 3, 62),
      ...grid('candy', 130, 470, 4, 4),
      ...grid('cupcake', 550, 470, 2, 3, 74),
      ...grid('candy', 520, 130, 4, 3),
      ...grid('berry', 160, 780, 4, 3),
    ],
    hint: '上下兩間都有目標，別在中間吃太飽',
  },
  {
    time: 35,
    start: [340, 840],
    targets: ['berry', 'car'],
    items: [
      ...wallH(400, 20, 340, [180, 'B']),
      ...wallV(340, 20, 364),
      ...grid('berry', 180, 230, 3, 3, 56),
      ...grid('car', 520, 180, 2, 2, 110),
      ...wallH(520, 360, 660, [510, 'D']),
      ...grid('candy', 140, 600, 4, 3),
      ...grid('donut', 450, 680, 4, 3, 56),
      ...grid('cupcake', 200, 760, 3, 1, 74),
    ],
    hint: '汽車很大，草莓卻藏在小房間裡',
  },
  // 困難
  {
    time: 35,
    start: [340, 850],
    targets: ['candy', 'tree'],
    items: [
      ...wallH(260, 20, 660, [570, 'D']),
      ...wallH(570, 20, 660, [110, 'B']),
      ...grid('tree', 220, 130, 4, 2, 80),
      ...grid('candy', 140, 410, 4, 4),
      ...grid('candy', 560, 340, 3, 2),
      ...grid('cupcake', 440, 450, 3, 2, 76),
      ...grid('donut', 480, 720, 4, 3, 56),
      ...grid('berry', 160, 720, 4, 3),
    ],
    hint: '缺口一左一右，大小要抓得剛好',
  },
  {
    time: 45,
    start: [340, 460],
    targets: ['berry', 'duck', 'car'],
    items: [
      ...wallV(230, 20, 900, [200, 'A'], [700, 'D']),
      ...wallV(450, 20, 900, [200, 'C'], [700, 'B']),
      ...grid('berry', 105, 200, 3, 4, 46),
      ...grid('car', 115, 690, 2, 2, 94),
      ...grid('duck', 565, 690, 3, 3, 62),
      ...grid('cupcake', 565, 200, 2, 3, 74),
      ...grid('candy', 340, 220, 3, 5),
      ...grid('donut', 340, 720, 2, 4, 58),
    ],
    hint: '三條走道，每扇門能過的大小都不同',
  },
  {
    time: 50,
    start: [340, 850],
    targets: ['candy', 'donut', 'house'],
    items: [
      ...wallH(290, 20, 660, [340, 'D']),
      ...wallH(590, 20, 660, [110, 'A'], [570, 'C']),
      ...wallV(340, 410, 554),
      ...grid('house', 100, 100, 1, 2, 120),
      ...grid('house', 580, 100, 1, 2, 120),
      ...grid('car', 340, 80, 2, 1, 100),
      ...grid('cupcake', 340, 190, 4, 1, 70),
      ...grid('candy', 150, 440, 4, 4),
      ...grid('donut', 520, 440, 3, 3, 56),
      ...grid('cupcake', 200, 750, 3, 2, 74),
      ...grid('berry', 480, 750, 5, 3),
    ],
    hint: '房子要長到最大才吞得下，順序決定一切',
  },
];
