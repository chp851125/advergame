import Phaser from 'phaser';
import { Palette, shade } from './Palette';
import { type Pt, type Seg, rotateAbout } from './plate';

export const WOOD = [0xd9a066, 0xc98a4b, 0xe3b778, 0xb97a45, 0xd18f5c, 0xcfa15f];

function stroke(g: Phaser.GameObjects.Graphics, segs: readonly Seg[], width: number, color: number, alpha: number, dy = 0): void {
  g.lineStyle(width, color, alpha).fillStyle(color, alpha);
  for (const [a, b] of segs) {
    g.lineBetween(a.x, a.y + dy, b.x, b.y + dy);
    g.fillCircle(a.x, a.y + dy, width / 2).fillCircle(b.x, b.y + dy, width / 2);
  }
}

/** 以世界座標畫圓角木板，holes 為板上的孔 */
export function drawPlate(
  scene: Phaser.Scene,
  segs: readonly Seg[],
  half: number,
  color: number,
  holes: readonly Pt[] = [],
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  stroke(g, segs, half * 2, Palette.shadow, 0.22, 8);
  stroke(g, segs, half * 2, shade(color, -0.4), 1);
  stroke(g, segs, half * 2 - 8, color, 1);
  stroke(g, segs, 6, shade(color, 0.18), 1, -half * 0.45);
  for (const h of holes) {
    g.fillStyle(shade(color, -0.4), 1).fillCircle(h.x, h.y, 17);
    g.fillStyle(0x4a2f1d, 1).fillCircle(h.x, h.y + 2, 13);
  }
  return g;
}

/** 讓以世界座標畫好的木板繞 pivot 轉 angle，再往下位移 dy */
export function turnPlate(g: Phaser.GameObjects.Graphics, pivot: Pt, angle: number, dy = 0): void {
  const origin = rotateAbout({ x: 0, y: 0 }, pivot, angle);
  g.setPosition(origin.x, origin.y + dy).setRotation(angle);
}

/** 木板掉出畫面 */
export function dropPlate(scene: Phaser.Scene, g: Phaser.GameObjects.Graphics, center: Pt, from = 0): void {
  const spin = center.x < 360 ? -0.7 : 0.7;
  const t = { v: 0 };
  g.setDepth(60);
  scene.tweens.add({
    targets: t,
    v: 1,
    duration: 600,
    ease: 'Quad.easeIn',
    onUpdate: () => {
      const origin = rotateAbout({ x: 0, y: 0 }, center, spin * t.v);
      const base = rotateAbout({ x: 0, y: 0 }, center, from);
      g.setPosition(base.x + origin.x, base.y + origin.y + 1000 * t.v).setRotation(from + spin * t.v);
      g.setAlpha(1 - t.v * 0.6);
    },
    onComplete: () => g.destroy(),
  });
}

export function drawScrew(scene: Phaser.Scene, x: number, y: number, r: number, color: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(Palette.shadow, 0.3).fillCircle(0, 4, r);
  g.fillStyle(shade(color, -0.4), 1).fillCircle(0, 0, r);
  g.fillStyle(color, 1).fillCircle(0, -1, r - 4);
  g.fillStyle(shade(color, 0.45), 0.9).fillEllipse(-r * 0.3, -r * 0.42, r * 0.6, r * 0.3);
  g.fillStyle(shade(color, -0.5), 1)
    .fillRoundedRect(-r * 0.55, -r * 0.13, r * 1.1, r * 0.26, r * 0.1)
    .fillRoundedRect(-r * 0.13, -r * 0.55, r * 0.26, r * 1.1, r * 0.1);
  return scene.add.container(x, y, [g]);
}
