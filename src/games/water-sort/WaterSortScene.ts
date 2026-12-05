import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst, fillRoundedGradient } from '../../core/art';
import { GAME_HEIGHT, GAME_WIDTH, Palette, mixColor, shade } from '../../core/Palette';
import { TAP_SLOP, addText } from '../../core/ui';
import { TIERS, generateLevel, isComplete, isSolved, pourAmount } from './levels';
import { type TubeView, TUBE_H, TUBE_W, createTube, drawLiquid, liquidTop } from './tube';
import { playSound } from '../../core/audio';

const COLORS = [
  0xef476f, 0xff9f1c, 0xffd23f, 0x7bd33a, 0x118f4d, 0x2ec4b6,
  0x4cc9f0, 0x3a56d4, 0x8338ec, 0xff70a6, 0x8d5a3b, 0xe8e8f0,
];
const PER_ROW = 7;
const ROW_GAP = 130;
const CENTER_Y = 730;
const SELECT_LIFT = 24;
const TILT = 40;
const MOVE_MS = 140;
const POUR_MS = 200;
const BACK_MS = 150;
const WIN_DELAY_MS = 600;

interface State {
  tubes: number[][];
  /** 神秘管中此索引（含）以上的段已揭露；一般管為 0 */
  revealed: number[];
}

const cloneState = (s: State): State => ({ tubes: s.tubes.map((t) => [...t]), revealed: [...s.revealed] });

/** 手指按住某支試管的狀態；移動超過 TAP_SLOP 才算拖曳 */
interface Press {
  index: number;
  x: number;
  y: number;
  dragging: boolean;
}

export class WaterSortScene extends BaseGameScene {
  private state: State = { tubes: [], revealed: [] };
  private history: State[] = [];
  private views: TubeView[] = [];
  private selected = -1;
  private busy = false;
  private press?: Press;
  private hitAreas: Phaser.Geom.Rectangle[] = [];
  private stream!: Phaser.GameObjects.Graphics;
  private banner!: Phaser.GameObjects.Container;
  private bubbles: { shape: Phaser.GameObjects.Arc; speed: number }[] = [];

  constructor() {
    super('water-sort', 'water-sort-play');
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
    const level = generateLevel(this.tier.id, index);
    this.state = {
      tubes: level.tubes.map((t) => [...t]),
      revealed: level.tubes.map((t, i) => (level.hidden[i] ? Math.max(0, t.length - 1) : 0)),
    };
    this.history = [];
    this.selected = -1;
    this.busy = false;
    this.press = undefined;
    this.createBubbles();
    this.createTubes();
    this.setupDrag();
    this.stream = this.add.graphics().setDepth(90);
    this.createBanner();
    this.checkStuck();
  }

  update(_time: number, delta: number): void {
    for (const { shape, speed } of this.bubbles) {
      shape.y -= (speed * delta) / 1000;
      if (shape.y < -shape.radius) {
        shape.setPosition(Phaser.Math.Between(0, GAME_WIDTH), GAME_HEIGHT + shape.radius);
      }
    }
  }

  private createBubbles(): void {
    this.bubbles = Array.from({ length: 14 }, () => {
      const r = Phaser.Math.Between(10, 38);
      const shape = this.add
        .circle(Phaser.Math.Between(0, GAME_WIDTH), Phaser.Math.Between(0, GAME_HEIGHT), r, Palette.white, 0.07)
        .setStrokeStyle(2, Palette.white, 0.16)
        .setDepth(-50);
      return { shape, speed: Phaser.Math.Between(18, 55) };
    });
  }

  private createTubes(): void {
    const n = this.state.tubes.length;
    const rows = n <= PER_ROW ? [n] : [Math.ceil(n / 2), Math.floor(n / 2)];
    const totalH = rows.length * TUBE_H + (rows.length - 1) * ROW_GAP;
    this.views = [];
    this.hitAreas = [];
    rows.forEach((count, r) => {
      const gap = count > 1 ? Math.min(48, (GAME_WIDTH - 40 - count * TUBE_W) / (count - 1)) : 0;
      const left = (GAME_WIDTH - count * TUBE_W - (count - 1) * gap) / 2 + TUBE_W / 2;
      const y = CENTER_Y - totalH / 2 + r * (TUBE_H + ROW_GAP);
      for (let c = 0; c < count; c++) {
        const i = this.views.length;
        const x = left + c * (TUBE_W + gap);
        this.views.push(createTube(this, x, y));
        const area = new Phaser.Geom.Rectangle(x - (TUBE_W + gap) / 2, y - 35, TUBE_W + gap, TUBE_H + 50);
        this.hitAreas.push(area);
        this.add
          .zone(area.centerX, area.centerY, area.width, area.height)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', (pointer: Phaser.Input.Pointer) => this.startPress(i, pointer));
      }
    });
    this.views.forEach((_, i) => this.redraw(i));
  }

  private createBanner(): void {
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(-340, -38, 680, 88, 28);
    fillRoundedGradient(g, -340, -44, 680, 88, 28, shade(Palette.secondary, 0.2), shade(Palette.secondary, -0.15));
    const text = addText(this, 0, 0, '沒有可走的步驟了，可以按『復原』或『重新開始』', 27);
    text.setShadow(0, 2, 'rgba(0,0,0,0.4)', 2);
    this.banner = this.add.container(GAME_WIDTH / 2, 1200, [g, text]).setDepth(400).setVisible(false);
  }

  private redraw(i: number): void {
    const tube = this.state.tubes[i];
    drawLiquid(this.views[i], tube, tube.length, this.state.revealed[i], COLORS);
    this.views[i].cap.setVisible(isComplete(tube));
  }

  private setupDrag(): void {
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.movePress(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.endPress(p));
    this.input.on('pointerupoutside', () => this.cancelPress());
  }

  private startPress(index: number, p: Phaser.Input.Pointer): void {
    this.cancelPress();
    if (!this.busy) this.press = { index, x: p.x, y: p.y, dragging: false };
  }

  private movePress(p: Phaser.Input.Pointer): void {
    const press = this.press;
    if (!press || !p.isDown || this.busy) return;
    const dx = p.x - press.x;
    const dy = p.y - press.y;
    const view = this.views[press.index];
    if (!press.dragging) {
      if (Math.hypot(dx, dy) <= TAP_SLOP || this.state.tubes[press.index].length === 0) return;
      press.dragging = true;
      if (this.selected === press.index) this.selected = -1;
      this.tweens.killTweensOf(view.root);
      view.shadow.setVisible(false);
      view.root.setScale(1).setDepth(100);
    }
    view.root.setPosition(view.homeX + dx, view.homeY + dy);
  }

  private endPress(p: Phaser.Input.Pointer): void {
    const press = this.press;
    if (!press) return;
    if (!press.dragging) {
      this.press = undefined;
      if (this.hitAreas[press.index].contains(p.x, p.y)) this.tapTube(press.index);
      return;
    }
    const from = press.index;
    const to = this.hitAreas.findIndex((area, i) => i !== from && area.contains(p.x, p.y));
    if (to >= 0 && pourAmount(this.state.tubes[from], this.state.tubes[to]) > 0) {
      this.press = undefined;
      this.select(-1);
      this.pour(from, to);
    } else {
      this.cancelPress();
    }
  }

  /** 放棄目前的按壓；拖到一半的試管滑回原位 */
  private cancelPress(): void {
    const press = this.press;
    this.press = undefined;
    if (!press?.dragging) return;
    const view = this.views[press.index];
    this.tweens.add({
      targets: view.root,
      x: view.homeX,
      y: view.homeY,
      duration: BACK_MS,
      ease: 'Sine.easeOut',
      onComplete: () => view.root.setDepth(10),
    });
  }

  private tapTube(i: number): void {
    if (this.busy) return;
    const { tubes } = this.state;
    if (this.selected === i) {
      this.select(-1);
    } else if (this.selected >= 0 && pourAmount(tubes[this.selected], tubes[i]) > 0) {
      this.pour(this.selected, i);
    } else if (tubes[i].length > 0) {
      this.select(i);
    } else {
      this.select(-1);
    }
  }

  private select(i: number): void {
    const move = (index: number, lifted: boolean) => {
      const view = this.views[index];
      this.tweens.killTweensOf(view.root);
      // 可能正從拖曳位置滑回，需一併歸位
      view.root.setScale(1).setX(view.homeX).setDepth(10);
      view.shadow.setVisible(lifted);
      this.tweens.add({ targets: view.root, y: view.homeY - (lifted ? SELECT_LIFT : 0), duration: 100 });
    };
    if (this.selected >= 0) move(this.selected, false);
    this.selected = i;
    if (i >= 0) {
      playSound('pop');
      move(i, true);
    }
  }

  private pour(from: number, to: number): void {
    const before = cloneState(this.state);
    const src = before.tubes[from];
    const dst = before.tubes[to];
    const k = pourAmount(src, dst);
    const color = src[src.length - 1];
    const filled = [...dst, ...Array<number>(k).fill(color)];

    this.history.push(before);
    this.busy = true;
    this.selected = -1;
    this.banner.setVisible(false);

    const a = this.views[from];
    const b = this.views[to];
    this.tweens.killTweensOf(a.root);
    this.tweens.killTweensOf(b.root);
    b.root.setScale(1).setPosition(b.homeX, b.homeY).setDepth(10);
    b.shadow.setVisible(false);
    a.root.setScale(1);
    a.shadow.setVisible(false);
    a.root.setDepth(100);

    // 往畫面中央那側傾斜管身，避免超出畫面
    const dir = b.homeX > GAME_WIDTH / 2 ? 1 : -1;
    const rad = Phaser.Math.DegToRad(TILT);
    const lipX = (TUBE_W / 2) * Math.cos(rad);
    const lipY = (TUBE_W / 2) * Math.sin(rad);
    const streamTop = b.homeY - 34;

    this.tweens.add({
      targets: a.root,
      x: b.homeX - dir * lipX,
      y: streamTop - lipY,
      angle: dir * TILT,
      duration: MOVE_MS,
      ease: 'Sine.easeOut',
      onComplete: () => {
        playSound('pour');
        this.tweens.addCounter({
          from: 0,
          to: 1,
          duration: POUR_MS,
          onUpdate: (tween) => {
            const t = tween.getValue() ?? 0;
            const left = src.length - k * t;
            const rf = Math.min(before.revealed[from], Math.max(0, Math.ceil(left - 0.001) - 1));
            drawLiquid(a, src, left, rf, COLORS);
            drawLiquid(b, filled, dst.length + k * t, before.revealed[to], COLORS);
            const bottom = b.homeY + liquidTop(dst.length + k * t);
            this.stream.clear();
            this.stream.fillStyle(COLORS[color], 1).fillRoundedRect(b.homeX - 5, streamTop, 10, bottom - streamTop, 5);
            this.stream.fillStyle(mixColor(COLORS[color], Palette.white, 0.5), 0.9)
              .fillRect(b.homeX - 3, streamTop + 4, 3, Math.max(0, bottom - streamTop - 8));
          },
          onComplete: () => {
            this.stream.clear();
            this.applyPour(from, to, k);
            this.tweens.add({
              targets: a.root,
              x: a.homeX,
              y: a.homeY,
              angle: 0,
              duration: BACK_MS,
              ease: 'Sine.easeIn',
              onComplete: () => this.afterPour(to),
            });
          },
        });
      },
    });
  }

  private applyPour(from: number, to: number, k: number): void {
    const { tubes, revealed } = this.state;
    const src = tubes[from];
    tubes[to].push(...src.splice(src.length - k, k));
    revealed[from] = Math.min(revealed[from], Math.max(0, src.length - 1));
    if (isComplete(tubes[to])) revealed[to] = 0;
    this.redraw(from);
    this.redraw(to);
  }

  private afterPour(to: number): void {
    this.views.forEach((v) => v.root.setDepth(10));
    if (isComplete(this.state.tubes[to])) this.celebrate(to);
    if (isSolved(this.state.tubes)) {
      // 維持 busy，結算前不接受操作
      this.refreshUndoButton();
      this.time.delayedCall(WIN_DELAY_MS, () => this.win());
      return;
    }
    this.busy = false;
    this.refreshUndoButton();
    this.checkStuck();
  }

  private celebrate(i: number): void {
    playSound('success');
    const view = this.views[i];
    burst(this, view.homeX, view.homeY, 'spark');
    this.tweens.add({ targets: view.root, scale: 1.1, duration: 130, yoyo: true, ease: 'Sine.easeOut' });
  }

  private checkStuck(): void {
    const { tubes } = this.state;
    const movable = tubes.some((from, a) => tubes.some((to, b) => a !== b && pourAmount(from, to) > 0));
    this.banner.setVisible(!movable && !isSolved(tubes));
  }

  protected undo(): void {
    const previous = this.history.pop();
    if (!previous) return;
    this.select(-1);
    this.state = previous;
    this.views.forEach((_, i) => this.redraw(i));
    this.checkStuck();
  }
}
