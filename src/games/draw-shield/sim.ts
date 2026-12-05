/**
 * 畫線保護的規則與物理（用 Phaser 內建的 Matter，但不依賴 Phaser 場景）。
 * 固定時間步長：同一關、同一條線一定得到同樣結果。
 */
import { makeRng } from '../../core/rng';
import type { LevelDef, Point } from './levels';

// Matter 沒有隨 Phaser 匯出型別，這裡只描述用到的部分
// eslint-disable-next-line
export type MatterLib = any;

export const LINE_W = 14;
export const DOG_R = 30;
export const BEE_R = 10;
export const HIVE_R = 42;
/** 低於此高度即掉進岩漿 */
export const LAVA_Y = 1160;
export const DRAW_TOP = 230;
export const DRAW_BOTTOM = 1150;
/** 需撐過的畫面數（4 秒） */
export const SURVIVE_FRAMES = 240;
export const MIN_LENGTH = 40;

const WIDTH = 720;
const SUBSTEPS = 3;
const FRAME_MS = 1000 / 60;
const BEE_SPEED = 4.6;
const SPAWN_EVERY = 4;
const CELL = 18;
const COLS = Math.ceil(WIDTH / CELL);
const GRID_TOP = 216;
const ROWS = Math.ceil((LAVA_Y - GRID_TOP) / CELL);
const FIELD_EVERY = 8;

function segmentDistance(px: number, py: number, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t);
}

function rectDistance(px: number, py: number, [x, y, w, h]: LevelDef['terrain'][number]): number {
  return Math.hypot(Math.max(x - px, 0, px - x - w), Math.max(y - py, 0, py - y - h));
}

/** 畫筆：線不能穿過地形、狗狗、蜂窩與石頭，墨水用完即停 */
export class Pen {
  points: Point[] = [];
  length = 0;
  private readonly def: LevelDef;

  constructor(def: LevelDef) {
    this.def = def;
  }

  blocked(x: number, y: number): boolean {
    const half = LINE_W / 2 + 1;
    if (x < half || x > WIDTH - half || y < DRAW_TOP || y > DRAW_BOTTOM) return true;
    const { terrain, dogs, hives, rocks } = this.def;
    return terrain.some((r) => rectDistance(x, y, r) < half)
      || dogs.some(([dx, dy]) => Math.hypot(x - dx, y - dy) < DOG_R + half)
      || hives.some(([hx, hy]) => Math.hypot(x - hx, y - hy) < HIVE_R + half)
      || (rocks ?? []).some(([rx, ry, r]) => Math.hypot(x - rx, y - ry) < r + half);
  }

  /** 朝目標延伸，遇到障礙就停在前面 */
  extend(x: number, y: number): void {
    const last = this.points[this.points.length - 1];
    if (!last) {
      if (!this.blocked(x, y)) this.points.push([x, y]);
      return;
    }
    const distance = Math.hypot(x - last[0], y - last[1]);
    if (distance < 6) return;
    const reach = Math.min(distance, this.def.ink - this.length);
    let end: Point | undefined;
    let used = 0;
    for (let d = Math.min(4, reach); d > 0; d = d >= reach ? 0 : Math.min(d + 4, reach)) {
      const px = last[0] + ((x - last[0]) * d) / distance;
      const py = last[1] + ((y - last[1]) * d) / distance;
      if (this.blocked(px, py)) break;
      end = [px, py];
      used = d;
    }
    if (!end || used < 1) return;
    this.points.push(end);
    this.length += used;
  }
}

/** Ramer–Douglas–Peucker：減少剛體零件數 */
export function simplify(points: Point[], tolerance = 3): Point[] {
  if (points.length < 3) return points;
  const a = points[0];
  const b = points[points.length - 1];
  let far = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = segmentDistance(points[i][0], points[i][1], a, b);
    if (d > far) {
      far = d;
      at = i;
    }
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

export interface Body {
  position: { x: number; y: number };
  velocity: { x: number; y: number };
  angle: number;
  mass: number;
  force: { x: number; y: number };
}

export class Sim {
  status: 'run' | 'win' | 'lose' = 'run';
  reason = '';
  frame = 0;
  bees: Body[] = [];
  readonly dogs: Body[];
  readonly rocks: { r: number; body: Body }[];
  line: Body;
  /** 線段端點（相對於線的重心，未旋轉） */
  readonly shape: Point[];
  private readonly M: MatterLib;
  private readonly engine: MatterLib;
  private readonly def: LevelDef;
  private readonly rng: () => number;
  private readonly queue: Point[] = [];
  private readonly walls: Uint8Array;
  private field = new Int16Array(COLS * ROWS);

  constructor(M: MatterLib, def: LevelDef, stroke: Point[]) {
    this.M = M;
    this.def = def;
    this.rng = makeRng(def.ink * 31 + def.terrain.length);
    this.engine = M.Engine.create({ positionIterations: 10, velocityIterations: 8 });
    this.engine.gravity.y = 1.4;
    const solid = { isStatic: true, friction: 0.9 };
    for (const [x, y, w, h] of def.terrain) this.add(M.Bodies.rectangle(x + w / 2, y + h / 2, w, h, solid));
    // 左右與上方邊界
    for (const x of [-40, WIDTH + 40]) this.add(M.Bodies.rectangle(x, 640, 80, 1600, solid));
    this.add(M.Bodies.rectangle(WIDTH / 2, GRID_TOP - 40, WIDTH, 80, solid));
    this.dogs = def.dogs.map(([x, y]) => this.add(M.Bodies.circle(x, y, DOG_R,
      { density: 0.003, friction: 0.9, frictionStatic: 2, restitution: 0, inertia: Infinity }, 24)));
    this.rocks = (def.rocks ?? []).map(([x, y, r]) => ({
      r, body: this.add(M.Bodies.circle(x, y, r, { density: 0.004, friction: 0.6, restitution: 0.1 }, 20)),
    }));
    const path = simplify(stroke);
    this.line = this.createLine(path);
    this.shape = path.map(([x, y]) => [x - this.line.position.x, y - this.line.position.y]);
    for (let i = 0; this.queue.length < def.hives.reduce((n, h) => n + h[2], 0); i++) {
      for (const [x, y, n] of def.hives) if (i < n) this.queue.push([x, y]);
    }
    this.walls = new Uint8Array(COLS * ROWS);
    this.stamp(this.walls, (x, y) => def.terrain.some((r) => rectDistance(x, y, r) < BEE_R - 2));
  }

  private add<T>(body: T): T {
    this.M.Composite.add(this.engine.world, body);
    return body;
  }

  private createLine(path: Point[]): Body {
    const { Bodies, Body } = this.M;
    const parts = path.slice(1).map((b, i) => {
      const a = path[i];
      return Bodies.rectangle((a[0] + b[0]) / 2, (a[1] + b[1]) / 2,
        Math.hypot(b[0] - a[0], b[1] - a[1]) + LINE_W * 0.8, LINE_W,
        { angle: Math.atan2(b[1] - a[1], b[0] - a[0]), density: 0.004 });
    });
    const options = { friction: 0.9, frictionStatic: 2, restitution: 0, frictionAir: 0.01 };
    if (parts.length === 1) {
      Object.assign(parts[0], options);
      return this.add(parts[0]);
    }
    const body = Body.create({ parts, ...options });
    // Matter 合成剛體的轉動慣量沒有計入零件到重心的距離，這裡補上
    let inertia = 0;
    for (const p of body.parts.slice(1)) {
      const dx = p.position.x - body.position.x;
      const dy = p.position.y - body.position.y;
      inertia += p.inertia + 4 * p.mass * (dx * dx + dy * dy);
    }
    Body.setInertia(body, inertia);
    return this.add(body);
  }

  /** 線目前的端點座標 */
  linePoints(): Point[] {
    const { x, y } = this.line.position;
    const c = Math.cos(this.line.angle);
    const s = Math.sin(this.line.angle);
    return this.shape.map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
  }

  private stamp(grid: Uint8Array, hit: (x: number, y: number) => boolean): void {
    for (let i = 0; i < grid.length; i++) {
      if (!grid[i] && hit((i % COLS + 0.5) * CELL, GRID_TOP + (Math.floor(i / COLS) + 0.5) * CELL)) grid[i] = 1;
    }
  }

  private cellOf(x: number, y: number): number {
    const c = Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL)));
    const r = Math.max(0, Math.min(ROWS - 1, Math.floor((y - GRID_TOP) / CELL)));
    return r * COLS + c;
  }

  /** 從狗狗往外的距離場，蜜蜂沿著它找得到任何夠大的縫 */
  private updateField(): void {
    const grid = this.walls.slice();
    const points = this.linePoints();
    const reach = LINE_W / 2 + BEE_R - 2;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const c0 = this.cellOf(Math.min(a[0], b[0]) - reach, Math.min(a[1], b[1]) - reach);
      const c1 = this.cellOf(Math.max(a[0], b[0]) + reach, Math.max(a[1], b[1]) + reach);
      for (let r = Math.floor(c0 / COLS); r <= Math.floor(c1 / COLS); r++) {
        for (let c = c0 % COLS; c <= c1 % COLS; c++) {
          if (segmentDistance((c + 0.5) * CELL, GRID_TOP + (r + 0.5) * CELL, a, b) < reach) grid[r * COLS + c] = 1;
        }
      }
    }
    const field = new Int16Array(grid.length).fill(-1);
    const open: number[] = [];
    for (const d of this.dogs) {
      const at = this.cellOf(d.position.x, d.position.y);
      field[at] = 0;
      open.push(at);
    }
    for (let head = 0; head < open.length; head++) {
      const at = open[head];
      const col = at % COLS;
      for (const next of [col > 0 ? at - 1 : -1, col < COLS - 1 ? at + 1 : -1, at - COLS, at + COLS]) {
        if (next < 0 || next >= grid.length || grid[next] || field[next] >= 0) continue;
        field[next] = field[at] + 1;
        open.push(next);
      }
    }
    this.field = field;
  }

  private nearestDog(x: number, y: number): Body {
    return this.dogs.reduce((best, d) =>
      Math.hypot(d.position.x - x, d.position.y - y) < Math.hypot(best.position.x - x, best.position.y - y) ? d : best);
  }

  /** 下一步要飛向哪裡：有路就沿路走，被包住了就直接撞過去 */
  private aim(x: number, y: number): Point {
    const dog = this.nearestDog(x, y).position;
    let at = this.cellOf(x, y);
    if (this.field[at] >= 0 && this.field[at] <= 3) return [dog.x, dog.y];
    let found = false;
    for (let hop = 0; hop < 2; hop++) {
      const col = at % COLS;
      let best = at;
      let value = this.field[at] < 0 ? Infinity : this.field[at];
      for (const dr of [-1, 0, 1]) {
        for (const dc of [-1, 0, 1]) {
          const next = at + dr * COLS + dc;
          if (col + dc < 0 || col + dc >= COLS || next < 0 || next >= this.field.length) continue;
          const v = this.field[next];
          if (v >= 0 && v < value) {
            best = next;
            value = v;
          }
        }
      }
      if (best === at) break;
      at = best;
      found = true;
    }
    if (!found) return [dog.x, dog.y];
    return [(at % COLS + 0.5) * CELL, GRID_TOP + (Math.floor(at / COLS) + 0.5) * CELL];
  }

  private steer(): void {
    for (const bee of this.bees) {
      const { x, y } = bee.position;
      const [tx, ty] = this.aim(x, y);
      const d = Math.hypot(tx - x, ty - y) || 1;
      const v = this.M.Body.getVelocity(bee);
      this.M.Body.setVelocity(bee, {
        x: v.x * 0.84 + ((tx - x) / d) * BEE_SPEED * 0.16 + (this.rng() - 0.5) * 1.1,
        y: v.y * 0.84 + ((ty - y) / d) * BEE_SPEED * 0.16 + (this.rng() - 0.5) * 1.1,
      });
    }
  }

  private spawn(): void {
    const next = this.queue.shift();
    if (!next) return;
    this.bees.push(this.add(this.M.Bodies.circle(
      next[0] + (this.rng() - 0.5) * 30, next[1] + (this.rng() - 0.5) * 30, BEE_R,
      { density: 0.0012, friction: 0, frictionAir: 0.02, restitution: 0.4 }, 10)));
  }

  /** 前進一個畫面（1/60 秒） */
  step(): void {
    if (this.status !== 'run') return;
    if (this.frame % SPAWN_EVERY === 0) this.spawn();
    if (this.frame % FIELD_EVERY === 0) this.updateField();
    this.steer();
    const g = this.engine.gravity;
    for (let i = 0; i < SUBSTEPS; i++) {
      for (const bee of this.bees) bee.force.y -= bee.mass * g.y * g.scale;
      this.M.Engine.update(this.engine, FRAME_MS / SUBSTEPS);
      this.judge();
      if (this.status !== 'run') return;
    }
    this.frame++;
    if (this.frame >= SURVIVE_FRAMES) this.status = 'win';
  }

  private judge(): void {
    const near = (a: Body, b: Body, d: number) =>
      (a.position.x - b.position.x) ** 2 + (a.position.y - b.position.y) ** 2 <= d * d;
    for (const dog of this.dogs) {
      if (this.bees.some((b) => near(dog, b, DOG_R + BEE_R + 0.5))) this.fail('狗狗被蜜蜂螫了');
      else if (this.rocks.some((r) => near(dog, r.body, DOG_R + r.r + 0.5))) this.fail('狗狗被石頭砸到了');
      else if (dog.position.y > LAVA_Y - DOG_R) this.fail('狗狗掉進岩漿了');
    }
  }

  private fail(reason: string): void {
    this.status = 'lose';
    this.reason = reason;
  }

  get hives(): LevelDef['hives'] {
    return this.def.hives;
  }
}
