/**
 * 拔針救人的物理規則（用 Phaser 內建的 Matter，但不依賴 Phaser 場景）。
 * 固定時間步長：同一關、同樣的拔針順序一定得到同樣結果。
 */
import type { Content, LevelDef, PinId, SlotId } from './levels';

export type Kind = 'gold' | 'water' | 'lava' | 'rock' | 'monster';

export interface Body {
  position: { x: number; y: number };
  velocity: { x: number; y: number };
  angle: number;
}

export interface Piece {
  kind: Kind;
  r: number;
  body: Body;
}

export interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Pin extends Line {
  id: PinId;
  body: Body;
}

export type Status = 'idle' | 'moving' | 'win' | 'lose';

export const BALL_R = 11;
export const WALL_T = 18;
export const PIN_T = 18;
export const HERO_R = 30;
/** 低於此高度即進入寶藏屋或廢料坑 */
const ROOM_Y = 1060;
const MONSTER_R = 36;
/** 一個畫面更新（1/60 秒）切成兩步，避免高速穿牆 */
const SUBSTEPS = 2;
const FRAME_MS = 1000 / 60;
const MAX_FRAMES = 240; // 4 秒後強制判定
const CALM_FRAMES = 30;
const CALM_SPEED = 0.45;
const NEED_RATIO = 0.7;
const SETTLE_FRAMES = 60;

const line = (x1: number, y1: number, x2: number, y2: number): Line => ({ x1, y1, x2, y2 });

/** 兩種井底共用的牆 */
const SHAFT: Line[] = [
  line(130, 270, 130, 640), line(590, 270, 590, 640),
  line(330, 270, 330, 640), line(390, 270, 390, 640), line(330, 640, 390, 640), line(330, 270, 390, 270),
  line(130, 640, 255, 780), line(590, 640, 465, 780),
  line(255, 780, 255, 880), line(465, 780, 465, 880),
];

const FLOORS: Record<LevelDef['floor'], Line[]> = {
  open: [line(255, 880, 255, 1150), line(465, 880, 465, 1150), line(255, 1150, 465, 1150)],
  split: [
    line(255, 880, 150, 1000), line(150, 1000, 150, 1150), line(150, 1150, 360, 1150),
    line(465, 880, 570, 1000), line(570, 1000, 570, 1150), line(360, 1150, 570, 1150),
    line(360, 960, 360, 1150),
  ],
};

export const PIN_LINES: Record<PinId, Line> = {
  a: line(122, 540, 336, 540),
  b: line(122, 410, 336, 410),
  c: line(598, 540, 384, 540),
  d: line(598, 410, 384, 410),
  m: line(244, 838, 362, 894),
  n: line(476, 838, 358, 894),
};

const SLOT_CENTER: Record<SlotId, { x: number; floor: number }> = {
  a: { x: 230, floor: 531 },
  b: { x: 230, floor: 401 },
  c: { x: 490, floor: 531 },
  d: { x: 490, floor: 401 },
  x: { x: 360, floor: 835 },
};

export const wallsOf = (def: LevelDef): Line[] => [...SHAFT, ...FLOORS[def.floor]];

export const heroStart = (def: LevelDef) => ({ x: def.floor === 'open' ? 360 : 205, y: 1150 - WALL_T / 2 - HERO_R });

// Matter 沒有隨 Phaser 匯出型別，這裡只描述用到的部分
// eslint-disable-next-line
export type MatterLib = any;

export class Sim {
  pieces: Piece[] = [];
  pins: Pin[] = [];
  status: Status = 'idle';
  collected = 0;
  readonly need: number;
  readonly total: number;
  reason = '';
  private readonly M: MatterLib;
  private readonly split: boolean;
  private readonly engine: MatterLib;
  private frames = 0;
  private calm = 0;

  constructor(M: MatterLib, def: LevelDef) {
    this.M = M;
    this.split = def.floor === 'split';
    this.engine = M.Engine.create({ positionIterations: 10, velocityIterations: 8 });
    this.engine.gravity.y = 1.5;
    for (const l of wallsOf(def)) this.addSegment(l, WALL_T);
    for (const id of def.pins) {
      this.pins.push({ id, ...PIN_LINES[id], body: this.addSegment(PIN_LINES[id], PIN_T) });
    }
    let total = 0;
    for (const [slot, entry] of Object.entries(def.slots) as [SlotId, [Content, number]][]) {
      const [content, count] = entry;
      const { x, floor } = SLOT_CENTER[slot];
      if (content === 'monster') {
        this.addPiece('monster', x, floor - MONSTER_R - 2, MONSTER_R, 0.003);
        continue;
      }
      if (content === 'gold') total += count;
      const perRow = 7;
      for (let i = 0; i < count; i++) {
        const row = Math.floor(i / perRow);
        const dx = ((i % perRow) - (perRow - 1) / 2) * (BALL_R * 2 + 1) + (row % 2 ? 4 : -4);
        this.addPiece(content, x + dx, floor - BALL_R - 1 - row * (BALL_R * 2), BALL_R, 0.001);
      }
    }
    this.total = total;
    this.need = Math.ceil(total * NEED_RATIO);
    // 開局先讓東西落定
    for (let i = 0; i < SETTLE_FRAMES * SUBSTEPS; i++) this.M.Engine.update(this.engine, FRAME_MS / SUBSTEPS);
  }

  private addSegment(l: Line, thickness: number): Body {
    const dx = l.x2 - l.x1;
    const dy = l.y2 - l.y1;
    const body = this.M.Bodies.rectangle(
      (l.x1 + l.x2) / 2, (l.y1 + l.y2) / 2, Math.hypot(dx, dy) + thickness / 2, thickness,
      { isStatic: true, angle: Math.atan2(dy, dx), friction: 0.02 },
    );
    this.M.Composite.add(this.engine.world, body);
    return body;
  }

  private addPiece(kind: Kind, x: number, y: number, r: number, density: number): Piece {
    const heavy = kind === 'monster';
    const body = this.M.Bodies.circle(x, y, r, {
      density,
      friction: heavy ? 0.5 : 0.01,
      frictionStatic: heavy ? 0.8 : 0.02,
      frictionAir: 0.02,
      restitution: 0.05,
      ...(heavy ? { inertia: Infinity } : {}),
    });
    this.M.Composite.add(this.engine.world, body);
    const piece = { kind, r, body };
    this.pieces.push(piece);
    return piece;
  }

  private remove(piece: Piece): void {
    this.M.Composite.remove(this.engine.world, piece.body);
    this.pieces.splice(this.pieces.indexOf(piece), 1);
  }

  canPull(): boolean {
    return this.status === 'idle';
  }

  pull(id: PinId): boolean {
    const index = this.pins.findIndex((p) => p.id === id);
    if (!this.canPull() || index < 0) return false;
    this.M.Composite.remove(this.engine.world, this.pins[index].body);
    this.pins.splice(index, 1);
    // 喚醒壓在插銷上的物體
    for (const p of this.pieces) this.M.Sleeping.set(p.body, false);
    this.status = 'moving';
    this.frames = 0;
    this.calm = 0;
    return true;
  }

  /** 前進一個畫面（1/60 秒） */
  step(): void {
    if (this.status !== 'moving') return;
    for (let i = 0; i < SUBSTEPS; i++) {
      this.M.Engine.update(this.engine, FRAME_MS / SUBSTEPS);
      this.react();
      if (this.judge()) return;
    }
    this.frames++;
    const still = this.pieces.every((p) => Math.hypot(p.body.velocity.x, p.body.velocity.y) < CALM_SPEED);
    this.calm = still && this.frames > 20 ? this.calm + 1 : 0;
    if (this.calm >= CALM_FRAMES || this.frames >= MAX_FRAMES) {
      if (this.collected >= this.need) this.status = 'win';
      else if (this.pins.length === 0) this.fail('寶藏拿不夠');
      else this.status = 'idle';
    }
  }

  private fail(reason: string): void {
    this.status = 'lose';
    this.reason = reason;
  }

  private touching(a: Piece, b: Piece, slack: number): boolean {
    const dx = a.body.position.x - b.body.position.x;
    const dy = a.body.position.y - b.body.position.y;
    return dx * dx + dy * dy <= (a.r + b.r + slack) ** 2;
  }

  private react(): void {
    this.quench();
    const lavas = this.pieces.filter((p) => p.kind === 'lava');
    if (lavas.length === 0) return;
    for (const p of [...this.pieces]) {
      const burns = p.kind === 'gold' || p.kind === 'monster';
      if (burns && lavas.some((q) => this.touching(p, q, 2))) this.remove(p);
    }
  }

  /** 岩漿碰到水：相連的整團一起反應，岩漿與水一對一抵銷，岩漿變石頭 */
  private quench(): void {
    const lavas = this.pieces.filter((p) => p.kind === 'lava');
    for (const first of lavas) {
      if (first.kind !== 'lava') continue;
      if (!this.pieces.some((q) => q.kind === 'water' && this.touching(first, q, 2))) continue;
      const cluster = [first];
      const seen = new Set(cluster);
      for (let head = 0; head < cluster.length; head++) {
        for (const q of this.pieces) {
          if (seen.has(q) || (q.kind !== 'lava' && q.kind !== 'water' && q.kind !== 'rock')) continue;
          if (!this.touching(cluster[head], q, 5)) continue;
          seen.add(q);
          cluster.push(q);
        }
      }
      const hot = cluster.filter((p) => p.kind === 'lava');
      const wet = cluster.filter((p) => p.kind === 'water');
      for (let i = 0; i < Math.min(hot.length, wet.length); i++) {
        hot[i].kind = 'rock';
        this.remove(wet[i]);
      }
    }
  }

  private inRoom(p: Piece): boolean {
    const { x, y } = p.body.position;
    return y > ROOM_Y && (!this.split || x < 360);
  }

  /** 掉進廢料坑的寶藏拿不回來 */
  private inPit(p: Piece): boolean {
    const { x, y } = p.body.position;
    return this.split && x > 360 && y > ROOM_Y;
  }

  private judge(): boolean {
    for (const p of [...this.pieces]) {
      if (!this.inRoom(p)) continue;
      if (p.kind === 'gold') {
        this.collected++;
        this.remove(p);
      } else if (p.kind === 'lava') this.fail('岩漿灌進寶藏屋了');
      else if (p.kind === 'monster') this.fail('主角被怪物抓到了');
      if (this.status === 'lose') return true;
    }
    const reachable = this.pieces.filter((p) => p.kind === 'gold' && !this.inPit(p)).length;
    // 寶藏夠了：沒有任何危險還在外面就立刻過關，否則等場面靜止
    const danger = this.pieces.some((p) => (p.kind === 'lava' || p.kind === 'monster') && !this.inPit(p));
    if (this.collected >= this.need) {
      if (!danger) this.status = 'win';
    } else if (this.collected + reachable < this.need) this.fail('寶藏不夠了');
    return this.status === 'win' || this.status === 'lose';
  }
}
