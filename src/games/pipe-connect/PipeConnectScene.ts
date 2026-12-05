import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst } from '../../core/art';
import { GAME_WIDTH, Palette } from '../../core/Palette';
import { TAP_SLOP, addText } from '../../core/ui';
import { type PipeLevel, TIERS, flow, generateLevel, rotate } from './levels';
import { type TileView, createTile, drawLeak, paintTile } from './tile';
import { playSound } from '../../core/audio';

const BOARD_W = 690;
const BOARD_H = 880;
const BOARD_Y = 750;
const MAX_TILE = 150;
const TURN_MS = 110;
const WIN_DELAY_MS = 700;

const HINTS = [
  '點水管讓它轉動，把水從水源接出去',
  '每朵花都要喝到水，水管也不能有缺口',
  '所有水管都要通水：邊緣的開口一定接錯了',
];

export class PipeConnectScene extends BaseGameScene {
  private level!: PipeLevel;
  /** 各格累計順時針次數（不取餘數，旋轉動畫才會同方向） */
  private turns: number[] = [];
  private history: number[] = [];
  private views: TileView[] = [];
  private leaks!: Phaser.GameObjects.Graphics;
  private status!: Phaser.GameObjects.Text;
  private solved = false;

  constructor() {
    super('pipe-connect', 'pipe-connect-play');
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
    return !this.solved && this.history.length > 0;
  }

  protected backScene(): { key: string; data?: object; label: string } {
    return { key: 'LevelGridScene', data: { id: this.gameDef.id, groupId: this.tier.id }, label: '選關' };
  }

  protected buildLevel(index: number): void {
    this.level = generateLevel(this.tier.id, index);
    this.turns = [...this.level.turns];
    this.history = [];
    this.solved = false;
    const hint = this.tier.id === 'easy' ? HINTS[index] : undefined;
    addText(this, GAME_WIDTH / 2, 255, hint ?? '讓所有水管通水，而且沒有任何缺口', 28).setAlpha(0.9);
    this.status = addText(this, GAME_WIDTH / 2, 1235, '', 32);
    this.createBoard();
    this.leaks = this.add.graphics().setDepth(30);
    this.refreshWater();
  }

  private createBoard(): void {
    const { cols, rows, shapes, source } = this.level;
    const size = Math.min(MAX_TILE, Math.floor(BOARD_W / cols), Math.floor(BOARD_H / rows));
    const left = (GAME_WIDTH - cols * size) / 2 + size / 2;
    const top = BOARD_Y - (rows * size) / 2 + size / 2;
    const frame = this.add.graphics();
    frame.fillStyle(Palette.shadow, 0.4)
      .fillRoundedRect(left - size / 2 - 10, top - size / 2 - 10, cols * size + 20, rows * size + 24, 28);

    this.views = shapes.map((shape, i) => {
      const x = left + (i % cols) * size;
      const y = top + Math.floor(i / cols) * size;
      const view = createTile(this, x, y, size, shape, i === source);
      view.spin = this.turns[i] * 90;
      view.pipe.setAngle(view.spin);
      let down: { x: number; y: number } | undefined;
      this.add
        .zone(x, y, size, size)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', (p: Phaser.Input.Pointer) => (down = { x: p.x, y: p.y }))
        .on('pointerup', (p: Phaser.Input.Pointer) => {
          if (down && Math.hypot(p.x - down.x, p.y - down.y) <= TAP_SLOP * 2) this.tapTile(i);
          down = undefined;
        })
        .on('pointerout', () => (down = undefined));
      return view;
    });
  }

  private tapTile(i: number): void {
    if (this.solved) return;
    this.history.push(i);
    playSound('turn');
    this.turn(i, 1);
  }

  protected undo(): void {
    const i = this.history.pop();
    if (i !== undefined) this.turn(i, -1);
  }

  private turn(i: number, step: number): void {
    this.turns[i] += step;
    const view = this.views[i];
    this.tweens.killTweensOf(view);
    this.tweens.add({
      targets: view,
      spin: this.turns[i] * 90,
      duration: TURN_MS,
      ease: 'Sine.easeOut',
      onUpdate: () => view.pipe.setAngle(view.spin),
    });
    this.refreshWater();
    this.refreshUndoButton();
  }

  private refreshWater(): void {
    const { cols, rows, shapes, source } = this.level;
    const masks = shapes.map((s, i) => rotate(s, this.turns[i]));
    const { wet, leaks } = flow(masks, cols, rows, source);
    this.views.forEach((view, i) => {
      const bloomed = wet[i] && view.wet === false && view.icon && !view.isSource;
      paintTile(view, wet[i]);
      if (bloomed) {
        this.tweens.killTweensOf(view.icon!);
        this.tweens.add({ targets: view.icon, scale: { from: 1.35, to: 1 }, duration: 220, ease: 'Back.easeOut' });
      }
    });
    this.leaks.clear();
    leaks.forEach((leak) => drawLeak(this.leaks, this.views[leak.cell], leak.dir));
    const count = wet.filter(Boolean).length;
    this.status.setText(`通水 ${count} / ${wet.length}　缺口 ${leaks.length}`);
    if (count === wet.length && leaks.length === 0) this.finish();
  }

  private finish(): void {
    this.solved = true;
    this.views.forEach((view) => {
      if (view.icon && !view.isSource) burst(this, view.x, view.y, 'spark');
    });
    this.time.delayedCall(WIN_DELAY_MS, () => this.win());
  }
}
