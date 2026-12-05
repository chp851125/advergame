import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst, drawBlobHero } from '../../core/art';
import { GAME_WIDTH, Palette } from '../../core/Palette';
import { addText } from '../../core/ui';
import { createPiece, createPin, drawLiquids, drawWalls, isLiquid } from './art';
import { FLOOR_Y } from './layout';
import { LEVELS, TIERS, hintFor } from './levels';
import { HERO_R, HERO_Y, type Kind, type MatterLib, type Piece, type Pin, Sim } from './sim';
import { playSound } from '../../core/audio';

const FRAME_MS = 1000 / 60;
const TAP_RADIUS = 34;
const KNOB_RADIUS = 46;
const RESULT_DELAY_MS = 550;
const BAR_W = 520;
const BAR_Y = 1225;

type View = ReturnType<typeof createPiece>;

export class PinPullScene extends BaseGameScene {
  private sim!: Sim;
  private views = new Map<Piece, { view: View; kind: Kind }>();
  private pinViews = new Map<string, Phaser.GameObjects.Container>();
  private liquids!: Phaser.GameObjects.Graphics;
  private message!: Phaser.GameObjects.Text;
  private bar!: Phaser.GameObjects.Graphics;
  private barText!: Phaser.GameObjects.Text;
  private hero!: Phaser.GameObjects.Container;
  private accumulator = 0;
  private shown = 0;
  private done = false;

  constructor() {
    super('pin-pull', 'pin-pull-play');
  }

  private get tierIndex(): number {
    return Math.max(0, TIERS.findIndex((t) => t.id === this.groupId));
  }

  private get tier() {
    return TIERS[this.tierIndex];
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
    const offset = TIERS.slice(0, this.tierIndex).reduce((sum, t) => sum + t.count, 0);
    const def = LEVELS[offset + index];
    const hint = hintFor(def, offset + index);
    const matter = (Phaser.Physics.Matter as unknown as { Matter: MatterLib }).Matter;
    this.sim = new Sim(matter, def);
    this.views = new Map();
    this.pinViews = new Map();
    this.accumulator = 0;
    this.shown = 0;
    this.done = false;
    this.message = addText(this, GAME_WIDTH / 2, 205, hint, 28);
    this.createRoom();
    this.liquids = this.add.graphics().setDepth(7);
    for (const pin of this.sim.pins) this.pinViews.set(pin.id, createPin(this, pin).setDepth(20));
    this.bar = this.add.graphics();
    this.barText = addText(this, GAME_WIDTH / 2, BAR_Y - 34, '', 28);
    this.syncViews();
    this.refreshBar();
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.tap(p.x, p.y));
  }

  private createRoom(): void {
    const { areas, walls, heroX, pit } = this.sim.layout;
    const back = this.add.graphics();
    back.fillStyle(Palette.shadow, 0.35);
    for (const area of areas) back.fillPoints(area.map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
    if (pit) {
      const x = pit === 'right' ? 465 : 255;
      back.fillStyle(0x2a1f1a, 0.8).fillRect(x - 96, 1060, 192, FLOOR_Y - 1069);
      addText(this, x, 1105, '廢料坑', 28).setAlpha(0.6);
    }
    drawWalls(this.add.graphics().setDepth(10), walls);
    this.hero = drawBlobHero(this, heroX, HERO_Y, Palette.accent, HERO_R / 44).setDepth(5);
  }

  private tap(x: number, y: number): void {
    if (this.done || !this.sim.canPull()) return;
    let best: Pin | undefined;
    let bestScore = 1;
    for (const pin of this.sim.pins) {
      const dx = pin.x2 - pin.x1;
      const dy = pin.y2 - pin.y1;
      const length = Math.hypot(dx, dy);
      const t = Phaser.Math.Clamp(((x - pin.x1) * dx + (y - pin.y1) * dy) / (length * length), 0, 1);
      const rod = Math.hypot(x - pin.x1 - dx * t, y - pin.y1 - dy * t) / TAP_RADIUS;
      const knob = Math.hypot(x - pin.x1 + (dx / length) * 40, y - pin.y1 + (dy / length) * 40) / KNOB_RADIUS;
      const score = Math.min(rod, knob);
      if (score < bestScore) {
        best = pin;
        bestScore = score;
      }
    }
    if (!best || !this.sim.pull(best.id)) return;
    this.message.setText('').setColor('#ffffff');
    this.slideOut(best);
  }

  private slideOut(pin: Pin): void {
    playSound('pin');
    const view = this.pinViews.get(pin.id);
    if (!view) return;
    const length = Math.hypot(pin.x2 - pin.x1, pin.y2 - pin.y1);
    this.tweens.add({
      targets: view,
      x: pin.x1 - ((pin.x2 - pin.x1) / length) * 120,
      y: pin.y1 - ((pin.y2 - pin.y1) / length) * 120,
      alpha: 0,
      duration: 220,
      ease: 'Cubic.easeIn',
      onComplete: () => view.destroy(),
    });
  }

  update(time: number, delta: number): void {
    drawLiquids(this.liquids, this.sim.pieces, time);
    if (this.done || this.sim.status !== 'moving') return;
    // 固定步長，畫面更新率不同結果也一致
    this.accumulator = Math.min(this.accumulator + delta, FRAME_MS * 4);
    while (this.accumulator >= FRAME_MS && this.sim.status === 'moving') {
      this.accumulator -= FRAME_MS;
      this.sim.step();
    }
    this.syncViews();
    if (this.sim.collected !== this.shown) {
      this.shown = this.sim.collected;
      playSound('coin');
      this.refreshBar();
      this.tweens.add({ targets: this.hero, scale: { from: 0.85, to: HERO_R / 44 }, duration: 160 });
    }
    this.checkStatus();
  }

  private checkStatus(): void {
    const { status, reason } = this.sim;
    if (status === 'moving') return;
    this.accumulator = 0;
    if (status === 'idle') {
      this.message.setText('接著拔哪一根？');
      return;
    }
    this.done = true;
    if (status === 'win') {
      burst(this, this.hero.x, this.hero.y, 'spark');
      this.time.delayedCall(RESULT_DELAY_MS, () => this.win());
    } else {
      this.message.setText(reason).setColor('#ffd43b');
      this.tweens.add({ targets: this.hero, angle: 90, duration: 250 });
      this.time.delayedCall(RESULT_DELAY_MS, () => this.lose());
    }
  }

  private syncViews(): void {
    const alive = new Set(this.sim.pieces);
    for (const [piece, entry] of this.views) {
      if (alive.has(piece) && entry.kind === piece.kind) continue;
      entry.view.destroy();
      this.views.delete(piece);
    }
    for (const piece of this.sim.pieces) {
      if (isLiquid(piece.kind)) continue;
      let entry = this.views.get(piece);
      if (!entry) {
        entry = { view: createPiece(this, piece.kind, piece.r), kind: piece.kind };
        this.views.set(piece, entry);
      }
      entry.view.setPosition(piece.body.position.x, piece.body.position.y);
    }
  }

  private refreshBar(): void {
    const { collected, need } = this.sim;
    const left = (GAME_WIDTH - BAR_W) / 2;
    const ratio = Math.min(1, collected / need);
    this.bar.clear();
    this.bar.fillStyle(Palette.shadow, 0.5).fillRoundedRect(left, BAR_Y - 11, BAR_W, 22, 11);
    if (ratio > 0) {
      this.bar.fillStyle(Palette.secondary, 1).fillRoundedRect(left, BAR_Y - 11, Math.max(22, BAR_W * ratio), 22, 11);
    }
    this.barText.setText(`寶藏 ${Math.min(collected, need)} / ${need}`);
  }
}
