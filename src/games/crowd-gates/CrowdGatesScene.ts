import Phaser from 'phaser';
import { BaseGameScene, HUD_TEXT_X, TOP_BAR_HEIGHT } from '../../core/BaseGameScene';
import { GAME_HEIGHT, GAME_WIDTH, Palette, mixColor } from '../../core/Palette';
import { getDifficulty } from '../../core/mode';
import { makeRng } from '../../core/rng';
import { addText } from '../../core/ui';
import { ROWS_PER_WAVE, RULES, type Rules, applyOpt, bestFinal, generateBlock, settle } from './generator';
import { GATE_COLOR, type OptionView, type Row, createBossRow, createOptionRow, destroyRow, gateLabel } from './rows';
import { Squad, formatCount } from './Squad';
import { ensureCrowdTextures } from './textures';
import { playSound } from '../../core/audio';

const CROWD_Y = 1000;
const MIN_X = 60;
const MAX_X = 660;
/** 每波加速比例，不設上限 */
const WAVE_SPEEDUP = 0.05;
const FOLLOW_RATE = 15; // 約 0.2 秒到位
const START_COUNT = 10;
const FIRST_ROW_Y = 420;
/** 打倒 BOSS 後下一波的起點，比開場遠，中間是一小段空路 */
const NEXT_WAVE_Y = 100;
const ROW_SPACING = 430;
const BOSS_SPACING = 520;
const DESPAWN_Y = 1400;
const HORIZON = 270;
const CONTROLS_BOTTOM = TOP_BAR_HEIGHT + 90;
const BOSS_FIGHT_MS = 500;

/** 本次 session 各難度最高波數，只存在記憶體 */
const bestWaves = new Map<string, number>();

export class CrowdGatesScene extends BaseGameScene {
  private wave = 1;
  private passed = 0;
  private rules: Rules = RULES.normal;
  private count = START_COUNT;
  private rng: () => number = Math.random;
  private rows: Row[] = [];
  private crowd!: Squad;
  private targetX = GAME_WIDTH / 2;
  private fighting = false;
  private dead = false;
  private scrollers: Phaser.GameObjects.TileSprite[] = [];
  private clouds: Phaser.GameObjects.Image[] = [];

  constructor() {
    super('crowd-gates');
  }

  protected isEndless(): boolean {
    return true;
  }

  protected supportsUndo(): boolean {
    return false;
  }

  protected supportsPause(): boolean {
    return true;
  }

  protected getTotalLevels(): number {
    return 0;
  }

  protected getHudText(): string {
    return `第 ${this.wave} 波　${this.passed}/${ROWS_PER_WAVE}`;
  }

  protected getResultText(): string {
    return `撐到第 ${this.wave} 波｜最高 第 ${bestWaves.get(getDifficulty()) ?? this.wave} 波`;
  }

  protected buildLevel(): void {
    ensureCrowdTextures(this);
    this.wave = 1;
    this.passed = 0;
    this.rules = RULES[getDifficulty()] ?? RULES.normal;
    this.count = START_COUNT;
    this.rng = makeRng(Date.now());
    this.rows = [];
    this.targetX = GAME_WIDTH / 2;
    this.fighting = false;
    this.dead = false;
    this.createBackground();
    this.crowd = new Squad(this, 'hero_blue', 50, this.count);
    this.crowd.root.setPosition(this.targetX, CROWD_Y).setDepth(100);
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      // 滑鼠移向頂部按鈕時不帶動人群
      if (p.y < CONTROLS_BOTTOM) return;
      this.targetX = Phaser.Math.Clamp(p.x, MIN_X, MAX_X);
    });
    this.refreshHud();
    this.spawnBlock(FIRST_ROW_Y);
    if (import.meta.env.DEV) this.selfCheck();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 100) / 1000;
    for (const cloud of this.clouds) {
      cloud.x += cloud.scale * 14 * dt;
      if (cloud.x > GAME_WIDTH + 100) cloud.x = -100;
    }
    if (this.dead) return;
    const crowd = this.crowd.root;
    crowd.x += (this.targetX - crowd.x) * (1 - Math.exp(-FOLLOW_RATE * dt));
    if (!this.fighting) this.scroll(this.speed() * dt);
    this.refreshRows();
  }

  private speed(): number {
    const speedup = 1 + WAVE_SPEEDUP * (this.wave - 1);
    return (ROW_SPACING / this.rules.rowSeconds) * speedup;
  }

  private scroll(dy: number): void {
    for (const tile of this.scrollers) tile.tilePositionY -= dy / tile.tileScaleY;
    // 判定途中可能產生新區塊，因此走訪副本
    for (const row of [...this.rows]) {
      row.view.y += dy;
      if (!row.judged && row.view.y >= CROWD_Y) {
        row.judged = true;
        if (row.boss) {
          row.view.y = CROWD_Y;
          this.fightBoss(row);
          break;
        }
        this.resolve(row);
        if (this.dead) break;
      }
    }
    this.rows = this.rows.filter((row) => {
      if (row.view.y <= DESPAWN_Y) return true;
      destroyRow(this, row);
      return false;
    });
  }

  /** 遠方淡入，並加亮人群目前對準的選項 */
  private refreshRows(): void {
    const next = this.rows.find((r) => !r.judged);
    for (const row of this.rows) {
      row.view.alpha = row.fade.a * Phaser.Math.Clamp((row.view.y - 150) / 150, 0, 1);
      if (row.judged) continue;
      const aimed = row === next ? this.aimedIndex(row) : -1;
      row.options.forEach((o, i) => {
        o.glow.setVisible(i === aimed);
        o.box.setScale(i === aimed ? 1.05 : 1);
      });
    }
  }

  private aimedIndex(row: Row): number {
    const n = row.options.length;
    return Phaser.Math.Clamp(Math.floor((this.crowd.root.x / GAME_WIDTH) * n), 0, n - 1);
  }

  private spawnBlock(firstY: number): void {
    const block = generateBlock(this.wave, this.count, this.rng, this.rules);
    const rows = block.segs.map((seg, i) => createOptionRow(this, seg, firstY - ROW_SPACING * i));
    const lastY = firstY - ROW_SPACING * (block.segs.length - 1);
    rows.push(createBossRow(this, block.boss, lastY - BOSS_SPACING));
    for (const row of rows) {
      row.fade.a = 0;
      this.tweens.add({ targets: row.fade, a: 1, duration: 300 });
    }
    this.rows.push(...rows);
    this.refreshRows();
  }

  private resolve(row: Row): void {
    const index = this.aimedIndex(row);
    const option = row.options[index];
    const before = this.count;
    this.passed++;
    this.refreshHud();
    this.count = Math.max(0, applyOpt(before, option.opt));
    row.options.forEach((o, i) => {
      o.glow.setVisible(false);
      o.box.setScale(1);
      if (i !== index) this.tweens.add({ targets: o.box, alpha: 0.35, duration: 200 });
    });
    if (option.opt.type === 'gate') this.passGate(option, option.opt, before);
    else this.fightEnemy(row, option);
    this.crowd.setCount(this.count);
    if (this.count <= 0) this.die();
  }

  private passGate(option: OptionView, gate: Extract<OptionView['opt'], { type: 'gate' }>, before: number): void {
    const color = GATE_COLOR[gate.op];
    this.particles(this.crowd.root.x, CROWD_Y - 40, 'spark', 12, [color, mixColor(color, Palette.white, 0.5)], 420);
    this.floatText(gateLabel(gate), this.count >= before ? color : Palette.danger);
    playSound(this.count >= before ? 'coin' : 'bump');
    this.tweens.add({ targets: option.box, alpha: 0, scale: 1.25, duration: 180 });
  }

  private fightEnemy(row: Row, option: OptionView): void {
    const squad = option.squad;
    if (!squad || option.opt.type !== 'enemy') return;
    const x = this.crowd.root.x;
    const dx = (x - option.box.x) * 0.7;
    this.floatText(`−${formatCount(option.opt.n)}`, Palette.danger);
    playSound('hit');
    this.tweens.add({ targets: this.crowd.body, y: -35, duration: 125, yoyo: true });
    this.tweens.add({
      targets: squad.root,
      x: dx,
      y: CROWD_Y - row.view.y,
      duration: 250,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.particles(x, CROWD_Y - 30, 'spark', 14, [0xffffff, 0xced4da, 0xadb5bd], 240);
        this.particles(x, CROWD_Y - 40, 'star', 6, [0xffffff], 380);
        this.tweens.add({ targets: squad.root, scale: 0, alpha: 0, duration: 150 });
      },
    });
  }

  private fightBoss(row: Row): void {
    const boss = row.boss;
    if (!boss) return;
    this.fighting = true;
    this.tweens.add({ targets: this.crowd.body, y: -60, duration: 110, yoyo: true, repeat: 1 });
    this.tweens.add({ targets: boss.image, angle: { from: -7, to: 7 }, duration: 80, yoyo: true, repeat: 2 });
    for (const delay of [60, 220, 380]) {
      this.time.delayedCall(delay, () => {
        playSound('hit');
        const x = this.crowd.root.x + Phaser.Math.Between(-70, 70);
        this.particles(x, CROWD_Y - 60, 'spark', 10, [0xffffff, 0xced4da, 0xadb5bd], 260);
        this.particles(x, CROWD_Y - 70, 'star', 4, [0xffffff], 420);
      });
    }
    this.time.delayedCall(BOSS_FIGHT_MS, () => {
      this.count = Math.max(0, this.count - boss.value);
      this.floatText(`−${formatCount(boss.value)}`, Palette.danger);
      this.crowd.setCount(this.count);
      if (this.count <= 0) {
        this.die();
        return;
      }
      boss.bubble.root.setVisible(false);
      this.tweens.killTweensOf(boss.image);
      this.tweens.add({ targets: boss.image, scale: 0, angle: 180, duration: 220 });
      this.nextWave();
    });
  }

  private nextWave(): void {
    this.wave++;
    playSound('level');
    this.passed = 0;
    this.fighting = false;
    this.refreshHud();
    this.particles(GAME_WIDTH / 2, 700, 'confetti', 70,
      [Palette.primary, Palette.secondary, Palette.accent, Palette.success, Palette.white], 750);
    this.cameras.main.flash(150, 255, 255, 255);
    this.cameras.main.shake(200, 0.01);
    const settled = settle(this.count);
    const cycled = settled !== this.count;
    if (cycled) {
      this.count = settled;
      this.crowd.setCount(this.count);
    }
    this.showBanner(cycled);
    this.spawnBlock(NEXT_WAVE_Y);
  }

  private showBanner(cycled: boolean): void {
    const line = (y: number, label: string, size: number, color: number) =>
      addText(this, 0, y, label, size, color).setStroke('#263056', 16);
    const banner = this.add.container(GAME_WIDTH / 2, -80, [line(0, `第 ${this.wave} 波`, 100, 0xffe066)])
      .setDepth(300);
    if (cycled) banner.add(line(110, '輪迴！人數 ÷1兆', 56, Palette.white));
    this.tweens.chain({
      targets: banner,
      tweens: [
        { y: 560, duration: 300, ease: 'Back.easeOut' },
        { alpha: 0, scale: 1.2, delay: cycled ? 1200 : 400, duration: 250 },
      ],
      onComplete: () => banner.destroy(),
    });
  }

  private die(): void {
    this.dead = true;
    bestWaves.set(getDifficulty(), Math.max(bestWaves.get(getDifficulty()) ?? 1, this.wave));
    this.crowd.scatter();
    this.time.delayedCall(500, () => this.lose());
  }

  private floatText(label: string, color: number): void {
    const x = Phaser.Math.Clamp(this.crowd.root.x, 130, GAME_WIDTH - 130);
    const text = addText(this, x, CROWD_Y - 190, label, 56, color).setStroke('#ffffff', 12).setDepth(210);
    this.tweens.add({ targets: text, y: text.y - 110, alpha: 0, duration: 800, ease: 'Cubic.easeIn',
      onComplete: () => text.destroy() });
  }

  private particles(x: number, y: number, key: string, amount: number, tint: number[], speed: number): void {
    const emitter = this.add.particles(x, y, key, {
      speed: { min: speed * 0.35, max: speed },
      angle: { min: 0, max: 360 },
      rotate: { min: 0, max: 360 },
      scale: { start: 1.2, end: 0.2 },
      alpha: { start: 1, end: 0 },
      lifespan: { min: 350, max: 700 },
      gravityY: 500,
      tint,
      emitting: false,
    });
    emitter.setDepth(200);
    emitter.explode(amount);
    this.time.delayedCall(750, () => emitter.destroy());
  }

  private createBackground(): void {
    const g = this.add.graphics().setDepth(-90);
    const bands = (top: number, bottom: number, from: number, to: number) => {
      for (let y = top; y < bottom; y += 6) {
        g.fillStyle(mixColor(from, to, (y - top) / (bottom - top)), 1).fillRect(0, y, GAME_WIDTH, 6);
      }
    };
    bands(0, HORIZON, 0x6ec6ff, 0xe3f6ff);
    bands(HORIZON, GAME_HEIGHT, 0x7d8aa8, 0x434d6b);
    g.fillStyle(Palette.white, 0.7).fillRect(0, HORIZON, GAME_WIDTH, 5);

    this.clouds = [[120, 150, 0.9], [420, 215, 0.6], [630, 130, 0.75]].map(([x, y, s]) =>
      this.add.image(x, y, 'cloud').setScale(s).setDepth(-80));

    const h = GAME_HEIGHT - HORIZON;
    const tile = (x: number, w: number, key: string) =>
      this.add.tileSprite(x, HORIZON + h / 2, w, h, key).setDepth(-70);
    const rightEdge = tile(GAME_WIDTH - 16, 32, 'grass_edge').setFlipX(true);
    rightEdge.tilePositionY = 128;
    this.scrollers = [tile(240, 16, 'road_dash'), tile(480, 16, 'road_dash'), tile(16, 32, 'grass_edge'), rightEdge];

    // 讓頂部列的白字在天空上仍清楚
    this.add.graphics().setDepth(499)
      .fillStyle(Palette.shadow, 0.45)
      .fillRoundedRect(HUD_TEXT_X - 122, TOP_BAR_HEIGHT / 2 - 32, 244, 64, 32);
  }

  /** DEV：每波都走最佳路徑模擬 30 波，確認產生器不會出無解區塊 */
  private selfCheck(): void {
    const rng = makeRng(Date.now() + 1);
    let count = START_COUNT;
    for (let wave = 1; wave <= 30; wave++) {
      const block = generateBlock(wave, count, rng, this.rules);
      const best = bestFinal(count, block.segs);
      if (best <= block.boss) {
        console.warn(`crowd-gates：第 ${wave} 波無解（起始 ${count}，最佳 ${best}，BOSS ${block.boss}）`);
        return;
      }
      count = settle(best - block.boss);
    }
  }
}
