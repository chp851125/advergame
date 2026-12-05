import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst } from '../../core/art';
import { GAME_WIDTH, Palette } from '../../core/Palette';
import { type Pt, centroid, dist, rotateAbout, rotateSegs } from '../../core/plate';
import { WOOD, drawPlate, drawScrew, dropPlate, turnPlate } from '../../core/screwArt';
import { TAP_SLOP, addText } from '../../core/ui';
import {
  PLATE_HALF, type PlateState, type PuzzleLevel, SCREW_R, type State, type Swing, TIERS, TUTORIAL_COUNT,
  cloneState, generateLevel, initialState, isOpen, isWon, move, moves,
} from './levels';
import { playSound } from '../../core/audio';

const TAP_RADIUS = 42;
const FLY_MS = 200;
const SWING_MS = 260;
const WIN_DELAY_MS = 750;
const SCREW_COLOR = 0xb9c2d6;
const SELECT_COLOR = 0xffd43b;
/** 觸控拖曳時螺絲浮在手指上方，才看得到 */
const TOUCH_LIFT = 70;

const HINTS = [
  '把螺絲拖到空孔；木板上的螺絲全拆掉就會掉落',
  '只剩一顆螺絲的木板會往下擺，擺開後露出新的空孔',
  '螺絲插進對齊的板孔會再釘住木板，也能擋住擺盪',
];

export class ScrewPuzzleScene extends BaseGameScene {
  private level!: PuzzleLevel;
  private state!: State;
  private history: State[] = [];
  private plates: (Phaser.GameObjects.Graphics | undefined)[] = [];
  private screws = new Map<number, Phaser.GameObjects.Container>();
  private marks!: Phaser.GameObjects.Graphics;
  private message!: Phaser.GameObjects.Text;
  private selected?: number;
  private guide!: Phaser.GameObjects.Graphics;
  private press?: { hole: number; x: number; y: number; dragging: boolean };
  private busy = false;
  private done = false;

  constructor() {
    super('screw-puzzle', 'screw-puzzle-play');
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
    return !this.done && !this.busy && this.history.length > 0;
  }

  protected backScene(): { key: string; data?: object; label: string } {
    return { key: 'LevelGridScene', data: { id: this.gameDef.id, groupId: this.tier.id }, label: '選關' };
  }

  protected buildLevel(index: number): void {
    this.level = generateLevel(this.tier.id, index);
    this.state = initialState(this.level);
    this.history = [];
    this.plates = [];
    this.screws = new Map();
    this.selected = undefined;
    this.press = undefined;
    this.busy = false;
    this.done = false;
    const hint = this.tier.id === 'easy' && index < TUTORIAL_COUNT ? HINTS[index] : '把所有木板拆下來';
    addText(this, GAME_WIDTH / 2, 255, hint, 26).setAlpha(0.9);
    this.message = addText(this, GAME_WIDTH / 2, 1215, '', 28).setColor('#ffd43b');
    this.createWall();
    this.marks = this.add.graphics().setDepth(45);
    this.guide = this.add.graphics().setDepth(70);
    this.createBoard();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.pressDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.drag(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.release(p));
    this.input.on('pointerupoutside', () => this.cancelDrag());
  }

  private createWall(): void {
    const g = this.add.graphics().setDepth(-1);
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(40, 320, 640, 850, 36);
    for (const h of this.level.holes) {
      g.fillStyle(Palette.white, 0.35).fillCircle(h.x, h.y, 20);
      g.fillStyle(Palette.shadow, 1).fillCircle(h.x, h.y + 2, 14);
    }
  }

  private drawStatePlate(plate: PlateState, index: number): Phaser.GameObjects.Graphics {
    return drawPlate(this, plate.segs, PLATE_HALF, WOOD[index % WOOD.length], plate.holes).setDepth(index);
  }

  private createBoard(): void {
    this.plates.forEach((g) => g?.destroy());
    this.screws.forEach((view) => view.destroy());
    this.screws.clear();
    this.plates = this.state.plates.map((p, i) => (p.fallen ? undefined : this.drawStatePlate(p, i)));
    this.state.filled.forEach((has, i) => {
      if (has) this.addScrew(i);
    });
    this.drawMarks();
  }

  private addScrew(hole: number): void {
    const { x, y } = this.level.holes[hole];
    this.screws.set(hole, drawScrew(this, x, y, SCREW_R, SCREW_COLOR).setDepth(50));
  }

  /** 被木板擋住的牆孔畫虛影；選了螺絲後標出可插的孔 */
  private drawMarks(): void {
    this.marks.clear();
    this.level.holes.forEach((h, i) => {
      if (this.state.filled[i]) return;
      const open = isOpen(this.level, this.state, i);
      if (!open) {
        this.marks.lineStyle(3, Palette.white, 0.45).strokeCircle(h.x, h.y, 12);
      } else if (this.selected !== undefined) {
        this.marks.lineStyle(6, Palette.success, 1).strokeCircle(h.x, h.y, 24);
      }
    });
    if (this.selected !== undefined) {
      const h = this.level.holes[this.selected];
      this.marks.fillStyle(SELECT_COLOR, 0.9).fillCircle(h.x, h.y, SCREW_R + 8);
    }
  }

  /** 指定位置上的牆孔，沒有則為 -1 */
  private holeAt(p: Pt): number {
    let hole = -1;
    let best = TAP_RADIUS;
    this.level.holes.forEach((h, i) => {
      const d = dist(h, p);
      if (d < best) {
        best = d;
        hole = i;
      }
    });
    return hole;
  }

  private pressDown(p: Phaser.Input.Pointer): void {
    if (this.done || this.busy) return;
    const hole = this.holeAt(p);
    this.press = hole >= 0 && this.state.filled[hole] ? { hole, x: p.x, y: p.y, dragging: false } : undefined;
  }

  private dragPoint(p: Phaser.Input.Pointer): Pt {
    return { x: p.x, y: p.y - (p.wasTouch ? TOUCH_LIFT : 0) };
  }

  /** 按住螺絲移動超過門檻即拿起，不必先點選 */
  private drag(p: Phaser.Input.Pointer): void {
    const press = this.press;
    if (!press || !p.isDown || this.done || this.busy) return;
    if (!press.dragging) {
      if (Math.hypot(p.x - press.x, p.y - press.y) <= TAP_SLOP) return;
      press.dragging = true;
      this.message.setText('');
      this.select(press.hole);
      this.screws.get(press.hole)?.setDepth(80).setScale(1.3);
    }
    const at = this.dragPoint(p);
    this.screws.get(press.hole)?.setPosition(at.x, at.y);
    this.drawGuide(press.hole, at);
  }

  /** 拖曳中：原孔到螺絲的連線，以及目前指到的孔能不能插 */
  private drawGuide(from: number, at: Pt): void {
    const start = this.level.holes[from];
    const over = this.holeAt(at);
    const target = over >= 0 && over !== from ? this.level.holes[over] : undefined;
    const open = target !== undefined && isOpen(this.level, this.state, over);
    const color = !target ? SELECT_COLOR : open ? Palette.success : Palette.danger;
    this.guide.clear();
    const dots = Math.floor(dist(start, at) / 24);
    for (let i = 1; i < dots; i++) {
      this.guide.fillStyle(color, 0.9)
        .fillCircle(start.x + ((at.x - start.x) * i) / dots, start.y + ((at.y - start.y) * i) / dots, 5);
    }
    if (!target) return;
    this.guide.fillStyle(color, 0.35).fillCircle(target.x, target.y, 44);
    this.guide.lineStyle(7, color, 1).strokeCircle(target.x, target.y, 44);
    if (open) return;
    this.guide.lineBetween(target.x - 22, target.y - 22, target.x + 22, target.y + 22);
    this.guide.lineBetween(target.x - 22, target.y + 22, target.x + 22, target.y - 22);
  }

  /** 螺絲放回原孔 */
  private cancelDrag(): void {
    const press = this.press;
    this.press = undefined;
    if (!press?.dragging) return;
    this.guide.clear();
    const home = this.level.holes[press.hole];
    this.screws.get(press.hole)?.setPosition(home.x, home.y).setDepth(50);
    this.select(undefined);
  }

  private release(p: Phaser.Input.Pointer): void {
    const press = this.press;
    if (!press?.dragging) {
      this.press = undefined;
      this.tap(p);
      return;
    }
    const to = this.holeAt(this.dragPoint(p));
    if (this.done || this.busy || to < 0 || to === press.hole || !isOpen(this.level, this.state, to)) {
      if (to >= 0 && to !== press.hole) {
        playSound('bump');
        this.message.setText(this.state.filled[to] ? '這個孔已經有螺絲了' : '這個孔被木板擋住了');
      }
      this.cancelDrag();
      return;
    }
    this.press = undefined;
    this.guide.clear();
    this.moveScrew(press.hole, to);
  }

  private tap(p: Phaser.Input.Pointer): void {
    if (this.done || this.busy) return;
    const hole = this.holeAt(p);
    if (hole < 0) return;
    this.message.setText('');
    if (this.state.filled[hole]) {
      this.select(this.selected === hole ? undefined : hole);
    } else if (this.selected === undefined) {
      this.message.setText('先點一顆螺絲');
    } else if (!isOpen(this.level, this.state, hole)) {
      playSound('bump');
      this.message.setText('這個孔被木板擋住了');
    } else {
      this.moveScrew(this.selected, hole);
    }
  }

  private select(hole: number | undefined): void {
    if (this.selected !== undefined) this.screws.get(this.selected)?.setScale(1);
    this.selected = hole;
    if (hole !== undefined) this.screws.get(hole)?.setScale(1.15);
    this.drawMarks();
  }

  private moveScrew(from: number, to: number): void {
    const view = this.screws.get(from)!;
    this.select(undefined);
    playSound('screw');
    view.setDepth(50);
    this.history.push(cloneState(this.state));
    const before = cloneState(this.state);
    const log: Swing[] = [];
    move(this.level, this.state, from, to, log);
    this.busy = true;
    this.marks.clear();
    this.refreshUndoButton();
    this.screws.delete(from);
    this.screws.set(to, view);
    const target = this.level.holes[to];
    this.tweens.add({
      targets: view,
      x: target.x,
      y: target.y,
      angle: view.angle + 360,
      duration: FLY_MS,
      ease: 'Cubic.easeOut',
      onComplete: () => this.animatePlates(before, log),
    });
  }

  /** 依序播放各板的擺盪，再讓沒有螺絲的板掉落 */
  private animatePlates(before: State, log: Swing[]): void {
    let longest = 0;
    this.state.plates.forEach((plate, i) => {
      if (before.plates[i].fallen) return;
      const swings = log.filter((s) => s.plate === i);
      let segs = before.plates[i].segs;
      let holes: Pt[] = before.plates[i].holes;
      let delay = 0;
      for (const swing of swings) {
        const from = { segs, holes };
        segs = rotateSegs(segs, swing.pivot, swing.angle);
        holes = holes.map((h) => rotateAbout(h, swing.pivot, swing.angle));
        this.swingPlate(i, from, swing, delay);
        delay += SWING_MS;
      }
      if (plate.fallen) {
        this.time.delayedCall(delay, () => {
          const g = this.plates[i];
          if (!g) return;
          this.plates[i] = undefined;
          playSound('drop');
          dropPlate(this, g, centroid(segs));
        });
      }
      longest = Math.max(longest, delay);
    });
    this.time.delayedCall(longest, () => this.afterMove());
  }

  private swingPlate(index: number, from: { segs: PlateState['segs']; holes: Pt[] }, swing: Swing, delay: number): void {
    const t = { angle: 0 };
    this.time.delayedCall(delay, () => {
      this.plates[index]?.destroy();
      const g = this.drawStatePlate({ ...from, fallen: false }, index);
      this.plates[index] = g;
      this.tweens.add({
        targets: t,
        angle: swing.angle,
        duration: SWING_MS - 20,
        ease: 'Quad.easeIn',
        onUpdate: () => {
          if (g.active) turnPlate(g, swing.pivot, t.angle);
        },
        onComplete: () => {
          if (!g.active) return;
          this.plates[index] = drawPlate(this, rotateSegs(from.segs, swing.pivot, swing.angle), PLATE_HALF,
            WOOD[index % WOOD.length], from.holes.map((h) => rotateAbout(h, swing.pivot, swing.angle))).setDepth(index);
          g.destroy();
        },
      });
    });
  }

  private afterMove(): void {
    this.busy = false;
    this.drawMarks();
    if (isWon(this.state)) {
      this.done = true;
      this.marks.clear();
      burst(this, GAME_WIDTH / 2, 700, 'spark');
      this.time.delayedCall(WIN_DELAY_MS, () => this.win());
    } else if (moves(this.level, this.state).length === 0) {
      this.message.setText('沒有空孔可以插了，試試復原或重新開始');
    }
    this.refreshUndoButton();
  }

  protected undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.state = previous;
    this.selected = undefined;
    this.press = undefined;
    this.guide.clear();
    this.message.setText('');
    this.createBoard();
  }
}
