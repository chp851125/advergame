import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst } from '../../core/art';
import { GAME_WIDTH, Palette } from '../../core/Palette';
import { TAP_SLOP, addText } from '../../core/ui';
import {
  type HoleView, type ItemView, createHole, createItem, drawFloor, drawGate, drawWall, paintBadge, paintHole,
} from './art';
import {
  type Board, LEVELS, PILL, THRESHOLDS, TIERS, canEat, eat, edibles, gateLimit, isCleared, isItem, levelOf,
  parseLevel, pathTo, reach,
} from './levels';

const CELL = 96;
const BOARD_Y = 725;
const STEP_MS = 55;
const SWALLOW_MS = 220;
const WIN_DELAY_MS = 500;
const BAR_W = 520;
const BAR_Y = 1235;

interface Snapshot {
  pos: number;
  points: number;
  cell: number;
  kind: string;
}

export class BlackholeScene extends BaseGameScene {
  private board!: Board;
  private cells: string[] = [];
  private pos = 0;
  private points = 0;
  private history: Snapshot[] = [];
  private items = new Map<number, ItemView>();
  private hole!: HoleView;
  private gates!: Phaser.GameObjects.Graphics;
  private bar!: Phaser.GameObjects.Graphics;
  private barText!: Phaser.GameObjects.Text;
  private message!: Phaser.GameObjects.Text;
  private hint = '';
  private busy = false;
  private solved = false;

  constructor() {
    super('blackhole', 'blackhole-play');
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

  protected supportsUndo(): boolean {
    return true;
  }

  protected undoLimit(): number {
    return 3;
  }

  protected canUndo(): boolean {
    return !this.busy && !this.solved && this.history.length > 0;
  }

  protected backScene(): { key: string; data?: object; label: string } {
    return { key: 'LevelGridScene', data: { id: this.gameDef.id, groupId: this.tier.id }, label: '選關' };
  }

  protected buildLevel(index: number): void {
    const offset = TIERS.slice(0, this.tierIndex).reduce((sum, t) => sum + t.count, 0);
    const def = LEVELS[offset + index];
    this.board = parseLevel(def);
    this.cells = [...this.board.cells];
    this.pos = this.board.start;
    this.points = 0;
    this.history = [];
    this.items = new Map();
    this.busy = false;
    this.solved = false;
    this.hint = def.hint;
    this.message = addText(this, GAME_WIDTH / 2, 255, def.hint, 28);
    this.createBoard();
    this.bar = this.add.graphics();
    this.barText = addText(this, GAME_WIDTH / 2, BAR_Y - 40, '', 28);
    this.refresh();
  }

  private center(i: number): { x: number; y: number } {
    const { cols, rows } = this.board;
    return {
      x: GAME_WIDTH / 2 + ((i % cols) - (cols - 1) / 2) * CELL,
      y: BOARD_Y + (Math.floor(i / cols) - (rows - 1) / 2) * CELL,
    };
  }

  private createBoard(): void {
    const { cols, rows } = this.board;
    const w = cols * CELL;
    const h = rows * CELL;
    const left = (GAME_WIDTH - w) / 2;
    const top = BOARD_Y - h / 2;
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.4).fillRoundedRect(left - 10, top - 10, w + 20, h + 26, 24);
    this.cells.forEach((c, i) => {
      const { x, y } = this.center(i);
      drawFloor(g, x, y, CELL, i % 2 === 0);
      if (c === '#') drawWall(g, x, y, CELL);
      if (isItem(c)) this.items.set(i, createItem(this, x, y, c));
    });
    this.gates = this.add.graphics().setDepth(15);
    this.cells.forEach((c, i) => {
      if (gateLimit(c) === 0) return;
      const { x, y } = this.center(i);
      addText(this, x, y, `≤${gateLimit(c)}`, 26, Palette.ink).setDepth(16).setStroke('#ffffff', 6);
    });
    const start = this.center(this.pos);
    this.hole = createHole(this, start.x, start.y);

    let down: { x: number; y: number } | undefined;
    this.add
      .zone(GAME_WIDTH / 2, BOARD_Y, w, h)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', (p: Phaser.Input.Pointer) => (down = { x: p.x, y: p.y }))
      .on('pointerup', (p: Phaser.Input.Pointer) => {
        if (down && Math.hypot(p.x - down.x, p.y - down.y) <= TAP_SLOP * 2) {
          const col = Phaser.Math.Clamp(Math.floor((p.x - left) / CELL), 0, cols - 1);
          const row = Phaser.Math.Clamp(Math.floor((p.y - top) / CELL), 0, rows - 1);
          this.tapCell(row * cols + col);
        }
        down = undefined;
      });
  }

  private tapCell(target: number): void {
    const c = this.cells[target];
    if (this.busy || this.solved || target === this.pos || c === '#') return;
    const item = this.items.get(target);
    if (item && !canEat(c, this.points)) {
      this.reject(item, `太大了！黑洞要等級 ${c} 才吞得下`);
      return;
    }
    const prev = reach(this.board, this.cells, this.pos, this.points);
    if (!prev.has(target)) {
      this.reject(item, '過不去：路被擋住，或窄門太窄');
      return;
    }
    this.busy = true;
    this.refreshUndoButton();
    const from = this.pos;
    this.pos = target;
    const path = pathTo(prev, target);
    // 吞物件時停在前一格，最後一步由吞噬動畫完成
    const walk = item ? path.slice(0, -1) : path;
    const finish = () => {
      if (item) this.swallow(from, target, item);
      else this.settle();
    };
    if (walk.length === 0) finish();
    else {
      this.tweens.chain({
        targets: this.hole.box,
        tweens: walk.map((i) => ({ ...this.center(i), duration: STEP_MS })),
        onComplete: finish,
      });
    }
  }

  private reject(item: ItemView | undefined, text: string): void {
    this.message.setText(text).setColor('#ffd43b');
    if (!item || this.tweens.isTweening(item.box)) return;
    this.tweens.add({ targets: item.box, x: item.box.x + 8, duration: 45, yoyo: true, repeat: 2 });
  }

  private swallow(from: number, target: number, item: ItemView): void {
    const kind = this.cells[target];
    const before = levelOf(this.points);
    this.history.push({ pos: from, points: this.points, cell: target, kind });
    this.cells[target] = '.';
    this.items.delete(target);
    this.points = eat(kind, this.points);
    const at = this.center(target);
    this.tweens.killTweensOf(item.box);
    item.box.setPosition(at.x, at.y);
    this.tweens.add({ targets: this.hole.box, x: at.x, y: at.y, duration: SWALLOW_MS * 0.6 });
    this.tweens.add({
      targets: item.box,
      scale: 0,
      angle: 300,
      delay: SWALLOW_MS * 0.4,
      duration: SWALLOW_MS,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        item.box.destroy();
        const level = levelOf(this.points);
        if (level !== before) {
          this.tweens.add({ targets: this.hole.box, scale: { from: 1.35, to: 1 }, duration: 240, ease: 'Back.easeOut' });
          if (level > before) burst(this, at.x, at.y, 'spark');
        }
        this.settle();
      },
    });
  }

  /** 移動或吞噬結束：更新畫面並判斷過關或卡住 */
  private settle(): void {
    this.busy = false;
    this.refresh();
    if (isCleared(this.cells)) {
      this.solved = true;
      this.time.delayedCall(WIN_DELAY_MS, () => this.win());
    } else if (edibles(this.board, this.cells, this.pos, this.points).length === 0) {
      this.message.setText('卡住了！按「復原」或「重新開始」').setColor('#ffd43b');
    }
    this.refreshUndoButton();
  }

  protected undo(): void {
    const last = this.history.pop();
    if (!last) return;
    this.cells[last.cell] = last.kind;
    this.pos = last.pos;
    this.points = last.points;
    const { x, y } = this.center(last.cell);
    this.items.set(last.cell, createItem(this, x, y, last.kind));
    const at = this.center(this.pos);
    this.hole.box.setPosition(at.x, at.y);
    this.refresh();
  }

  private refresh(): void {
    const level = levelOf(this.points);
    this.message.setText(this.hint).setColor('#ffffff');
    paintHole(this.hole, level);
    this.items.forEach((view) => paintBadge(view, view.kind === PILL || canEat(view.kind, this.points)));
    this.gates.clear();
    const { cols } = this.board;
    this.cells.forEach((c, i) => {
      const limit = gateLimit(c);
      if (limit === 0) return;
      const { x, y } = this.center(i);
      const vertical = this.cells[i - 1] === '#' || this.cells[i + 1] === '#' || i % cols === 0;
      drawGate(this.gates, x, y, CELL, limit, vertical, level <= limit);
    });
    this.refreshBar(level);
  }

  private refreshBar(level: number): void {
    const base = THRESHOLDS[level - 1];
    const next = THRESHOLDS[level] as number | undefined;
    const ratio = next === undefined ? 1 : (this.points - base) / (next - base);
    const left = (GAME_WIDTH - BAR_W) / 2;
    this.bar.clear();
    this.bar.fillStyle(Palette.shadow, 0.5).fillRoundedRect(left, BAR_Y - 11, BAR_W, 22, 11);
    if (ratio > 0) {
      this.bar.fillStyle(Palette.success, 1).fillRoundedRect(left, BAR_Y - 11, Math.max(22, BAR_W * ratio), 22, 11);
    }
    const rest = next === undefined ? '已經最大' : `再吞 ${next - this.points} 點升級`;
    this.barText.setText(`黑洞等級 ${level}　${rest}`);
  }
}
