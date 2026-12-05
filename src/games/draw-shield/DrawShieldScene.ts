import Phaser from 'phaser';
import { BaseGameScene } from '../../core/BaseGameScene';
import { burst } from '../../core/art';
import { Palette } from '../../core/Palette';
import { addText } from '../../core/ui';
import { createBee, createDog, createRock, drawArena, drawHive, drawStroke } from './art';
import { LEVELS, type LevelDef, TIERS, hintFor } from './levels';
import { DRAW_TOP, type MatterLib, MIN_LENGTH, Pen, SURVIVE_FRAMES, Sim } from './sim';
import { playSound } from '../../core/audio';

const FRAME_MS = 1000 / 60;
const RESULT_DELAY_MS = 550;
const BAR_W = 460;
const BAR_X = 170;
const BAR_Y = 1235;
const INFO_X = 260;

export class DrawShieldScene extends BaseGameScene {
  private def!: LevelDef;
  private pen?: Pen;
  private sim?: Sim;
  private stroke!: Phaser.GameObjects.Graphics;
  private bar!: Phaser.GameObjects.Graphics;
  private message!: Phaser.GameObjects.Text;
  private clock!: Phaser.GameObjects.Text;
  private dogs: Phaser.GameObjects.Container[] = [];
  private rocks: Phaser.GameObjects.Container[] = [];
  private bees: Phaser.GameObjects.Image[] = [];
  private accumulator = 0;
  private done = false;

  constructor() {
    super('draw-shield', 'draw-shield-play');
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

  protected supportsPause(): boolean {
    return true;
  }

  protected buildLevel(index: number): void {
    const offset = TIERS.slice(0, this.tierIndex).reduce((sum, t) => sum + t.count, 0);
    this.def = LEVELS[offset + index];
    this.pen = undefined;
    this.sim = undefined;
    this.accumulator = 0;
    this.done = false;
    this.bees = [];

    const back = this.add.graphics();
    drawArena(back, this.def.terrain);
    for (const [x, y] of this.def.hives) drawHive(back, x, y);
    this.dogs = this.def.dogs.map(([x, y]) => createDog(this, x, y).setDepth(5));
    this.rocks = (this.def.rocks ?? []).map(([x, y, r]) => createRock(this, x, y, r).setDepth(6));
    this.stroke = this.add.graphics().setDepth(8);
    // 場地從 y=216 開始，資訊框需整個在它上方，且不碰到右側暫停鈕
    this.add.graphics().fillStyle(Palette.shadow, 0.35).fillRoundedRect(20, 119, 480, 90, 24);
    this.clock = addText(this, INFO_X, 146, `撐住 ${(SURVIVE_FRAMES / 60).toFixed(1)} 秒`, 32);
    this.message = addText(this, INFO_X, 187, hintFor(this.def, offset + index), 24);

    this.add.graphics().setDepth(29).fillStyle(Palette.shadow, 0.65).fillRoundedRect(40, BAR_Y - 28, 640, 56, 28);
    addText(this, 105, BAR_Y, '墨水', 28).setDepth(31);
    this.bar = this.add.graphics().setDepth(30);
    this.refreshBar();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.startStroke(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.moveStroke(p));
    this.input.on('pointerup', () => this.endStroke());
    this.input.on('pointerupoutside', () => this.endStroke());
  }

  private startStroke(p: Phaser.Input.Pointer): void {
    if (this.sim || this.pen || p.y < DRAW_TOP) return;
    this.pen = new Pen(this.def);
    this.moveStroke(p);
  }

  private moveStroke(p: Phaser.Input.Pointer): void {
    if (!this.pen || this.sim) return;
    this.pen.extend(p.x, p.y);
    this.stroke.clear();
    drawStroke(this.stroke, this.pen.points);
    this.refreshBar();
  }

  /** 放開手指：線開始往下掉，蜜蜂出動 */
  private endStroke(): void {
    const pen = this.pen;
    if (!pen || this.sim) return;
    if (pen.length < MIN_LENGTH) {
      this.pen = undefined;
      this.stroke.clear();
      this.refreshBar();
      return;
    }
    const matter = (Phaser.Physics.Matter as unknown as { Matter: MatterLib }).Matter;
    this.sim = new Sim(matter, this.def, pen.points);
    playSound('buzz');
    this.message.setText('');
  }

  update(_time: number, delta: number): void {
    // 暫停視窗可能吃掉放開事件
    if (this.pen && !this.sim && !this.input.activePointer.isDown) this.endStroke();
    const sim = this.sim;
    if (!sim || this.done) return;
    // 固定步長，畫面更新率不同結果也一致
    this.accumulator = Math.min(this.accumulator + delta, FRAME_MS * 4);
    while (this.accumulator >= FRAME_MS && sim.status === 'run') {
      this.accumulator -= FRAME_MS;
      sim.step();
    }
    this.syncViews(sim);
    this.clock.setText(`撐住 ${(Math.max(0, SURVIVE_FRAMES - sim.frame) / 60).toFixed(1)} 秒`);
    if (sim.status !== 'run') this.finish(sim);
  }

  private syncViews(sim: Sim): void {
    this.stroke.clear();
    drawStroke(this.stroke, sim.linePoints());
    sim.dogs.forEach((b, i) => this.dogs[i].setPosition(b.position.x, b.position.y));
    sim.rocks.forEach(({ body }, i) => this.rocks[i].setPosition(body.position.x, body.position.y).setRotation(body.angle));
    sim.bees.forEach((b, i) => {
      this.bees[i] ??= createBee(this, b.position.x, b.position.y).setDepth(12);
      const vx = b.velocity.x;
      if (Math.abs(vx) > 0.2) this.bees[i].setFlipX(vx < 0);
      this.bees[i].setPosition(b.position.x, b.position.y).setRotation(Math.sin(sim.frame * 0.6 + i) * 0.15);
    });
  }

  private finish(sim: Sim): void {
    this.done = true;
    if (sim.status === 'win') {
      for (const bee of this.bees) this.tweens.add({ targets: bee, alpha: 0, y: bee.y - 60, duration: 350 });
      for (const dog of this.dogs) {
        burst(this, dog.x, dog.y, 'spark');
        this.tweens.add({ targets: dog, y: dog.y - 18, duration: 130, yoyo: true });
      }
      this.time.delayedCall(RESULT_DELAY_MS, () => this.win());
    } else {
      this.message.setText(sim.reason).setColor('#ffa8a8');
      for (const dog of this.dogs) this.tweens.add({ targets: dog, angle: 25, duration: 70, yoyo: true, repeat: 3 });
      this.time.delayedCall(RESULT_DELAY_MS, () => this.lose());
    }
  }

  private refreshBar(): void {
    const ratio = 1 - Math.min(1, (this.pen?.length ?? 0) / this.def.ink);
    this.bar.clear();
    this.bar.fillStyle(Palette.white, 0.2).fillRoundedRect(BAR_X, BAR_Y - 11, BAR_W, 22, 11);
    if (ratio > 0.005) {
      this.bar.fillStyle(ratio > 0.25 ? Palette.secondary : Palette.danger, 1)
        .fillRoundedRect(BAR_X, BAR_Y - 11, Math.max(22, BAR_W * ratio), 22, 11);
    }
  }
}
