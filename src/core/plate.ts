/** 螺絲類遊戲共用的木板幾何（不依賴 Phaser） */
export interface Pt {
  x: number;
  y: number;
}

export type Seg = [Pt, Pt];

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

function distToSeg(p: Pt, [a, b]: Seg): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

/** 點到整塊木板中軸的距離 */
export const distToPlate = (p: Pt, segs: readonly Seg[]): number => Math.min(...segs.map((s) => distToSeg(p, s)));

export function rotateAbout(p: Pt, pivot: Pt, angle: number): Pt {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = p.x - pivot.x;
  const dy = p.y - pivot.y;
  return { x: pivot.x + dx * c - dy * s, y: pivot.y + dx * s + dy * c };
}

export const rotateSegs = (segs: readonly Seg[], pivot: Pt, angle: number): Seg[] =>
  segs.map(([a, b]) => [rotateAbout(a, pivot, angle), rotateAbout(b, pivot, angle)]);

/** 依長度加權的重心 */
export function centroid(segs: readonly Seg[]): Pt {
  let x = 0;
  let y = 0;
  let total = 0;
  for (const [a, b] of segs) {
    const len = dist(a, b);
    x += ((a.x + b.x) / 2) * len;
    y += ((a.y + b.y) / 2) * len;
    total += len;
  }
  return { x: x / total, y: y / total };
}

/** 只剩一顆螺絲時，轉到重心在正下方所需的角度（-π, π]；螺絲在重心上則不轉 */
export function hangAngle(segs: readonly Seg[], pivot: Pt): number {
  const c = centroid(segs);
  if (dist(c, pivot) < 1) return 0;
  let angle = Math.PI / 2 - Math.atan2(c.y - pivot.y, c.x - pivot.x);
  while (angle > Math.PI + 1e-6) angle -= Math.PI * 2;
  while (angle <= -Math.PI + 1e-6) angle += Math.PI * 2;
  return angle;
}

/** 格點上的隨機木板：直條（長 1~maxLen 格）或 L 形，回傳依序相連的格點線段 */
export function randomShape(
  randInt: (min: number, max: number) => number,
  cols: number,
  rows: number,
  maxLen: number,
  bendChance: number,
): [number, number][] {
  for (;;) {
    const bend = randInt(1, 100) <= bendChance;
    const horizontal = randInt(0, 1) === 0;
    const len = randInt(1, bend ? 2 : maxLen);
    const side = bend ? randInt(1, 2) * (randInt(0, 1) * 2 - 1) : 0;
    const x = randInt(0, cols - 1);
    const y = randInt(0, rows - 1);
    const corner: [number, number] = horizontal ? [x + len, y] : [x, y + len];
    const path: [number, number][] = [[x, y], corner];
    if (bend) path.push(horizontal ? [corner[0], y + side] : [x + side, corner[1]]);
    if (path.every(([px, py]) => px >= 0 && py >= 0 && px < cols && py < rows)) return path;
  }
}

/** 線段路徑經過的所有格點 */
export function pathPoints(path: [number, number][]): [number, number][] {
  const points: [number, number][] = [path[0]];
  for (let i = 1; i < path.length; i++) {
    let [x, y] = path[i - 1];
    const [tx, ty] = path[i];
    while (x !== tx || y !== ty) {
      x += Math.sign(tx - x);
      y += Math.sign(ty - y);
      points.push([x, y]);
    }
  }
  return points;
}
