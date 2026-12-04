/**
 * 手工關卡與規則（不依賴 Phaser）。
 * 地圖字元：. 地板　# 牆　@ 黑洞起點　1-5 該尺寸的物件　s 瘦身藥
 * A-D 窄門：黑洞等級分別不超過 1-4 才擠得過
 */
export const TIERS = [
  { id: 'easy', name: '簡單', count: 3, color: 0x3ecf8e },
  { id: 'normal', name: '中等', count: 3, color: 0xffb22e },
  { id: 'hard', name: '困難', count: 3, color: 0xff5a5a },
];

export interface LevelDef {
  map: string[];
  hint: string;
}

export const LEVELS: LevelDef[] = [
  {
    map: [
      '.......',
      '.2...3.',
      '...1...',
      '.1...1.',
      '...@...',
      '.......',
      '.......',
    ],
    hint: '點物件讓黑洞吞掉它，吃越多長越大',
  },
  {
    map: [
      '.1...1.',
      '.......',
      '###B###',
      '.......',
      '.1.2.3.',
      '.......',
      '.1.@...',
    ],
    hint: '窄門寫著上限，黑洞太大就擠不過去',
  },
  {
    map: [
      '.1.1.s.',
      '.......',
      '###A###',
      '.......',
      '.1.1.1.',
      '.......',
      '...@...',
    ],
    hint: '紫色瘦身藥能讓黑洞降一級',
  },
  {
    map: [
      '4..2..2',
      '.......',
      '###D###',
      '.......',
      '5.2.1.1',
      '.......',
      '1..@..3',
    ],
    hint: '吞掉所有有數字的物件',
  },
  {
    map: [
      '1.2#1.2',
      '...#...',
      '#C###B#',
      '.......',
      '3..2..2',
      '.......',
      '2..@...',
    ],
    hint: '兩間房，先去哪一間？',
  },
  {
    map: [
      '3.2#1.s',
      '...#...',
      '#B###D#',
      '.......',
      '2..1..1',
      '.......',
      '2..@..1',
    ],
    hint: '瘦身藥只有一顆，用對時機',
  },
  {
    map: [
      '1.1.2.4',
      '.......',
      '#####D#',
      '2.1#...',
      '...C.5.',
      '####...',
      '5..@..5',
      '.......',
      '2.....1',
    ],
    hint: '房間裡還有房間',
  },
  {
    map: [
      '3.2#2.1',
      '...#...',
      '#C###B#',
      '.......',
      '1..@..3',
      '.......',
      '###B###',
      '2..1..s',
      '...2...',
    ],
    hint: '三間房，順序決定一切',
  },
  {
    map: [
      '3.2#2.1',
      '.s.#...',
      '#C###B#',
      '.......',
      '1..@..3',
      '.......',
      '###D###',
      '2..4..2',
      '..s....',
    ],
    hint: '兩顆瘦身藥，想清楚何時吞',
  },
];

/** 升到各等級所需的累計能量（索引 0 = 等級 1） */
export const THRESHOLDS = [0, 2, 5, 9, 14, 20];

export const PILL = 's';

export interface Board {
  cols: number;
  rows: number;
  cells: string[];
  start: number;
}

export function parseLevel(def: LevelDef): Board {
  const cols = def.map[0].length;
  const cells = def.map.join('').split('');
  const start = cells.indexOf('@');
  cells[start] = '.';
  return { cols, rows: def.map.length, cells, start };
}

export function levelOf(points: number): number {
  let level = 1;
  while (level < THRESHOLDS.length && points >= THRESHOLDS[level]) level++;
  return level;
}

export const isItem = (c: string): boolean => c === PILL || (c >= '1' && c <= '5');

/** 窄門容許的最高等級；不是窄門回傳 0 */
export const gateLimit = (c: string): number => 'ABCD'.indexOf(c) + 1;

export const canEat = (c: string, points: number): boolean => c === PILL || Number(c) <= levelOf(points);

/** 吞下後的能量；瘦身藥讓黑洞退回上一級的起點 */
export function eat(c: string, points: number): number {
  return c === PILL ? THRESHOLDS[Math.max(0, levelOf(points) - 2)] : points + Number(c);
}

export const isCleared = (cells: string[]): boolean => !cells.some((c) => c >= '1' && c <= '5');

function neighbors(board: Board, i: number): number[] {
  const x = i % board.cols;
  const list: number[] = [];
  if (x > 0) list.push(i - 1);
  if (x < board.cols - 1) list.push(i + 1);
  if (i >= board.cols) list.push(i - board.cols);
  if (i + board.cols < board.cells.length) list.push(i + board.cols);
  return list;
}

/**
 * 從 from 出發能走到的格子，值為上一步（起點為自己）。
 * 物件擋路：只能當終點（走過去就是吞它），不能穿越。
 */
export function reach(board: Board, cells: string[], from: number, points: number): Map<number, number> {
  const level = levelOf(points);
  const prev = new Map([[from, from]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    if (at !== from && isItem(cells[at])) continue;
    for (const next of neighbors(board, at)) {
      const c = cells[next];
      if (prev.has(next) || c === '#' || (gateLimit(c) > 0 && level > gateLimit(c))) continue;
      prev.set(next, at);
      queue.push(next);
    }
  }
  return prev;
}

export function pathTo(prev: Map<number, number>, target: number): number[] {
  const path: number[] = [];
  for (let at = target; prev.get(at) !== at; at = prev.get(at)!) path.unshift(at);
  return path;
}

/** 目前吞得到的物件 */
export function edibles(board: Board, cells: string[], from: number, points: number): number[] {
  return [...reach(board, cells, from, points).keys()].filter(
    (i) => i !== from && isItem(cells[i]) && canEat(cells[i], points),
  );
}
