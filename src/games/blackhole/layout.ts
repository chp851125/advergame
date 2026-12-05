/**
 * 場地、物件與炸彈牆元件（不依賴 Phaser）。座標以場地左上角為原點，場地 680x920。
 * 炸彈圍牆的缺口寬度決定黑洞最大能到幾級還鑽得過：A≤1、B≤2、C≤3、D≤4
 */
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

export function grid(kind: Kind, cx: number, cy: number, cols: number, rows: number, gap = KINDS[kind].radius * 2 + 6): Item[] {
  return Array.from({ length: cols * rows }, (_, i) => ({
    kind,
    x: cx + ((i % cols) - (cols - 1) / 2) * gap,
    y: cy + (Math.floor(i / cols) - (rows - 1) / 2) * gap,
  }));
}

export const one = (kind: Kind, x: number, y: number): Item => ({ kind, x, y });

export const DOORS = { A: 52, B: 72, C: 98, D: 128 };
export type Door = [at: number, width: keyof typeof DOORS];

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

export const wallH = (y: number, from: number, to: number, ...doors: Door[]): Item[] =>
  spans(from, to, doors).map((x) => one('bomb', x, y));

export const wallV = (x: number, from: number, to: number, ...doors: Door[]): Item[] =>
  spans(from, to, doors).map((y) => one('bomb', x, y));
