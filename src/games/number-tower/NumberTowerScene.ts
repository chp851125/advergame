import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst, drawBlobHero } from '../../core/art';
import { GAME_WIDTH, Palette } from '../../core/Palette';
import { TAP_SLOP, addText } from '../../core/ui';
import { createRoom, drawBattlements, drawPrincess, drawRoomFrame, formatPower, roomLabel } from './art';
import { TIERS, type TowerLevel, apply, generateLevel } from './levels';
import { playSound } from '../../core/audio';

const GROUND = 1150;
const MAX_ROOM_H = 130;
// 塔頂上方要留給城垛與公主，不能碰到提示文字
const TOWER_H = 710;
const TOWER_X = 390;
const ROOM_W = 290;
const HOME_X = 115;
const HOME_Y = GROUND - 190;
const NEXT_X = 635;
const MOVE_MS = 170;

const HINTS = [
  '把勇者拖進房間（或直接點房間）\n數字比你小才打得贏，贏了吸收它',
  '倍數藥水何時喝差很多\n先看看下一座塔有多強',
  '陷阱遲早要踩\n趁數字還小的時候踩比較划算',
];

interface State {
  tower: number;
  cleared: boolean[];
  power: number;
}

export class NumberTowerScene extends BaseGameScene {
  private level!: TowerLevel;
  private state!: State;
  private history: State[] = [];
  private busy = false;
  private layer!: Phaser.GameObjects.Container;
  private rooms: Phaser.GameObjects.Container[] = [];
  private roomH = MAX_ROOM_H;
  private hero!: Phaser.GameObjects.Container;
  private powerText!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private drag?: { x: number; y: number; moved: boolean };

  constructor() {
    super('number-tower', 'number-tower-play');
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
    this.level = generateLevel(this.tier.id, index);
    this.state = { tower: 0, power: this.level.power, cleared: this.level.towers[0].map(() => false) };
    this.history = [];
    this.busy = false;
    this.drag = undefined;
    const hint = this.tier.id === 'easy' ? HINTS[index] : undefined;
    addText(this, GAME_WIDTH / 2, 250, hint ?? '清空每座塔的所有房間，最後打倒魔王', 25).setAlign('center').setAlpha(0.9);
    this.status = addText(this, GAME_WIDTH / 2, 1215, '', 28);
    this.drawGround();
    this.layer = this.add.container(0, 0);
    this.createHero();
    this.showTower();
  }

  private drawGround(): void {
    const g = this.add.graphics();
    g.fillStyle(0x2f9e63, 1).fillRect(0, GROUND, GAME_WIDTH, 20);
    g.fillStyle(Palette.shadow, 0.35).fillRect(0, GROUND + 20, GAME_WIDTH, 130);
    const g2 = this.add.graphics();
    for (let i = 0; i < 2; i++) {
      g2.save();
      g2.translateCanvas(HOME_X, GROUND - 60 - i * 62);
      drawRoomFrame(g2, 150, 60, true);
      g2.restore();
    }
    drawBattlements(g2, HOME_X, GROUND - 120, 150);
    g2.fillStyle(0x6f5fb8, 1).fillRect(HOME_X - 75, GROUND - 30, 150, 30);
  }

  private createHero(): void {
    const body = drawBlobHero(this, 0, 0, 0x4f8cff, 0.8);
    this.powerText = addText(this, 0, -66, '', 34, 0xffe066);
    this.powerText.setShadow(0, 3, 'rgba(0,0,0,0.6)', 3);
    this.hero = this.add.container(HOME_X, HOME_Y, [body, this.powerText]).setDepth(100);
    this.hero.setSize(130, 150).setInteractive({ useHandCursor: true });
    this.hero.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.busy) this.drag = { x: p.x, y: p.y, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown || this.busy) return;
      this.drag.moved ||= Math.hypot(p.x - this.drag.x, p.y - this.drag.y) > TAP_SLOP;
      if (this.drag.moved) this.hero.setPosition(p.x, p.y);
    });
    const drop = (p: Phaser.Input.Pointer) => {
      const drag = this.drag;
      this.drag = undefined;
      if (!drag?.moved || this.busy) return;
      const i = this.rooms.findIndex((r, at) => !this.state.cleared[at]
        && Math.abs(p.x - r.x) <= ROOM_W / 2 && Math.abs(p.y - r.y) <= this.roomH / 2);
      if (i >= 0) this.enter(i);
      else this.sendHome();
    };
    this.input.on('pointerup', drop);
    this.input.on('pointerupoutside', drop);
  }

  private showTower(): void {
    const { tower, cleared, power } = this.state;
    const rooms = this.level.towers[tower];
    this.layer.removeAll(true);
    this.roomH = Math.min(MAX_ROOM_H, TOWER_H / rooms.length);
    this.rooms = rooms.map((room, i) => {
      const y = GROUND - this.roomH * (i + 0.5);
      const view = createRoom(this, TOWER_X, y, ROOM_W, this.roomH, room, i, cleared[i]);
      if (!cleared[i]) {
        let pressed = false;
        view.setSize(ROOM_W, this.roomH).setInteractive({ useHandCursor: true })
          .on('pointerdown', () => (pressed = true))
          .on('pointerout', () => (pressed = false))
          .on('pointerup', () => {
            if (pressed && !this.drag) this.enter(i);
            pressed = false;
          });
      }
      this.layer.add(view);
      return view;
    });
    const top = GROUND - this.roomH * rooms.length;
    const roof = this.add.graphics();
    drawBattlements(roof, TOWER_X, top, ROOM_W);
    this.layer.add(roof);
    if (tower === this.level.towers.length - 1) this.layer.add(drawPrincess(this, TOWER_X, top - 80));
    this.showNext();
    this.powerText.setText(formatPower(power));
    this.refreshStatus();
  }

  /** 右側預覽下一座塔，方便規劃要保留多少戰力 */
  private showNext(): void {
    const next = this.level.towers[this.state.tower + 1];
    if (!next) return;
    this.layer.add(addText(this, NEXT_X, GROUND - next.length * 58 - 30, '下一座', 24).setAlpha(0.9));
    next.forEach((room, i) => {
      const y = GROUND - 58 * (i + 0.5);
      const g = this.add.graphics().setPosition(NEXT_X, y);
      drawRoomFrame(g, 130, 56, false);
      const color = room.kind === 'sub' || room.kind === 'div' ? 0xffa8a8
        : room.kind === 'monster' ? Palette.white : 0xb2f2bb;
      this.layer.add([g, addText(this, NEXT_X, y, roomLabel(room), 24, color)]);
    });
  }

  private refreshStatus(): void {
    const { tower, cleared, power } = this.state;
    const rooms = this.level.towers[tower];
    const stuck = !cleared.every(Boolean) && rooms.every((r, i) => cleared[i] || apply(power, r) === null);
    this.status
      .setText(stuck ? '剩下的房間都撐不過了：請按「復原」或「重新開始」'
        : `第 ${tower + 1} / ${this.level.towers.length} 座塔`)
      .setColor(stuck ? '#ffc9c9' : '#ffffff');
  }

  private sendHome(): void {
    this.tweens.add({ targets: this.hero, x: HOME_X, y: HOME_Y, duration: MOVE_MS, ease: 'Sine.easeOut' });
  }

  private enter(i: number): void {
    if (this.busy || this.state.cleared[i]) return;
    this.busy = true;
    this.refreshUndoButton();
    const room = this.rooms[i];
    this.tweens.killTweensOf(this.hero);
    this.tweens.add({
      targets: this.hero,
      x: room.x - ROOM_W / 2 + 40,
      y: room.y + 10,
      duration: MOVE_MS,
      ease: 'Sine.easeIn',
      onComplete: () => this.resolve(i),
    });
  }

  private resolve(i: number): void {
    const room = this.level.towers[this.state.tower][i];
    const next = apply(this.state.power, room);
    const view = this.rooms[i];
    if (next === null) {
      playSound('bump');
      this.powerText.setText('0').setColor('#ff8787');
      this.cameras.main.shake(200, 0.012);
      this.tweens.add({ targets: this.hero, angle: 120, scale: 0.4, alpha: 0, duration: 380 });
      this.time.delayedCall(450, () => this.lose());
      return;
    }
    this.history.push({ ...this.state, cleared: [...this.state.cleared] });
    this.state.cleared[i] = true;
    this.state.power = next;
    playSound(room.kind === 'monster' ? 'hit' : room.kind === 'sub' || room.kind === 'div' ? 'bump' : 'coin');
    burst(this, view.x + ROOM_W * 0.22, view.y, 'spark');
    (view.list.slice(1) as Phaser.GameObjects.Text[]).forEach((o) => o.destroy());
    drawRoomFrame((view.list[0] as Phaser.GameObjects.Graphics).clear(), ROOM_W, this.roomH, true);
    view.disableInteractive();
    this.powerText.setText(formatPower(next));
    this.tweens.add({ targets: this.powerText, scale: { from: 1.6, to: 1 }, duration: 220 });
    this.time.delayedCall(180, () => this.afterClear());
  }

  private afterClear(): void {
    const done = this.state.cleared.every(Boolean);
    if (done && this.state.tower === this.level.towers.length - 1) {
      burst(this, TOWER_X, GROUND - this.roomH * this.rooms.length - 80);
      this.time.delayedCall(350, () => this.win());
      return;
    }
    this.sendHome();
    if (!done) {
      this.release();
      this.refreshStatus();
      return;
    }
    this.tweens.add({
      targets: this.layer,
      x: -GAME_WIDTH,
      duration: 260,
      ease: 'Sine.easeIn',
      onComplete: () => {
        const tower = this.state.tower + 1;
        this.state = { ...this.state, tower, cleared: this.level.towers[tower].map(() => false) };
        this.showTower();
        this.layer.x = GAME_WIDTH;
        this.tweens.add({ targets: this.layer, x: 0, duration: 260, ease: 'Sine.easeOut', onComplete: () => this.release() });
      },
    });
  }

  private release(): void {
    this.busy = false;
    this.refreshUndoButton();
  }

  protected undo(): void {
    const state = this.history.pop();
    if (!state) return;
    this.state = state;
    this.showTower();
  }
}
