import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst } from '../../core/art';
import { GAME_WIDTH, Palette, shade } from '../../core/Palette';
import { TAP_SLOP, addText } from '../../core/ui';
import {
  type RopeLevel, type State, TIERS, TUTORIAL_COUNT, apply, crossings, generateLevel, isWon,
} from './levels';
import { playSound } from '../../core/audio';

const COLORS = [0xff5a5a, 0x4f8cff, 0xffd43b, 0x3ecf8e, 0xb16cea, 0xff922b, 0xff8fc7];
const CENTER = { x: GAME_WIDTH / 2, y: 750 };
const RADIUS = { x: 280, y: 390 };
const PEG_R = 31;
const GRAB_R = 48;
const WIN_DELAY_MS = 800;

const HINTS = [
  '拖動繩頭到空洞（或點繩頭再點空洞），沒有交叉的繩子會自己解開',
  '有鉚釘的繩頭釘死了拔不動；繩子全部解開就過關',
];

interface Pt {
  x: number;
  y: number;
}

interface Snapshot {
  ends: State;
  left: number;
}

export class RopeUntangleScene extends BaseGameScene {
  private level!: RopeLevel;
  private ends: State = [];
  private left = 0;
  private history: Snapshot[] = [];
  private ropes!: Phaser.GameObjects.Graphics;
  private pegs!: Phaser.GameObjects.Graphics;
  private overlay!: Phaser.GameObjects.Graphics;
  private counter!: Phaser.GameObjects.Text;
  private message!: Phaser.GameObjects.Text;
  private selected?: number;
  private dragging = false;
  private done = false;

  constructor() {
    super('rope-untangle', 'rope-untangle-play');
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

  protected supportsUndo(): boolean {
    return true;
  }

  protected undoLimit(): number {
    return 3;
  }

  protected canUndo(): boolean {
    return !this.done && this.history.length > 0;
  }

  protected backScene(): { key: string; data?: object; label: string } {
    return { key: 'LevelGridScene', data: { id: this.gameDef.id, groupId: this.tier.id }, label: '選關' };
  }

  protected buildLevel(index: number): void {
    this.level = generateLevel(this.tier.id, index);
    this.ends = [...this.level.ends];
    this.left = this.level.moves;
    this.history = [];
    this.selected = undefined;
    this.dragging = false;
    this.done = false;

    const board = this.add.graphics();
    board.fillStyle(Palette.shadow, 0.35).fillEllipse(CENTER.x, CENTER.y + 12, RADIUS.x * 2 + 100, RADIUS.y * 2 + 100);
    board.fillStyle(0xf4e3c4, 1).fillEllipse(CENTER.x, CENTER.y, RADIUS.x * 2 + 100, RADIUS.y * 2 + 100);
    board.fillStyle(0xfff4dd, 1).fillEllipse(CENTER.x, CENTER.y, RADIUS.x * 2 - 90, RADIUS.y * 2 - 90);
    this.ropes = this.add.graphics().setDepth(10);
    this.pegs = this.add.graphics().setDepth(20);
    this.overlay = this.add.graphics().setDepth(30);
    this.counter = addText(this, GAME_WIDTH / 2, 205, '', 38);
    const hint = this.tier.id === 'easy' && index < TUTORIAL_COUNT ? HINTS[index] : '';
    this.message = addText(this, GAME_WIDTH / 2, 262, hint, 23, 0xffd43b);
    this.redraw();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.press(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.drag(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.release(p));
  }

  private hole(i: number): Pt {
    const a = -Math.PI / 2 + ((i + 0.5) / this.level.holes) * Math.PI * 2;
    return { x: CENTER.x + Math.cos(a) * RADIUS.x, y: CENTER.y + Math.sin(a) * RADIUS.y };
  }

  private holeAt(p: Pt): number | undefined {
    for (let i = 0; i < this.level.holes; i++) {
      const h = this.hole(i);
      if (Math.hypot(h.x - p.x, h.y - p.y) < GRAB_R) return i;
    }
    return undefined;
  }

  private strokeRope(g: Phaser.GameObjects.Graphics, a: Pt, b: Pt, color: number, alpha = 1): void {
    g.lineStyle(18, shade(color, -0.45), alpha).lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(12, color, alpha).lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(3, shade(color, 0.5), alpha * 0.8).lineBetween(a.x, a.y - 2, b.x, b.y - 2);
  }

  private redraw(): void {
    this.ropes.clear();
    const count = this.ends.length / 2;
    for (let i = 0; i < count; i++) {
      if (this.ends[2 * i] < 0) continue;
      this.strokeRope(this.ropes, this.hole(this.ends[2 * i]), this.hole(this.ends[2 * i + 1]), COLORS[i]);
    }
    for (const [i, j] of crossings(this.ends)) {
      const at = this.intersection(i, j);
      this.ropes.fillStyle(Palette.white, 1).fillCircle(at.x, at.y, 9);
      this.ropes.fillStyle(Palette.danger, 1).fillCircle(at.x, at.y, 6);
    }

    this.pegs.clear();
    for (let i = 0; i < this.level.holes; i++) {
      const { x, y } = this.hole(i);
      this.pegs.fillStyle(0xb08a5a, 1).fillCircle(x, y, PEG_R - 6);
      this.pegs.fillStyle(0x5c4326, 1).fillCircle(x, y + 2, PEG_R - 12);
    }
    this.ends.forEach((at, end) => {
      if (at < 0) return;
      const { x, y } = this.hole(at);
      const color = COLORS[Math.floor(end / 2)];
      this.pegs.fillStyle(Palette.shadow, 0.3).fillCircle(x, y + 6, PEG_R);
      this.pegs.fillStyle(shade(color, -0.35), 1).fillCircle(x, y + 3, PEG_R);
      this.pegs.fillStyle(color, 1).fillCircle(x, y, PEG_R - 2);
      if (this.level.pinned.includes(end)) {
        this.pegs.fillStyle(0x495170, 1).fillCircle(x, y, 18);
        this.pegs.fillStyle(0xdee2e6, 1).fillCircle(x, y, 14);
        this.pegs.lineStyle(4, 0x495170, 1).lineBetween(x - 8, y - 8, x + 8, y + 8).lineBetween(x - 8, y + 8, x + 8, y - 8);
      } else {
        this.pegs.fillStyle(Palette.white, 0.9).fillCircle(x, y, 10);
      }
    });

    this.counter.setText(`剩餘步數 ${this.left}`).setColor(this.left === 0 ? '#ff8787' : '#ffffff');
  }

  private intersection(i: number, j: number): Pt {
    const [a, b, c, d] = [2 * i, 2 * i + 1, 2 * j, 2 * j + 1].map((e) => this.hole(this.ends[e]));
    const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x))
      / ((b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x));
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  private movableEndAt(hole: number): number | undefined {
    const end = this.ends.indexOf(hole);
    return end < 0 ? undefined : end;
  }

  private press(p: Phaser.Input.Pointer): void {
    if (this.done) return;
    const hole = this.holeAt(p);
    if (hole === undefined) return;
    const end = this.movableEndAt(hole);
    if (end === undefined) return;
    if (this.level.pinned.includes(end)) {
      playSound('bump');
      this.say('這個繩頭釘死了，拔不動');
      this.cameras.main.shake(100, 0.004);
      return;
    }
    if (this.left <= 0) {
      this.say('步數用完了，試試復原或重新開始');
      return;
    }
    this.say('');
    this.selected = end;
    this.dragging = true;
    this.drawSelection();
  }

  private drag(p: Phaser.Input.Pointer): void {
    if (this.dragging && p.isDown && p.getDistance() > TAP_SLOP) this.drawSelection(p);
  }

  private release(p: Phaser.Input.Pointer): void {
    if (this.done || this.selected === undefined) return;
    const dragged = this.dragging && p.getDistance() > TAP_SLOP;
    this.dragging = false;
    const hole = this.holeAt(p);
    if (hole !== undefined && !this.ends.includes(hole)) {
      this.move(this.selected, hole);
    } else if (dragged) {
      this.select(undefined);
    }
  }

  private select(end?: number): void {
    this.selected = end;
    this.drawSelection();
  }

  /** 標出可插入的空洞；拖曳時畫出預覽繩 */
  private drawSelection(pointer?: Pt): void {
    this.overlay.clear();
    if (this.selected === undefined) return;
    const from = this.hole(this.ends[this.selected]);
    this.overlay.lineStyle(6, Palette.white, 1).strokeCircle(from.x, from.y, PEG_R + 6);
    this.overlay.lineStyle(3, Palette.ink, 0.8).strokeCircle(from.x, from.y, PEG_R + 11);
    const target = pointer && this.holeAt(pointer);
    for (let i = 0; i < this.level.holes; i++) {
      if (this.ends.includes(i)) continue;
      const { x, y } = this.hole(i);
      this.overlay.lineStyle(6, Palette.success, 1).strokeCircle(x, y, i === target ? PEG_R + 12 : PEG_R);
    }
    if (!pointer) return;
    const valid = target !== undefined && !this.ends.includes(target);
    const to = valid ? this.hole(target) : pointer;
    const color = COLORS[Math.floor(this.selected / 2)];
    this.strokeRope(this.overlay, this.hole(this.ends[this.selected ^ 1]), to, color, 0.6);
    this.overlay.fillStyle(color, 0.9).fillCircle(to.x, to.y, PEG_R - 4);
  }

  private move(end: number, hole: number): void {
    this.history.push({ ends: this.ends, left: this.left });
    const moved = [...this.ends];
    moved[end] = hole;
    const result = apply(this.ends, { end, hole });
    this.ends = result.ends;
    this.left--;
    playSound(result.freed.length > 0 ? 'success' : 'pop');
    this.select(undefined);
    this.redraw();
    result.freed.forEach((rope) => this.vanish(this.hole(moved[2 * rope]), this.hole(moved[2 * rope + 1]), COLORS[rope]));
    this.refreshUndoButton();
    if (isWon(this.ends)) {
      this.done = true;
      this.refreshUndoButton();
      burst(this, CENTER.x, CENTER.y, 'spark');
      this.time.delayedCall(WIN_DELAY_MS, () => this.win());
    } else if (this.left === 0) {
      this.say('步數用完了，試試復原或重新開始');
    }
  }

  private vanish(a: Pt, b: Pt, color: number): void {
    const g = this.add.graphics().setDepth(40);
    this.strokeRope(g, a, b, color);
    this.tweens.add({ targets: g, alpha: 0, y: -40, duration: 450, ease: 'Cubic.easeIn', onComplete: () => g.destroy() });
    burst(this, (a.x + b.x) / 2, (a.y + b.y) / 2, 'spark');
  }

  protected undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.ends = previous.ends;
    this.left = previous.left;
    this.say('');
    this.select(undefined);
    this.redraw();
  }

  private say(text: string): void {
    this.message.setText(text);
  }
}
