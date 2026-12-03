import Phaser from 'phaser';
import { drawBlobHero, fillRoundedGradient } from '../../core/art';
import { BaseGameScene } from '../../core/BaseGameScene';
import { GAME_WIDTH, Palette, shade } from '../../core/Palette';
import { TAP_SLOP, addText } from '../../core/ui';
import { TOTAL_LEVELS, applyGate, generateLevel, type CrowdLevel, type Gate, type GateOp } from './levels';

const ROWS_TOP = 385;
const ROWS_BOTTOM = 975;
const ROW_WIDTH = 620;
const GATE_GAP = 20;
const GATE_MAX_H = 110;
const BOSS_Y = 255;
const START = { x: GAME_WIDTH / 2, y: 1090, bubbleY: 1010, scale: 1, bubbleScale: 1 };
const MAX_BLOBS = 40;
const DIM_ALPHA = 0.5;

const OP_COLOR: Record<GateOp, number> = {
  '+': Palette.primary,
  '*': Palette.success,
  '-': Palette.danger,
  '/': Palette.secondary,
};
const OP_LABEL: Record<GateOp, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

type Spot = typeof START;

export class CrowdGatesScene extends BaseGameScene {
  private level!: CrowdLevel;
  private count = 0;
  private step = 0;
  private busy = false;
  private history: { count: number; spot: Spot }[] = [];
  private spot: Spot = START;
  private gates: Phaser.GameObjects.Container[][] = [];
  private crowd!: Phaser.GameObjects.Container;
  private blobs: { index: number; hero: Phaser.GameObjects.Container }[] = [];
  private bubble!: Phaser.GameObjects.Container;
  private bubbleBg!: Phaser.GameObjects.Graphics;
  private bubbleText!: Phaser.GameObjects.Text;
  private boss!: Phaser.GameObjects.Container;

  constructor() {
    super('crowd-gates');
  }

  protected getTotalLevels(): number {
    return TOTAL_LEVELS;
  }

  protected supportsUndo(): boolean {
    return true;
  }

  protected canUndo(): boolean {
    return !this.busy && this.history.length > 0;
  }

  protected buildLevel(index: number): void {
    this.level = generateLevel(index);
    this.count = this.level.start;
    this.step = 0;
    this.busy = false;
    this.history = [];
    this.spot = START;
    this.createBoss();
    this.createGates();
    this.createCrowd();
    this.highlightRows();
  }

  protected undo(): void {
    const last = this.history.pop();
    if (!last) return;
    this.step--;
    this.count = last.count;
    this.spot = last.spot;
    this.crowd.setPosition(this.spot.x, this.spot.y).setScale(this.spot.scale);
    this.bubble.setPosition(this.spot.x, this.spot.bubbleY).setScale(this.spot.bubbleScale);
    this.updateCrowd();
    this.highlightRows();
  }

  private createBoss(): void {
    const x = GAME_WIDTH / 2;
    this.boss = drawBlobHero(this, x, BOSS_Y, Palette.danger, 1.25);
    const g = this.add.graphics();
    g.lineStyle(6, Palette.ink, 1).lineBetween(-28, -24, -7, -16).lineBetween(28, -24, 7, -16);
    const points = [[-26, -36], [-30, -66], [-13, -52], [0, -72], [13, -52], [30, -66], [26, -36]]
      .map(([px, py]) => new Phaser.Math.Vector2(px, py));
    g.fillStyle(0xffd43b, 1).fillPoints(points, true);
    g.lineStyle(3, shade(0xffd43b, -0.35), 1).strokePoints(points, true);
    this.boss.add(g);
    const label = this.add.graphics();
    label.fillStyle(Palette.shadow, 0.55).fillRoundedRect(x - 90, 320, 180, 52, 26);
    addText(this, x, 346, String(this.level.boss), 36);
  }

  private createGates(): void {
    const pitch = (ROWS_BOTTOM - ROWS_TOP) / this.level.rows.length;
    // 列數多時縮小閘門高度，讓所有列同時顯示
    const h = Math.min(GATE_MAX_H, Math.floor(pitch) - 8);
    this.gates = this.level.rows.map((row, r) => {
      const y = ROWS_BOTTOM - pitch * (r + 0.5);
      const w = (ROW_WIDTH - GATE_GAP * (row.length - 1)) / row.length;
      const left = (GAME_WIDTH - ROW_WIDTH) / 2;
      return row.map((gate, i) => this.createGate(gate, r, left + w / 2 + i * (w + GATE_GAP), y, w, h));
    });
  }

  private createGate(gate: Gate, row: number, x: number, y: number, w: number, h: number) {
    const color = OP_COLOR[gate.op];
    const radius = Math.min(24, h / 3);
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(-w / 2, -h / 2 + 7, w, h, radius);
    fillRoundedGradient(g, -w / 2, -h / 2, w, h, radius, shade(color, 0.25), shade(color, -0.1));
    g.lineStyle(4, Palette.white, 0.7).strokeRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, radius - 3);
    const text = addText(this, 0, 0, OP_LABEL[gate.op] + gate.v, Math.round(Math.min(52, h * 0.55)));
    text.setShadow(0, 3, 'rgba(0,0,0,0.35)', 2);
    const container = this.add.container(x, y, [g, text]);
    container.setSize(w, h).setInteractive({ useHandCursor: true });
    container.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.getDistance() <= TAP_SLOP) this.choose(row, gate, container);
    });
    return container;
  }

  private createCrowd(): void {
    // 葵花排列成圓形團簇，依 y 排序讓前排蓋住後排
    const spots = Array.from({ length: MAX_BLOBS }, (_, index) => {
      const r = 9 * Math.sqrt(index);
      const a = index * 2.39996;
      return { index, x: Math.cos(a) * r, y: Math.sin(a) * r * 0.65 };
    }).sort((a, b) => a.y - b.y);
    this.blobs = spots.map((s) => ({
      index: s.index,
      hero: drawBlobHero(this, s.x, s.y, s.index % 3 === 0 ? 0x74c0fc : Palette.primary, 0.3),
    }));
    this.crowd = this.add.container(START.x, START.y, this.blobs.map((b) => b.hero)).setDepth(100);
    this.bubbleBg = this.add.graphics();
    this.bubbleText = addText(this, 0, 0, '', 32, Palette.ink);
    this.bubble = this.add.container(START.x, START.bubbleY, [this.bubbleBg, this.bubbleText]).setDepth(101);
    this.updateCrowd();
  }

  private updateCrowd(): void {
    this.blobs.forEach((b) => b.hero.setVisible(b.index < this.count));
    this.bubbleText.setText(String(this.count));
    const w = Math.max(90, this.bubbleText.width + 36);
    this.bubbleBg.clear();
    this.bubbleBg.fillStyle(Palette.shadow, 0.3).fillRoundedRect(-w / 2, -19, w, 48, 24);
    this.bubbleBg.fillStyle(Palette.panel, 1).fillRoundedRect(-w / 2, -24, w, 48, 24);
  }

  private highlightRows(): void {
    this.gates.forEach((row, r) => {
      if (r < this.step) return;
      row.forEach((g) => g.setAlpha(r === this.step ? 1 : DIM_ALPHA).setScale(1));
    });
  }

  private choose(row: number, gate: Gate, target: Phaser.GameObjects.Container): void {
    if (this.busy || row !== this.step) return;
    this.busy = true;
    this.history.push({ count: this.count, spot: this.spot });
    this.refreshUndoButton();
    this.tweens.add({ targets: this.gates[row].filter((g) => g !== target), alpha: 0, scale: 0.8, duration: 250 });
    const spot: Spot = {
      x: target.x,
      y: target.y + target.height * 0.22,
      bubbleY: target.y - target.height * 0.22,
      scale: 0.55,
      bubbleScale: 0.8,
    };
    this.moveCrowd(spot, 350, () => this.resolve(gate));
  }

  private moveCrowd(spot: Spot, duration: number, onComplete: () => void): void {
    this.spot = spot;
    this.tweens.add({ targets: this.bubble, x: spot.x, y: spot.bubbleY, scale: spot.bubbleScale, duration,
      ease: 'Cubic.easeInOut' });
    this.tweens.add({ targets: this.crowd, x: spot.x, y: spot.y, scale: spot.scale, duration,
      ease: 'Cubic.easeInOut', onComplete });
  }

  private resolve(gate: Gate): void {
    const before = this.count;
    this.count = applyGate(before, gate);
    this.step++;
    this.updateCrowd();
    this.popDelta(this.count - before);
    if (this.count <= 0) {
      this.lose();
      return;
    }
    if (this.step >= this.level.rows.length) {
      this.charge();
      return;
    }
    this.busy = false;
    this.highlightRows();
    this.refreshUndoButton();
  }

  private popDelta(delta: number): void {
    const text = addText(this, this.spot.x + 80, this.spot.bubbleY, delta < 0 ? `−${-delta}` : `+${delta}`, 40,
      delta < 0 ? Palette.danger : Palette.success).setDepth(200);
    text.setStroke('#ffffff', 8);
    this.tweens.add({ targets: text, y: text.y - 70, alpha: 0, duration: 700, ease: 'Cubic.easeIn',
      onComplete: () => text.destroy() });
  }

  private charge(): void {
    const spot: Spot = { x: GAME_WIDTH / 2, y: 460, bubbleY: 405, scale: 0.9, bubbleScale: 1 };
    this.moveCrowd(spot, 600, () => {
      const won = this.count > this.level.boss;
      const loser = won ? this.boss : this.crowd;
      this.tweens.add({ targets: loser, scale: 0, angle: 180, duration: 200 });
      if (won) this.win();
      else this.lose();
    });
  }
}
