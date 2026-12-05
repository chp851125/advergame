import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst, fillRoundedGradient } from '../../core/art';
import { GAME_WIDTH, Palette, shade } from '../../core/Palette';
import { getVariant } from '../../core/progress';
import { TAP_SLOP, addText } from '../../core/ui';
import { CELL, RED, carColor, createCar } from './car';
import {
  CLASSIC, EXIT_ROW, GONE, type Layout, SIZE, TIERS,
  driveTarget, generateLevel, slideRange, startPositions,
} from './levels';
import { playSound } from '../../core/audio';

const BOARD = SIZE * CELL;
const LEFT = (GAME_WIDTH - BOARD) / 2;
const TOP = 380;
const MS_PER_CELL = 70;
const WIN_DELAY_MS = 500;
/** 紅車拖過出口這麼多格（超出可停位置）即放手開出場 */
const EXIT_PULL = 0.4;

/** 手指按住某台車的狀態 */
interface Press {
  index: number;
  x: number;
  y: number;
  dragging: boolean;
}

export class ParkingJamScene extends BaseGameScene {
  private cars: Layout = [];
  private pos: number[] = [];
  private history: number[][] = [];
  private views: Phaser.GameObjects.Container[] = [];
  private classic = true;
  private busy = false;
  private press?: Press;
  private banner!: Phaser.GameObjects.Container;

  constructor() {
    super('parking-jam', 'parking-jam-play');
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
    return !this.busy && this.history.length > 0;
  }

  protected backScene(): { key: string; data?: object; label: string } {
    return { key: 'LevelGridScene', data: { id: this.gameDef.id, groupId: this.tier.id }, label: '選關' };
  }

  protected buildLevel(index: number): void {
    this.classic = getVariant(this.gameDef.id) === CLASSIC;
    this.cars = generateLevel(this.tier.id, index);
    this.pos = startPositions(this.cars);
    this.history = [];
    this.busy = false;
    this.press = undefined;
    this.drawLot();
    this.createCars();
    this.setupDrag();
    this.createTexts();
    this.checkStuck();
  }

  private drawLot(): void {
    const g = this.add.graphics();
    const pad = 22;
    const size = BOARD + pad * 2;
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(LEFT - pad, TOP - pad + 12, size, size, 34);
    fillRoundedGradient(g, LEFT - pad, TOP - pad, size, size, 34, 0xd7dcec, 0xaab2cc);
    g.fillStyle(0x4b5373, 1).fillRoundedRect(LEFT, TOP, BOARD, BOARD, 16);
    g.fillStyle(Palette.white, 0.14);
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) g.fillRoundedRect(LEFT + c * CELL + 6, TOP + r * CELL + 6, CELL - 12, CELL - 12, 12);
    }
    if (this.classic) return;
    const y = TOP + EXIT_ROW * CELL;
    g.fillStyle(0x4b5373, 1).fillRect(LEFT + BOARD - 2, y + 4, pad + 4, CELL - 8);
    g.fillStyle(RED, 1);
    for (let k = 0; k < 2; k++) {
      const x = LEFT + BOARD + pad + 6 + k * 14;
      g.fillTriangle(x, y + CELL / 2 - 20, x, y + CELL / 2 + 20, x + 14, y + CELL / 2);
    }
    addText(this, LEFT + BOARD + 4, y - 20, '出口', 24, RED).setStroke('#ffffff', 5).setDepth(20);
  }

  private createCars(): void {
    this.views = this.cars.map((car, i) => {
      const view = createCar(this, car, carColor(i), this.classic).setDepth(10);
      const w = (car.horizontal ? car.len : 1) * CELL;
      const h = (car.horizontal ? 1 : car.len) * CELL;
      view.setSize(w, h).setInteractive({ useHandCursor: true });
      view.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (!this.busy) this.press = { index: i, x: p.x, y: p.y, dragging: false };
      });
      return view;
    });
    this.views.forEach((_, i) => this.place(i));
  }

  private createTexts(): void {
    const hint = this.classic ? '點車子讓它往箭頭方向開，全部開走就過關' : '拖曳車子挪出空位，讓紅車從出口開走';
    addText(this, GAME_WIDTH / 2, 280, hint, 28).setAlpha(0.9);
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(-340, -38, 680, 88, 28);
    fillRoundedGradient(g, -340, -44, 680, 88, 28, shade(Palette.secondary, 0.2), shade(Palette.secondary, -0.15));
    const text = addText(this, 0, 0, '沒有車子能動了，可以按『復原』或『重新開始』', 27);
    text.setShadow(0, 2, 'rgba(0,0,0,0.4)', 2);
    this.banner = this.add.container(GAME_WIDTH / 2, 1140, [g, text]).setDepth(400).setVisible(false);
  }

  /** 起始格為 p 時的車身中央座標 */
  private center(i: number, p: number): { x: number; y: number } {
    const car = this.cars[i];
    const along = (p + car.len / 2) * CELL;
    const across = (car.line + 0.5) * CELL;
    return car.horizontal ? { x: LEFT + along, y: TOP + across } : { x: LEFT + across, y: TOP + along };
  }

  private place(i: number): void {
    const view = this.views[i];
    this.tweens.killTweensOf(view);
    view.setVisible(this.pos[i] !== GONE).setAlpha(1);
    if (this.pos[i] === GONE) return;
    const { x, y } = this.center(i, this.pos[i]);
    view.setPosition(x, y);
  }

  private setupDrag(): void {
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.movePress(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.endPress(p));
    this.input.on('pointerupoutside', () => this.cancelPress());
  }

  /** 沿車身方向的拖曳格數 */
  private dragCells(press: Press, p: Phaser.Input.Pointer): number {
    return (this.cars[press.index].horizontal ? p.x - press.x : p.y - press.y) / CELL;
  }

  /** 紅車模式下依手指位置算出車子目前可到的起始格（可為小數） */
  private dragTarget(press: Press, p: Phaser.Input.Pointer): number {
    const { min, max, canExit } = slideRange(this.cars, this.pos, press.index);
    return Phaser.Math.Clamp(this.pos[press.index] + this.dragCells(press, p), min, canExit ? max + 2 : max);
  }

  private movePress(p: Phaser.Input.Pointer): void {
    const press = this.press;
    if (!press || !p.isDown || this.busy) return;
    if (!press.dragging && Math.hypot(p.x - press.x, p.y - press.y) <= TAP_SLOP) return;
    press.dragging = true;
    if (this.classic) return;
    const { x, y } = this.center(press.index, this.dragTarget(press, p));
    this.views[press.index].setPosition(x, y);
  }

  private endPress(p: Phaser.Input.Pointer): void {
    const press = this.press;
    this.press = undefined;
    if (!press || this.busy) return;
    const i = press.index;
    if (this.classic) {
      // 點一下，或順著車頭方向滑，都算開車
      if (!press.dragging || this.dragCells(press, p) * this.cars[i].dir > 0) this.drive(i);
      return;
    }
    const { max, canExit } = slideRange(this.cars, this.pos, i);
    if (!press.dragging) {
      if (canExit) this.moveCar(i, GONE);
      else if (i === 0) this.bump(i, 1);
      return;
    }
    const target = this.dragTarget(press, p);
    if (canExit && target > max + EXIT_PULL) this.moveCar(i, GONE);
    else this.moveCar(i, Math.min(max, Math.round(target)));
  }

  private cancelPress(): void {
    const press = this.press;
    this.press = undefined;
    if (press?.dragging && !this.busy) this.place(press.index);
  }

  private drive(i: number): void {
    const to = driveTarget(this.cars, this.pos, i);
    if (to === null) this.bump(i, this.cars[i].dir);
    else this.moveCar(i, to);
  }

  /** 動不了時往該方向頂一下 */
  private bump(i: number, dir: number): void {
    playSound('bump');
    this.place(i);
    const view = this.views[i];
    const axis = this.cars[i].horizontal ? 'x' : 'y';
    this.tweens.add({ targets: view, [axis]: view[axis] + 12 * dir, duration: 60, yoyo: true, repeat: 1 });
  }

  private moveCar(i: number, to: number): void {
    const from = this.pos[i];
    if (to === from) {
      this.place(i);
      return;
    }
    this.history.push([...this.pos]);
    this.pos[i] = to;
    this.busy = true;
    this.banner.setVisible(false);

    const car = this.cars[i];
    const view = this.views[i];
    const leaving = to === GONE;
    const dir = this.classic ? car.dir : 1;
    playSound(leaving ? 'slide' : 'pop');
    // 離場車開到場外遠處並淡出
    const goal = leaving ? (dir > 0 ? SIZE + 1.5 : -car.len - 1.5) : to;
    const { x, y } = this.center(i, goal);
    const distance = Math.hypot(x - view.x, y - view.y) / CELL;
    this.tweens.killTweensOf(view);
    this.tweens.add({
      targets: view,
      x,
      y,
      alpha: leaving ? 0 : 1,
      duration: 60 + distance * MS_PER_CELL,
      ease: leaving ? 'Cubic.easeIn' : 'Sine.easeOut',
      onComplete: () => this.afterMove(i),
    });
  }

  private afterMove(i: number): void {
    const car = this.cars[i];
    if (this.pos[i] === GONE) {
      this.views[i].setVisible(false);
      const edge = (this.classic ? car.dir : 1) > 0 ? BOARD : 0;
      const across = (car.line + 0.5) * CELL;
      burst(this, LEFT + (car.horizontal ? edge : across), TOP + (car.horizontal ? across : edge), 'spark');
    }
    const solved = this.classic ? this.pos.every((p) => p === GONE) : this.pos[0] === GONE;
    // 過關後維持 busy，結算前不接受操作
    this.busy = solved;
    this.refreshUndoButton();
    if (solved) this.time.delayedCall(WIN_DELAY_MS, () => this.win());
    else this.checkStuck();
  }

  /** 只有經典模式的車子不能倒退，才可能全部卡住 */
  private checkStuck(): void {
    const stuck = this.classic && this.cars.every((_, i) => driveTarget(this.cars, this.pos, i) === null);
    this.banner.setVisible(stuck && this.pos.some((p) => p !== GONE));
  }

  protected undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.press = undefined;
    this.pos = previous;
    this.views.forEach((_, i) => this.place(i));
    this.checkStuck();
  }
}
