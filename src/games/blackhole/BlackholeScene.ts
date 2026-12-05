import Phaser from 'phaser';
import { BaseGameScene, TOP_BAR_HEIGHT } from '../../core/BaseGameScene';
import { burst } from '../../core/art';
import { GAME_WIDTH, Palette } from '../../core/Palette';
import { addText, createButton } from '../../core/ui';
import { type HoleView, createHole, createItem, paintHole } from './art';
import { FIELD_H, FIELD_W, KINDS, type Kind, type LevelDef } from './layout';
import { TIERS, levelAt } from './levels';
import { type State, THRESHOLDS, createState, levelOf, moveTo, radiusOf } from './sim';
import { playSound } from '../../core/audio';

const LEFT = (GAME_WIDTH - FIELD_W) / 2;
const TOP = 270;
const HUD_Y = TOP_BAR_HEIGHT + 48;
const TARGET_Y = 234;
const HINT_Y = 1214;
const BAR_Y = 1254;
const BAR_W = 520;
const SWALLOW_MS = 200;
const END_DELAY_MS = 450;

export class BlackholeScene extends BaseGameScene {
  private def!: LevelDef;
  private sim!: State;
  private items: Phaser.GameObjects.Image[] = [];
  private hole!: HoleView;
  private bar!: Phaser.GameObjects.Graphics;
  private barText!: Phaser.GameObjects.Text;
  private clock!: Phaser.GameObjects.Text;
  private counters = new Map<Kind, Phaser.GameObjects.Text>();
  private remaining = 0;
  private started = false;
  private done = false;
  /** 場景實例會重複使用，換關與重新開始都保留；重新整理即回到限時 */
  private timed = true;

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

  protected supportsPause(): boolean {
    return true;
  }

  protected backScene(): { key: string; data?: object; label: string } {
    return { key: 'LevelGridScene', data: { id: this.gameDef.id, groupId: this.tier.id }, label: '選關' };
  }

  protected buildLevel(index: number): void {
    this.def = levelAt(this.tierIndex, index);
    this.sim = createState(this.def);
    this.remaining = this.def.time;
    this.started = false;
    this.done = false;

    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.4).fillRoundedRect(LEFT - 10, TOP - 10, FIELD_W + 20, FIELD_H + 26, 24);
    g.fillStyle(0xdce3f8, 1).fillRoundedRect(LEFT, TOP, FIELD_W, FIELD_H, 18);
    this.items = this.def.items.map((i) => createItem(this, LEFT + i.x, TOP + i.y, i.kind));
    this.hole = createHole(this, LEFT + this.sim.x, TOP + this.sim.y);

    this.clock = addText(this, GAME_WIDTH / 2, HUD_Y, '', 40);
    this.createTimeToggle();
    this.createTargets();
    addText(this, GAME_WIDTH / 2, HINT_Y, this.def.hint, 24);
    this.bar = this.add.graphics();
    this.barText = addText(this, GAME_WIDTH / 2, BAR_Y, '', 22).setStroke('#000000', 4);
    this.refresh();
    this.bindPointer();
  }

  private createTimeToggle(): void {
    createButton(this, 110, HUD_Y, 180, 64, `限時：${this.timed ? '開' : '關'}`, () => {
      this.timed = !this.timed;
      this.restartLevel();
    }, this.timed ? Palette.success : Palette.neutral);
  }

  private createTargets(): void {
    addText(this, 90, TARGET_Y, '目標', 28);
    this.counters = new Map(this.def.targets.map((kind, i) => {
      const x = 200 + i * 150;
      createItem(this, x, TARGET_Y, kind).setScale(0.65);
      return [kind, addText(this, x + 62, TARGET_Y, '', 30)];
    }));
  }

  /** 按住場地時黑洞就在指標位置；移動途中掃過的東西一樣會吞下 */
  private bindPointer(): void {
    let holding = false;
    const follow = (p: Phaser.Input.Pointer) => this.moveHole(p.x - LEFT, p.y - TOP);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.y < TOP || this.done) return;
      holding = true;
      this.started = true;
      follow(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (holding && p.isDown) follow(p);
    });
    const release = () => (holding = false);
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
  }

  private moveHole(x: number, y: number): void {
    if (this.done) return;
    const before = this.sim.points;
    const eaten = moveTo(this.sim, this.def, x, y);
    this.hole.box.setPosition(LEFT + this.sim.x, TOP + this.sim.y);
    for (const i of eaten) this.swallow(i);
    if (this.sim.points !== before) {
      if (levelOf(this.sim.points) !== levelOf(before)) {
        this.tweens.add({ targets: this.hole.box, scale: { from: 1.3, to: 1 }, duration: 240, ease: 'Back.easeOut' });
        burst(this, this.hole.box.x, this.hole.box.y, 'spark');
        playSound('level');
      }
      this.refresh();
    }
    if (this.sim.left === 0 && !this.done) this.finish(true);
  }

  update(_time: number, delta: number): void {
    if (this.done || !this.started || !this.timed) return;
    this.remaining = Math.max(0, this.remaining - Math.min(delta / 1000, 0.1));
    if (this.remaining === 0) this.finish(false, '時間到');
    this.refreshClock();
  }

  private swallow(i: number): void {
    playSound('gulp');
    const view = this.items[i];
    this.tweens.add({
      targets: view,
      x: LEFT + this.sim.x,
      y: TOP + this.sim.y,
      scale: 0,
      angle: 240,
      duration: SWALLOW_MS,
      ease: 'Cubic.easeIn',
      onComplete: () => view.destroy(),
    });
    if (this.def.items[i].kind === 'bomb' && !this.done) {
      playSound('boom');
      this.cameras.main.shake(250, 0.015);
      this.finish(false, '吞到炸彈了');
    }
  }

  private finish(won: boolean, reason = ''): void {
    this.done = true;
    this.refresh();
    if (!won) addText(this, GAME_WIDTH / 2, TOP + FIELD_H / 2, reason, 60, Palette.danger).setStroke('#ffffff', 10).setDepth(40);
    this.time.delayedCall(END_DELAY_MS, () => (won ? this.win() : this.lose()));
  }

  private refreshClock(): void {
    if (!this.timed) {
      this.clock.setText('不限時間').setColor('#ffffff');
      return;
    }
    this.clock.setText(`剩 ${Math.ceil(this.remaining)} 秒`).setColor(this.remaining <= 10 ? '#ff8787' : '#ffffff');
  }

  private refresh(): void {
    const level = levelOf(this.sim.points);
    paintHole(this.hole, radiusOf(this.sim.points), level);
    this.counters.forEach((text, kind) => {
      const left = this.sim.items.filter((i) => i?.kind === kind).length;
      text.setText(left > 0 ? `×${left}` : '完成');
    });
    // 吞不下的東西調淡
    this.sim.items.forEach((item, i) => {
      if (item) this.items[i].setAlpha(KINDS[item.kind].size <= level ? 1 : 0.7);
    });
    const base = THRESHOLDS[level - 1];
    const next = THRESHOLDS[level] as number | undefined;
    const ratio = next === undefined ? 1 : (this.sim.points - base) / (next - base);
    const x = (GAME_WIDTH - BAR_W) / 2;
    this.bar.clear();
    this.bar.fillStyle(Palette.shadow, 0.5).fillRoundedRect(x, BAR_Y - 17, BAR_W, 34, 17);
    if (ratio > 0) this.bar.fillStyle(Palette.success, 1).fillRoundedRect(x, BAR_Y - 17, Math.max(34, BAR_W * ratio), 34, 17);
    this.barText.setText(`黑洞等級 ${level}${next === undefined ? '（最大）' : `　再吞 ${next - this.sim.points} 點升級`}`);
    this.refreshClock();
  }
}
