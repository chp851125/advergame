import Phaser from 'phaser';
import { Palette, shade } from '../../core/Palette';
import { addText } from '../../core/ui';

const SPRITE_SCALE = 0.5;
const GOLDEN_ANGLE = 2.39996;

const UNITS = ['', '萬', '億', '兆', '京', '垓', '秭', '穰'];

/** 超過四位數改用中文單位，數字部分最多 4 位 */
export function formatCount(n: number): string {
  let value = n;
  let unit = 0;
  while (value >= 10000 && unit < UNITS.length - 1) {
    value /= 10000;
    unit++;
  }
  if (unit === 0) return String(value);
  return `${value < 100 ? Math.floor(value * 10) / 10 : Math.floor(value)}${UNITS[unit]}`;
}

export class Bubble {
  readonly root: Phaser.GameObjects.Container;
  private bg: Phaser.GameObjects.Graphics;
  private text: Phaser.GameObjects.Text;

  constructor(private scene: Phaser.Scene, private color: number, private size: number, value: number) {
    this.bg = scene.add.graphics();
    this.text = addText(scene, 0, 0, '', size);
    this.root = scene.add.container(0, 0, [this.bg, this.text]);
    this.set(value, false);
  }

  set(value: number, pop = true): void {
    this.text.setText(formatCount(value));
    const h = this.size + 24;
    const w = Math.max(h * 1.6, this.text.width + this.size);
    this.bg.clear();
    this.bg.fillStyle(Palette.shadow, 0.28).fillRoundedRect(-w / 2, -h / 2 + 7, w, h, h / 2);
    this.bg.fillStyle(Palette.white, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    this.bg.fillStyle(this.color, 1).fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, h / 2 - 5);
    if (!pop) return;
    this.scene.tweens.killTweensOf(this.root);
    this.root.setScale(1.3);
    this.scene.tweens.add({ targets: this.root, scale: 1, duration: 180, ease: 'Quad.easeOut' });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.root);
    this.root.destroy();
  }
}

interface Unit {
  index: number;
  x: number;
  y: number;
  holder: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
}

/** 螺旋排列的人群與數字氣泡；sprite 建立一次後重複使用 */
export class Squad {
  readonly root: Phaser.GameObjects.Container;
  readonly body: Phaser.GameObjects.Container;
  readonly bubble: Bubble;
  private units: Unit[];
  private shown = 0;

  constructor(
    private scene: Phaser.Scene,
    texture: 'hero_blue' | 'hero_red',
    private max: number,
    count: number,
  ) {
    const capacity = texture === 'hero_blue' ? max : Math.min(max, count);
    // 依 y 排序加入容器，讓前排蓋住後排
    const spots = Array.from({ length: capacity }, (_, index) => {
      const r = 14 * Math.sqrt(index);
      const a = index * GOLDEN_ANGLE;
      return { index, x: Math.cos(a) * r, y: Math.sin(a) * r * 0.75 };
    }).sort((a, b) => a.y - b.y);
    this.units = spots.map((s) => {
      const sprite = scene.add.image(0, 3, texture).setScale(SPRITE_SCALE);
      const holder = scene.add.container(s.x, s.y, [sprite]).setVisible(false);
      scene.tweens.add({ targets: sprite, y: -3, duration: 350, yoyo: true, repeat: -1,
        ease: 'Sine.easeInOut', delay: Math.random() * 350 });
      return { ...s, holder, sprite };
    });
    this.body = scene.add.container(0, 0, this.units.map((u) => u.holder));
    const color = texture === 'hero_blue' ? 0x2b7fff : shade(Palette.danger, -0.12);
    this.bubble = new Bubble(scene, color, 36, count);
    this.root = scene.add.container(0, 0, [this.body, this.bubble.root]);
    this.setCount(count, false);
  }

  setCount(count: number, animate = true): void {
    const visible = Phaser.Math.Clamp(count, 0, this.units.length);
    const scale = 1 - 0.4 * Phaser.Math.Clamp((visible - 1) / (Math.min(this.max, 50) - 1), 0, 1);
    for (const u of this.units) {
      const on = u.index < visible;
      u.holder.setVisible(on);
      if (!on) continue;
      this.scene.tweens.killTweensOf(u.holder);
      if (animate && u.index >= this.shown) {
        u.holder.setPosition(0, 0).setScale(0);
        this.scene.tweens.add({ targets: u.holder, x: u.x, y: u.y, scale, duration: 150 });
      } else {
        u.holder.setPosition(u.x, u.y).setScale(scale);
      }
    }
    this.shown = visible;
    this.bubble.root.y = -(10.5 * Math.sqrt(visible) + 66);
    this.bubble.set(count, animate);
  }

  /** 死亡：四散並淡出 */
  scatter(): void {
    for (const u of this.units) {
      if (u.index >= this.shown) continue;
      const a = Math.random() * Math.PI * 2;
      const d = 140 + Math.random() * 220;
      this.scene.tweens.killTweensOf(u.holder);
      this.scene.tweens.add({ targets: u.holder, x: Math.cos(a) * d, y: Math.sin(a) * d,
        angle: Phaser.Math.Between(-240, 240), alpha: 0, duration: 450, ease: 'Cubic.easeOut' });
    }
    this.scene.tweens.add({ targets: this.bubble.root, alpha: 0, duration: 300 });
  }

  destroy(): void {
    for (const u of this.units) this.scene.tweens.killTweensOf([u.holder, u.sprite]);
    this.scene.tweens.killTweensOf(this.body);
    this.bubble.destroy();
    this.root.destroy();
  }
}
