import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst, drawBlobHero, fillRoundedGradient } from '../../core/art';
import { GAME_WIDTH, Palette, shade } from '../../core/Palette';
import { addText } from '../../core/ui';
import {
  type BusLevel, type Event, SEATS, type State, TIERS, TUTORIAL_COUNT, WALL, accessible, canTake, cloneState,
  generateLevel, initialState, isStuck, isWon, pathOut, take,
} from './levels';
import { playSound } from '../../core/audio';

const COLORS = [0xff5a5a, 0x4f8cff, 0xffd43b, 0x3ecf8e, 0xb16cea, 0xff922b];
const BUS = { x: 280, y: 300, w: 320, h: 130 };
const SEAT_GAP = 84;
const WAIT_Y = 430;
const WAIT_GAP = 78;
const BOARD = { x: 40, y: 530, w: 640, h: 700 };
const MAX_CELL = 100;
const STEP_MS = 45;
const FLY_MS = 220;
const WIN_DELAY_MS = 800;

const HINTS = [
  '點乘客讓他們上車，同色 3 人坐滿就發車',
  '顏色不對的乘客會到候車區等；格子滿了就動彈不得，先看下一班車',
];

interface Pt {
  x: number;
  y: number;
}

export class BusJamScene extends BaseGameScene {
  private level!: BusLevel;
  private state!: State;
  private history: State[] = [];
  private crowd!: Phaser.GameObjects.Container;
  private station!: Phaser.GameObjects.Container;
  private message!: Phaser.GameObjects.Text;
  private cell = 0;
  private origin: Pt = { x: 0, y: 0 };
  private done = false;

  constructor() {
    super('bus-jam', 'bus-jam-play');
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
    this.done = false;
    const { cols, rows } = this.level;
    this.cell = Math.min(MAX_CELL, BOARD.w / cols, BOARD.h / rows);
    this.origin = { x: GAME_WIDTH / 2 - ((cols - 1) * this.cell) / 2, y: BOARD.y + this.cell / 2 };

    const w = cols * this.cell + 20;
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect((GAME_WIDTH - w) / 2, BOARD.y - 10, w, rows * this.cell + 20, 26);
    this.level.grid.forEach((value, i) => {
      const p = this.point(i);
      const s = this.cell - 6;
      if (value === WALL) {
        fillRoundedGradient(g, p.x - s / 2, p.y - s / 2, s, s, 14, 0x9aa4c7, 0x626c93);
      } else {
        g.fillStyle(Palette.white, 0.1).fillRoundedRect(p.x - s / 2, p.y - s / 2, s, s, 14);
      }
    });

    this.crowd = this.add.container(0, 0).setDepth(10);
    this.station = this.add.container(0, 0).setDepth(20);
    const hint = this.tier.id === 'easy' && index < TUTORIAL_COUNT ? HINTS[index] : '';
    this.message = addText(this, GAME_WIDTH / 2, 492, hint, 23, 0xffd43b).setDepth(200);
    this.redraw();
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.tap(p));
  }

  private point(i: number): Pt {
    return {
      x: this.origin.x + (i % this.level.cols) * this.cell,
      y: this.origin.y + Math.floor(i / this.level.cols) * this.cell,
    };
  }

  private person(x: number, y: number, color: number, size: number): Phaser.GameObjects.Container {
    return drawBlobHero(this, x, y, COLORS[color], size / 100);
  }

  private redraw(): void {
    this.drawCrowd();
    this.drawStation();
  }

  /** 走得出去的乘客亮起，被擋住的變淡並縮小 */
  private drawCrowd(): void {
    this.crowd.removeAll(true);
    const open = new Set(accessible(this.level, this.state.grid));
    this.state.grid.forEach((color, i) => {
      if (color < 0) return;
      const p = this.point(i);
      if (open.has(i)) {
        this.crowd.add(this.add.circle(p.x, p.y, this.cell * 0.46).setStrokeStyle(4, Palette.white, 0.85));
        this.crowd.add(this.person(p.x, p.y, color, this.cell * 0.9));
      } else {
        this.crowd.add(this.person(p.x, p.y, color, this.cell * 0.76).setAlpha(0.6));
      }
    });
  }

  private drawStation(): void {
    this.station.removeAll(true);
    const { bus, seated, waiting } = this.state;
    if (!isWon(this.level, this.state)) {
      this.station.add(this.drawBus(BUS.x, BUS.y, this.level.buses[bus], seated));
    }
    const upcoming = this.level.buses.slice(bus + 1, bus + 4);
    const rest = Math.max(0, this.level.buses.length - bus - 1);
    this.station.add(addText(this, 585, BUS.y - 52, `後面 ${rest} 班`, 24));
    const g = this.add.graphics();
    upcoming.forEach((color, i) => {
      const x = 490 + i * 72;
      g.fillStyle(COLORS[color], 1 - i * 0.25).fillRoundedRect(x, BUS.y - 20, 62, 46, 12);
      g.fillStyle(Palette.shadow, 0.8).fillCircle(x + 15, BUS.y + 28, 8).fillCircle(x + 47, BUS.y + 28, 8);
    });
    const left = this.waitX(0);
    const width = (this.level.cap - 1) * WAIT_GAP;
    const full = waiting.length >= this.level.cap;
    g.fillStyle(full ? Palette.danger : Palette.shadow, full ? 0.7 : 0.4)
      .fillRoundedRect(left - 46, WAIT_Y - 40, width + 92, 80, 40);
    for (let i = 0; i < this.level.cap; i++) g.fillStyle(Palette.white, 0.18).fillCircle(this.waitX(i), WAIT_Y, 31);
    this.station.add(g);
    waiting.forEach((color, i) => this.station.add(this.person(this.waitX(i), WAIT_Y, color, 66)));
  }

  private waitX(i: number): number {
    return GAME_WIDTH / 2 - ((this.level.cap - 1) * WAIT_GAP) / 2 + i * WAIT_GAP;
  }

  private drawBus(x: number, y: number, color: number, seated: number): Phaser.GameObjects.Container {
    const c = COLORS[color];
    const { w, h } = BUS;
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(-w / 2, -h / 2 + 10, w, h, 30);
    fillRoundedGradient(g, -w / 2, -h / 2, w, h, 30, shade(c, 0.25), shade(c, -0.2));
    g.fillStyle(Palette.shadow, 1).fillCircle(-w / 2 + 62, h / 2 + 4, 21).fillCircle(w / 2 - 62, h / 2 + 4, 21);
    g.fillStyle(0xdee2e6, 1).fillCircle(-w / 2 + 62, h / 2 + 4, 9).fillCircle(w / 2 - 62, h / 2 + 4, 9);
    const bus = this.add.container(x, y, [g]);
    for (let i = 0; i < SEATS; i++) {
      const sx = (i - 1) * SEAT_GAP;
      g.fillStyle(0xe7f5ff, 1).fillRoundedRect(sx - 36, -44, 72, 76, 16);
      if (i < seated) bus.add(this.person(sx, -6, color, 64));
    }
    return bus;
  }

  private tap(p: Phaser.Input.Pointer): void {
    if (this.done) return;
    const x = Math.round((p.x - this.origin.x) / this.cell);
    const y = Math.round((p.y - this.origin.y) / this.cell);
    if (x < 0 || y < 0 || x >= this.level.cols || y >= this.level.rows) return;
    const index = y * this.level.cols + x;
    if (this.state.grid[index] < 0) return;
    const path = pathOut(this.level, this.state.grid, index);
    if (!path) {
      playSound('bump');
      this.say('被擋住了，走不到公車站');
      return;
    }
    if (!canTake(this.level, this.state, index)) {
      playSound('bump');
      this.say('候車區滿了，只能點目前公車的顏色');
      this.cameras.main.shake(120, 0.005);
      return;
    }
    this.board(index, path);
  }

  private board(index: number, path: number[]): void {
    const color = this.state.grid[index];
    this.history.push(cloneState(this.state));
    const before = this.state.bus;
    const events = take(this.level, this.state, index);
    playSound('pop');
    this.say('');
    this.redraw();
    this.walk(color, path, this.target(events[0]));
    if (this.state.bus !== before) this.depart(before);
    this.refreshUndoButton();
    if (isWon(this.level, this.state)) {
      this.done = true;
      this.refreshUndoButton();
      burst(this, BUS.x, BUS.y, 'spark');
      this.time.delayedCall(WIN_DELAY_MS, () => this.win());
    } else if (isStuck(this.level, this.state)) {
      this.say(this.history.length > 0 ? '沒有乘客能動了，試試復原或重新開始' : '沒有乘客能動了');
    }
  }

  private target(event: Event): Pt {
    if (event.type === 'board') return { x: BUS.x + (event.seat - 1) * SEAT_GAP, y: BUS.y - 6 };
    return { x: this.waitX(this.state.waiting.length - 1), y: WAIT_Y };
  }

  /** 沿著走道走到出口再飛向目的地（僅為動畫，狀態已更新） */
  private walk(color: number, path: number[], to: Pt): void {
    const view = this.person(0, 0, color, this.cell * 0.9).setDepth(300);
    const start = this.point(path[0]);
    view.setPosition(start.x, start.y);
    const steps = path.slice(1).map((i) => ({ ...this.point(i), duration: STEP_MS }));
    this.tweens.chain({
      targets: view,
      tweens: [...steps, { x: to.x, y: to.y, duration: FLY_MS, ease: 'Cubic.easeOut' }],
      onComplete: () => view.destroy(),
    });
  }

  private depart(index: number): void {
    this.time.delayedCall(FLY_MS, () => playSound('horn'));
    const bus = this.drawBus(BUS.x, BUS.y, this.level.buses[index], SEATS).setDepth(250);
    this.tweens.add({ targets: bus, x: -BUS.w, delay: FLY_MS, duration: 380, ease: 'Back.easeIn',
      onComplete: () => bus.destroy() });
  }

  protected undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.state = previous;
    this.say('');
    this.redraw();
  }

  private say(text: string): void {
    this.message.setText(text);
  }
}
