import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst } from '../../core/art';
import { GAME_WIDTH, Palette, shade } from '../../core/Palette';
import { type Pt, centroid, dist, rotateAbout, rotateSegs } from '../../core/plate';
import { WOOD, drawPlate, drawScrew, dropPlate, turnPlate } from '../../core/screwArt';
import { addText } from '../../core/ui';
import {
  ACTIVE_BOXES, BOX_SIZE, type BoxLevel, PLATE_HALF, SCREW_R, type State, TIERS, TUTORIAL_COUNT,
  accessible, canTake, cloneState, generateLevel, initialState, isStuck, isWon, pose, remaining, take,
} from './levels';
import { playSound } from '../../core/audio';

const COLORS = [0xff5a5a, 0x4f8cff, 0xffd43b, 0x3ecf8e, 0xb16cea, 0xff8fc7];
const TAP_RADIUS = 36;
const FLY_MS = 240;
const SWING_MS = 300;
const WIN_DELAY_MS = 800;
const BOX_Y = 265;
const BOX_X = [215, 435];
const BOX_W = 200;
const SLOT_GAP = 58;
const BUFFER_Y = 375;
const BUFFER_GAP = 66;

const HINTS = [
  '點螺絲拆下來，同色三顆裝滿一盒；全部拆光就過關',
  '上層木板擋住的螺絲拆不到，拆光螺絲木板就會掉落',
  '沒有同色盒子的螺絲會進暫存格，格子滿了就動彈不得',
];

interface PlateView {
  g: Phaser.GameObjects.Graphics;
  pivot: Pt;
  angle: number;
}

export class ScrewBoxScene extends BaseGameScene {
  private level!: BoxLevel;
  private state!: State;
  private history: State[] = [];
  private plates: (PlateView | undefined)[] = [];
  private screws = new Map<number, Phaser.GameObjects.Container>();
  private ghosts!: Phaser.GameObjects.Graphics;
  private panel!: Phaser.GameObjects.Container;
  private message!: Phaser.GameObjects.Text;
  private done = false;

  constructor() {
    super('screw-box', 'screw-box-play');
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
    this.state = initialState(this.level);
    this.history = [];
    this.plates = [];
    this.screws = new Map();
    this.done = false;
    const hint = this.tier.id === 'easy' && index < TUTORIAL_COUNT ? HINTS[index] : '';
    this.message = addText(this, GAME_WIDTH / 2, 437, hint, 24).setDepth(200);
    this.panel = this.add.container(0, 0).setDepth(100);
    this.ghosts = this.add.graphics().setDepth(55);
    this.createBoard();
    this.drawPanel();
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.tap(p));
  }

  private createBoard(): void {
    this.plates.forEach((view) => view?.g.destroy());
    this.screws.forEach((view) => view.destroy());
    this.screws.clear();
    this.plates = this.level.plates.map((plate, i) => {
      if (remaining(this.level, this.state.removed, i).length === 0) return undefined;
      const holes = plate.screws.map((s) => this.level.screws[s]);
      const g = drawPlate(this, plate.segs, PLATE_HALF, WOOD[i % WOOD.length], holes).setDepth(i);
      const { pivot, angle } = pose(this.level, this.state.removed, i);
      turnPlate(g, pivot, angle);
      return { g, pivot, angle };
    });
    this.level.screws.forEach((screw, i) => {
      if (this.state.removed[i]) return;
      const view = drawScrew(this, screw.x, screw.y, SCREW_R, COLORS[screw.color]);
      this.screws.set(i, view.setDepth(screw.plate + 0.5));
    });
    this.drawGhosts();
  }

  /** 被蓋住的螺絲以淡色圓點提示顏色 */
  private drawGhosts(): void {
    const open = new Set(accessible(this.level, this.state.removed));
    this.ghosts.clear();
    this.level.screws.forEach((screw, i) => {
      if (this.state.removed[i] || open.has(i)) return;
      this.ghosts.fillStyle(Palette.shadow, 0.35).fillCircle(screw.x, screw.y, 15);
      this.ghosts.fillStyle(COLORS[screw.color], 0.65).fillCircle(screw.x, screw.y, 10);
    });
  }

  private drawPanel(): void {
    this.panel.removeAll(true);
    const g = this.add.graphics();
    this.panel.add(g);
    for (let slot = 0; slot < ACTIVE_BOXES; slot++) {
      const box = this.state.boxes[slot];
      const x = BOX_X[slot];
      const color = box ? COLORS[box.color] : Palette.neutral;
      g.fillStyle(Palette.shadow, 0.4).fillRoundedRect(x - BOX_W / 2, BOX_Y - 42, BOX_W, 92, 18);
      g.fillStyle(shade(color, -0.25), box ? 1 : 0.35).fillRoundedRect(x - BOX_W / 2, BOX_Y - 48, BOX_W, 92, 18);
      if (!box) continue;
      g.fillStyle(color, 1).fillRoundedRect(x - BOX_W / 2 + 7, BOX_Y - 41, BOX_W - 14, 72, 14);
      for (let i = 0; i < BOX_SIZE; i++) {
        const sx = x + (i - 1) * SLOT_GAP;
        g.fillStyle(shade(color, -0.55), 1).fillCircle(sx, BOX_Y - 5, 23);
        if (i < box.fill) this.panel.add(drawScrew(this, sx, BOX_Y - 5, 22, color));
      }
    }
    this.drawNextBoxes(g);

    const left = GAME_WIDTH / 2 - ((this.level.cap - 1) * BUFFER_GAP) / 2;
    const full = this.state.buffer.length >= this.level.cap;
    g.fillStyle(full ? Palette.danger : Palette.shadow, full ? 0.7 : 0.4)
      .fillRoundedRect(left - 40, BUFFER_Y - 34, (this.level.cap - 1) * BUFFER_GAP + 80, 68, 34);
    for (let i = 0; i < this.level.cap; i++) {
      const x = left + i * BUFFER_GAP;
      g.fillStyle(Palette.white, 0.2).fillCircle(x, BUFFER_Y, 25);
      const color = this.state.buffer[i];
      if (color !== undefined) this.panel.add(drawScrew(this, x, BUFFER_Y, 23, COLORS[color]));
    }
  }

  /** 右側預告接下來的盒子顏色 */
  private drawNextBoxes(g: Phaser.GameObjects.Graphics): void {
    const upcoming = this.level.queue.slice(this.state.next, this.state.next + 2);
    const rest = this.level.queue.length - this.state.next;
    if (rest <= 0) return;
    this.panel.add(addText(this, 635, BOX_Y - 36, `待命 ${rest}`, 24));
    upcoming.forEach((color, i) => {
      const x = 590 + i * 60;
      g.fillStyle(COLORS[color], i === 0 ? 1 : 0.55).fillRoundedRect(x, BOX_Y - 12, 46, 40, 10);
    });
  }

  private tap(p: Phaser.Input.Pointer): void {
    if (this.done) return;
    const near = this.level.screws
      .map((screw, i) => ({ i, d: dist(screw, p) }))
      .filter(({ i, d }) => !this.state.removed[i] && d < TAP_RADIUS);
    if (near.length === 0) return;
    const open = accessible(this.level, this.state.removed);
    const hit = near.filter(({ i }) => open.includes(i)).sort((a, b) => a.d - b.d)[0];
    if (!hit) {
      playSound('bump');
      this.say('這顆被上層木板擋住了');
      return;
    }
    if (!canTake(this.level, this.state, hit.i)) {
      playSound('bump');
      this.say('暫存格滿了，只能拆目前盒子的顏色');
      this.shake(this.screws.get(hit.i));
      return;
    }
    this.remove(hit.i);
  }

  private remove(index: number): void {
    const screw = this.level.screws[index];
    this.history.push(cloneState(this.state));
    const move = take(this.level, this.state, index);
    playSound('screw');
    this.say('');
    this.screws.get(index)?.destroy();
    this.screws.delete(index);
    this.drawPanel();
    this.fly(screw, this.target(move.box, screw.color), COLORS[screw.color]);
    this.movePlate(screw.plate);
    this.drawGhosts();
    this.refreshUndoButton();
    if (isWon(this.state)) {
      this.done = true;
      this.refreshUndoButton();
      burst(this, GAME_WIDTH / 2, BOX_Y, 'spark');
      this.time.delayedCall(WIN_DELAY_MS, () => this.win());
    } else if (isStuck(this.level, this.state)) {
      this.say(this.history.length > 0 ? '沒有螺絲能拆了，試試復原或重新開始' : '沒有螺絲能拆了');
    }
  }

  /** 螺絲飛往的畫面位置 */
  private target(boxIndex: number | undefined, color: number): Pt {
    if (boxIndex === undefined) {
      const left = GAME_WIDTH / 2 - ((this.level.cap - 1) * BUFFER_GAP) / 2;
      return { x: left + this.state.buffer.lastIndexOf(color) * BUFFER_GAP, y: BUFFER_Y };
    }
    // 盒子裝滿會立刻換走，所以看拆之前的位置
    const slot = this.history[this.history.length - 1].boxes.findIndex((b) => b?.index === boxIndex);
    return { x: BOX_X[slot], y: BOX_Y - 5 };
  }

  private fly(from: Pt, to: Pt, color: number): void {
    const view = drawScrew(this, from.x, from.y, SCREW_R, color).setDepth(300);
    this.tweens.add({
      targets: view,
      x: to.x,
      y: to.y,
      angle: 360,
      duration: FLY_MS,
      ease: 'Cubic.easeOut',
      onComplete: () => view.destroy(),
    });
  }

  private movePlate(index: number): void {
    const view = this.plates[index];
    if (!view) return;
    const left = remaining(this.level, this.state.removed, index);
    const { segs } = this.level.plates[index];
    if (left.length === 0) {
      const center = rotateAbout(centroid(segs), view.pivot, view.angle);
      // 先把目前姿勢畫成基準，再繞重心翻落
      const holes = this.level.plates[index].screws.map((s) => rotateAbout(this.level.screws[s], view.pivot, view.angle));
      view.g.destroy();
      const posed = drawPlate(this, rotateSegs(segs, view.pivot, view.angle), PLATE_HALF, WOOD[index % WOOD.length], holes);
      playSound('drop');
      dropPlate(this, posed, center);
      this.plates[index] = undefined;
      return;
    }
    const target = pose(this.level, this.state.removed, index);
    if (left.length !== 1 || target.angle === 0) return;
    view.pivot = target.pivot;
    view.angle = target.angle;
    const t = { angle: 0 };
    this.tweens.add({
      targets: t,
      angle: target.angle,
      duration: SWING_MS,
      ease: 'Back.easeOut',
      onUpdate: () => {
        if (view.g.active) turnPlate(view.g, target.pivot, t.angle);
      },
    });
  }

  protected undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.state = previous;
    this.say('');
    this.createBoard();
    this.drawPanel();
  }

  private say(text: string): void {
    this.message.setText(text).setColor('#ffd43b');
  }

  private shake(view?: Phaser.GameObjects.Container): void {
    if (!view || this.tweens.isTweening(view)) return;
    this.tweens.add({ targets: view, x: view.x + 7, duration: 45, yoyo: true, repeat: 2 });
  }
}
