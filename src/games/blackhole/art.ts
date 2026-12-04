import Phaser from 'phaser';
import { Palette, shade } from '../../core/Palette';
import { addText } from '../../core/ui';
import { PILL } from './levels';

const HOLE_RIM = 0x7048e8;

/** 尺寸 1-5：糖果、小雞、樹、汽車、房子 */
function drawThing(g: Phaser.GameObjects.Graphics, kind: string): void {
  const white = Palette.white;
  const ink = Palette.ink;
  switch (kind) {
    case '1':
      g.fillStyle(0xff6fa5, 1).fillTriangle(-26, -12, -26, 12, -8, 0).fillTriangle(26, -12, 26, 12, 8, 0);
      g.fillCircle(0, 0, 15);
      g.fillStyle(white, 0.7).fillEllipse(-5, -6, 10, 7);
      break;
    case '2':
      g.fillStyle(0xffd43b, 1).fillCircle(0, 4, 23).fillCircle(0, -17, 7);
      g.fillStyle(0xff922b, 1).fillTriangle(-7, 5, 7, 5, 0, 15);
      g.fillStyle(ink, 1).fillCircle(-9, -3, 4).fillCircle(9, -3, 4);
      break;
    case '3':
      g.fillStyle(0xa9714b, 1).fillRoundedRect(-6, 8, 12, 24, 4);
      g.fillStyle(0x2f9e55, 1).fillCircle(-15, 2, 17).fillCircle(15, 2, 17);
      g.fillStyle(0x51cf75, 1).fillCircle(0, -14, 21);
      break;
    case '4':
      g.fillStyle(0xff6b6b, 1).fillRoundedRect(-21, -23, 40, 28, 12).fillRoundedRect(-34, -6, 68, 27, 11);
      g.fillStyle(0xd0ebff, 1).fillRoundedRect(-15, -17, 13, 13, 4).fillRoundedRect(2, -17, 13, 13, 4);
      g.fillStyle(ink, 1).fillCircle(-19, 22, 10).fillCircle(19, 22, 10);
      g.fillStyle(white, 1).fillCircle(-19, 22, 3).fillCircle(19, 22, 3);
      break;
    default:
      g.fillStyle(0xffe8cc, 1).fillRoundedRect(-28, -10, 56, 44, 6);
      g.fillStyle(0x4f8cff, 1).fillTriangle(-37, -8, 37, -8, 0, -40);
      g.fillStyle(0xa9714b, 1).fillRoundedRect(-9, 10, 18, 24, 4);
      g.fillStyle(0x74c0fc, 1).fillRect(-23, 0, 11, 11).fillRect(12, 0, 11, 11);
  }
}

export interface ItemView {
  box: Phaser.GameObjects.Container;
  kind: string;
  badge: Phaser.GameObjects.Graphics;
}

export function createItem(scene: Phaser.Scene, x: number, y: number, kind: string): ItemView {
  const g = scene.add.graphics();
  g.fillStyle(Palette.shadow, 0.25).fillEllipse(0, 32, 56, 14);
  const badge = scene.add.graphics();
  const pill = kind === PILL;
  if (pill) {
    g.fillStyle(0x9775fa, 1).fillRoundedRect(-30, -17, 60, 34, 17);
    g.fillStyle(Palette.white, 1).fillRoundedRect(0, -17, 30, 34, { tl: 0, bl: 0, tr: 17, br: 17 });
  } else {
    drawThing(g, kind);
  }
  const label = pill ? addText(scene, 0, 30, '降一級', 18) : addText(scene, 26, 26, kind, 22);
  label.setShadow(0, 2, 'rgba(0,0,0,0.6)', 2);
  const box = scene.add.container(x, y, [g, badge, label]).setDepth(20);
  return { box, kind, badge };
}

/** 數字底色：綠色代表目前吞得下 */
export function paintBadge(view: ItemView, edible: boolean): void {
  if (view.kind === PILL) return;
  view.badge.clear();
  view.badge.fillStyle(Palette.white, 1).fillCircle(26, 26, 18);
  view.badge.fillStyle(edible ? Palette.success : Palette.neutral, 1).fillCircle(26, 26, 15);
}

export interface HoleView {
  box: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  swirl: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
}

export function createHole(scene: Phaser.Scene, x: number, y: number): HoleView {
  const body = scene.add.graphics();
  const swirl = scene.add.graphics();
  const label = addText(scene, 0, 0, '', 30);
  const box = scene.add.container(x, y, [body, swirl, label]).setDepth(10);
  scene.tweens.add({ targets: swirl, angle: 360, duration: 2400, repeat: -1 });
  return { box, body, swirl, label };
}

export function paintHole(view: HoleView, level: number): void {
  const r = 24 + level * 4;
  view.body.clear();
  view.body.fillStyle(HOLE_RIM, 0.35).fillCircle(0, 0, r + 7);
  view.body.fillStyle(HOLE_RIM, 1).fillCircle(0, 0, r);
  view.body.fillStyle(Palette.shadow, 1).fillCircle(0, 0, r - 7);
  view.swirl.clear().lineStyle(4, shade(HOLE_RIM, 0.45), 0.9);
  for (let i = 0; i < 3; i++) {
    const start = (i * Math.PI * 2) / 3;
    view.swirl.beginPath();
    view.swirl.arc(0, 0, r - 13, start, start + 1.1).strokePath();
  }
  view.label.setText(String(level));
}

export function drawFloor(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, alt: boolean): void {
  g.fillStyle(alt ? 0xe3e8fa : 0xd6ddf5, 1).fillRect(x - size / 2, y - size / 2, size, size);
}

export function drawWall(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number): void {
  const h = size / 2;
  g.fillStyle(0x3b4474, 1).fillRoundedRect(x - h + 1, y - h + 1, size - 2, size - 2, 14);
  g.fillStyle(0x5a659f, 1).fillRoundedRect(x - h + 5, y - h + 4, size - 10, size - 18, 11);
}

/** 窄門：兩側門柱夾出通道；vertical 代表上下通行 */
export function drawGate(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  limit: number,
  vertical: boolean,
  open: boolean,
): void {
  const h = size / 2;
  const post = (size - 34 - limit * 8) / 2;
  const color = open ? Palette.success : Palette.danger;
  for (const side of [-1, 1]) {
    const from = side < 0 ? -h : h - post;
    const [px, py, w, t] = vertical ? [x + from, y - 20, post, 40] : [x - 20, y + from, 40, post];
    g.fillStyle(0x3b4474, 1).fillRoundedRect(px, py, w, t, 6);
    g.fillStyle(color, 1).fillRoundedRect(px + 4, py + 4, w - 8, t - 8, 3);
  }
}
