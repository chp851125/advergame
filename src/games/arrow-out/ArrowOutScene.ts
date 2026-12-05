import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst } from '../../core/art';
import { GAME_WIDTH, Palette } from '../../core/Palette';
import { addText } from '../../core/ui';
import {
  type Arrow, type ArrowLevel, LIVES, TIERS, TUTORIAL_COUNT, blocker, cellAt, generateLevel, ray,
} from './levels';
import { playSound } from '../../core/audio';

const COLORS = [0x4f8cff, 0xff5d8f, 0x20a4a0, 0x845ef7, 0xf08c00, 0x37a85a];
const BOARD = { x: 40, y: 300, w: 640, h: 900 };
const MAX_CELL = 96;
const SLIDE_SPEED = 2.2; // 每毫秒像素
const WIN_DELAY_MS = 600;

const HINTS = [
  '點箭頭讓它沿著箭頭方向滑出去，全部清空就過關',
  '箭頭前方整條路都不能有別的箭頭；點錯會扣一顆心',
];

interface Pt {
  x: number;
  y: number;
}

/** 折線上距起點 from 到 to 的一段 */
function slice(path: Pt[], from: number, to: number): Pt[] {
  const out: Pt[] = [];
  let walked = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const at = (d: number) => ({ x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len });
    if (walked + len >= from && walked <= to) {
      if (out.length === 0) out.push(at(Math.max(0, from - walked)));
      out.push(at(Math.min(len, to - walked)));
    }
    walked += len;
  }
  return out;
}

export class ArrowOutScene extends BaseGameScene {
  private level!: ArrowLevel;
  private removed: boolean[] = [];
  private views: Phaser.GameObjects.Graphics[] = [];
  private hearts!: Phaser.GameObjects.Graphics;
  private counter!: Phaser.GameObjects.Text;
  private lives = LIVES;
  private cell = 0;
  private origin: Pt = { x: 0, y: 0 };
  private done = false;

  constructor() {
    super('arrow-out', 'arrow-out-play');
  }

  private get tier() {
    return TIERS.find((t) => t.id === this.groupId) ?? TIERS[0];
  }

  protected getTotalLevels(): number {
    return this.tier.count;
  }

  protected getLevelText(): string {
    return `${this.tier.name} 第 ${this.levelIndex + 1} 關`;
  }

  protected backScene(): { key: string; data?: object; label: string } {
    return { key: 'LevelGridScene', data: { id: this.gameDef.id, groupId: this.tier.id }, label: '選關' };
  }

  protected buildLevel(index: number): void {
    this.level = generateLevel(this.tier.id, index);
    this.removed = this.level.arrows.map(() => false);
    this.lives = LIVES;
    this.done = false;

    const { cols, rows } = this.level;
    this.cell = Math.min(MAX_CELL, BOARD.w / cols, BOARD.h / rows);
    this.origin = {
      x: GAME_WIDTH / 2 - ((cols - 1) * this.cell) / 2,
      y: BOARD.y + BOARD.h / 2 - ((rows - 1) * this.cell) / 2,
    };
    const w = cols * this.cell + 20;
    const h = rows * this.cell + 20;
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect((GAME_WIDTH - w) / 2, BOARD.y + (BOARD.h - h) / 2 + 10, w, h, 28);
    g.fillStyle(0xf4f6ff, 1).fillRoundedRect((GAME_WIDTH - w) / 2, BOARD.y + (BOARD.h - h) / 2, w, h, 28);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const p = this.point({ x, y });
        g.fillStyle(Palette.neutral, 0.25).fillCircle(p.x, p.y, 3);
      }
    }

    this.views = this.level.arrows.map((arrow, i) => {
      const view = this.add.graphics().setDepth(10);
      this.drawArrow(view, arrow.cells.map((c) => this.point(c)), arrow.dir, COLORS[i % COLORS.length]);
      return view;
    });

    this.hearts = this.add.graphics();
    this.counter = addText(this, GAME_WIDTH - 130, 200, '', 30);
    const hint = this.tier.id === 'easy' && index < TUTORIAL_COUNT ? HINTS[index] : '';
    addText(this, GAME_WIDTH / 2, 260, hint, 24, 0xffd43b);
    this.refreshStatus();
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.tap(p));
  }

  private point(c: Pt): Pt {
    return { x: this.origin.x + c.x * this.cell, y: this.origin.y + c.y * this.cell };
  }

  private drawArrow(g: Phaser.GameObjects.Graphics, points: Pt[], dir: Pt, color: number): void {
    g.clear();
    if (points.length < 2) return;
    const width = this.cell * 0.28;
    const head = points[points.length - 1];
    g.lineStyle(width, color, 1).beginPath();
    g.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach((p) => g.lineTo(p.x, p.y));
    g.strokePath();
    g.fillStyle(color, 1);
    points.slice(0, -1).forEach((p) => g.fillCircle(p.x, p.y, width / 2));
    const tip = this.cell * 0.4;
    const side = this.cell * 0.32;
    const back = { x: head.x - dir.x * this.cell * 0.08, y: head.y - dir.y * this.cell * 0.08 };
    g.fillTriangle(
      head.x + dir.x * tip, head.y + dir.y * tip,
      back.x - dir.y * side, back.y + dir.x * side,
      back.x + dir.y * side, back.y - dir.x * side,
    );
  }

  private refreshStatus(): void {
    this.hearts.clear();
    for (let i = 0; i < LIVES; i++) {
      const x = 90 + i * 62;
      const color = i < this.lives ? Palette.danger : Palette.neutral;
      this.hearts.fillStyle(color, i < this.lives ? 1 : 0.5)
        .fillCircle(x - 11, 193, 13).fillCircle(x + 11, 193, 13)
        .fillTriangle(x - 23, 198, x + 23, 198, x, 224);
    }
    this.counter.setText(`剩 ${this.removed.filter((r) => !r).length} 支`);
  }

  private tap(p: Phaser.Input.Pointer): void {
    if (this.done) return;
    const c = {
      x: Math.round((p.x - this.origin.x) / this.cell),
      y: Math.round((p.y - this.origin.y) / this.cell),
    };
    const index = cellAt(this.level, this.removed, c);
    if (index === undefined) return;
    const hit = blocker(this.level, this.removed, index);
    if (hit === undefined) this.slide(index);
    else this.bump(index, hit);
  }

  private slide(index: number): void {
    const arrow = this.level.arrows[index];
    this.removed[index] = true;
    playSound('slide');
    this.refreshStatus();
    this.animate(arrow, this.views[index], COLORS[index % COLORS.length]);
    if (this.removed.every(Boolean)) {
      this.done = true;
      burst(this, GAME_WIDTH / 2, BOARD.y + BOARD.h / 2, 'spark');
      this.time.delayedCall(WIN_DELAY_MS, () => this.win());
    }
  }

  private animate(arrow: Arrow, view: Phaser.GameObjects.Graphics, color: number): void {
    const body = arrow.cells.map((c) => this.point(c));
    const head = body[body.length - 1];
    const length = (arrow.cells.length - 1) * this.cell;
    const travel = (ray(this.level, arrow).length + arrow.cells.length + 1) * this.cell;
    const path = [...body, { x: head.x + arrow.dir.x * travel, y: head.y + arrow.dir.y * travel }];
    const t = { s: 0 };
    view.setDepth(20);
    this.tweens.add({
      targets: t,
      s: travel,
      duration: travel / SLIDE_SPEED,
      ease: 'Sine.easeIn',
      onUpdate: () => {
        this.drawArrow(view, slice(path, t.s, t.s + length), arrow.dir, color);
        view.setAlpha(1 - Math.max(0, t.s / travel - 0.6) * 2.5);
      },
      onComplete: () => view.destroy(),
    });
  }

  /** 點到被擋住的箭頭：往前撞一下、標出阻擋者並扣心 */
  private bump(index: number, hit: number): void {
    const view = this.views[index];
    if (this.tweens.isTweening(view)) return;
    const { dir } = this.level.arrows[index];
    playSound('bump');
    this.tweens.add({ targets: view, x: dir.x * 12, y: dir.y * 12, duration: 70, yoyo: true, repeat: 1 });
    const other = this.level.arrows[hit];
    const flash = this.add.graphics().setDepth(15);
    this.drawArrow(flash, other.cells.map((c) => this.point(c)), other.dir, Palette.danger);
    this.tweens.add({ targets: flash, alpha: 0, duration: 500, onComplete: () => flash.destroy() });
    this.cameras.main.shake(120, 0.006);
    this.lives--;
    this.refreshStatus();
    if (this.lives <= 0) {
      this.done = true;
      this.time.delayedCall(350, () => this.lose());
    }
  }
}
