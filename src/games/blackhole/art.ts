import Phaser from 'phaser';
import { Palette, shade } from '../../core/Palette';
import { addText } from '../../core/ui';
import { KINDS, type Kind } from './levels';

const HOLE_RIM = 0x7048e8;
const TEXTURE = 96;
/** 圖案以半徑約 36 繪製，再依物件半徑縮放 */
const ART_RADIUS = 36;

function drawThing(g: Phaser.GameObjects.Graphics, kind: Kind): void {
  const white = Palette.white;
  const ink = Palette.ink;
  switch (kind) {
    case 'candy':
      g.fillStyle(0xff6fa5, 1).fillTriangle(-36, -17, -36, 17, -11, 0).fillTriangle(36, -17, 36, 17, 11, 0);
      g.fillCircle(0, 0, 22);
      g.fillStyle(white, 0.7).fillEllipse(-7, -8, 14, 10);
      break;
    case 'berry':
      g.fillStyle(0xfa5252, 1).fillCircle(-12, -5, 19).fillCircle(12, -5, 19).fillTriangle(-30, 2, 30, 2, 0, 35);
      g.fillStyle(0x40c057, 1).fillTriangle(-18, -22, 18, -22, 0, -8).fillRoundedRect(-3, -34, 6, 14, 3);
      g.fillStyle(0xffe066, 1).fillCircle(-12, 2, 3).fillCircle(10, 6, 3).fillCircle(-1, 18, 3);
      break;
    case 'donut':
      g.fillStyle(0xe8a35c, 1).fillCircle(0, 0, 36);
      g.fillStyle(0xf783ac, 1).fillCircle(0, -3, 29);
      g.fillStyle(0x7c4a2d, 1).fillCircle(0, 0, 11);
      g.fillStyle(white, 1).fillRect(-20, -12, 9, 4).fillRect(10, -20, 4, 9).fillRect(14, 8, 9, 4).fillRect(-12, 14, 4, 9);
      break;
    case 'duck':
      g.fillStyle(0xffd43b, 1).fillCircle(0, 5, 31).fillCircle(0, -24, 10);
      g.fillStyle(0xff922b, 1).fillTriangle(-10, 6, 10, 6, 0, 20);
      g.fillStyle(ink, 1).fillCircle(-12, -4, 5).fillCircle(12, -4, 5);
      break;
    case 'cupcake':
      g.fillStyle(0x74c0fc, 1).fillRoundedRect(-25, 2, 50, 33, { tl: 0, tr: 0, bl: 12, br: 12 });
      g.fillStyle(0xfff0f6, 1).fillCircle(-18, 0, 16).fillCircle(18, 0, 16).fillCircle(0, -10, 21);
      g.fillStyle(0xfa5252, 1).fillCircle(0, -29, 8);
      break;
    case 'tree':
      g.fillStyle(0xa9714b, 1).fillRoundedRect(-7, 8, 14, 28, 5);
      g.fillStyle(0x2f9e55, 1).fillCircle(-17, 2, 20).fillCircle(17, 2, 20);
      g.fillStyle(0x51cf75, 1).fillCircle(0, -14, 23);
      break;
    case 'car':
      g.fillStyle(0xff6b6b, 1).fillRoundedRect(-22, -25, 42, 30, 13).fillRoundedRect(-36, -6, 72, 29, 12);
      g.fillStyle(0xd0ebff, 1).fillRoundedRect(-16, -19, 14, 14, 4).fillRoundedRect(2, -19, 14, 14, 4);
      g.fillStyle(ink, 1).fillCircle(-20, 23, 11).fillCircle(20, 23, 11);
      g.fillStyle(white, 1).fillCircle(-20, 23, 4).fillCircle(20, 23, 4);
      break;
    case 'house':
      g.fillStyle(0xffe8cc, 1).fillRoundedRect(-28, -10, 56, 44, 6);
      g.fillStyle(0x4f8cff, 1).fillTriangle(-37, -8, 37, -8, 0, -40);
      g.fillStyle(0xa9714b, 1).fillRoundedRect(-9, 10, 18, 24, 4);
      g.fillStyle(0x74c0fc, 1).fillRect(-23, 0, 11, 11).fillRect(12, 0, 11, 11);
      break;
    case 'bomb':
      g.fillStyle(0xff5a5a, 0.35).fillCircle(0, 0, 36);
      g.fillStyle(0x212529, 1).fillCircle(-2, 4, 27);
      g.fillStyle(0x868e96, 1).fillRoundedRect(8, -27, 17, 15, 4);
      g.fillStyle(0xffd43b, 1).fillCircle(25, -29, 8);
      g.fillStyle(white, 0.6).fillCircle(-12, -6, 7);
  }
}

const textureKey = (kind: Kind): string => `hole-${kind}`;

function ensureTexture(scene: Phaser.Scene, kind: Kind): void {
  if (scene.textures.exists(textureKey(kind))) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.translateCanvas(TEXTURE / 2, TEXTURE / 2);
  drawThing(g, kind);
  g.generateTexture(textureKey(kind), TEXTURE, TEXTURE);
  g.destroy();
}

export function createItem(scene: Phaser.Scene, x: number, y: number, kind: Kind): Phaser.GameObjects.Image {
  ensureTexture(scene, kind);
  return scene.add.image(x, y, textureKey(kind)).setScale(KINDS[kind].radius / ART_RADIUS).setDepth(20);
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
  const label = addText(scene, 0, 0, '', 26);
  const box = scene.add.container(x, y, [body, swirl, label]).setDepth(10);
  scene.tweens.add({ targets: swirl, angle: 360, duration: 2400, repeat: -1 });
  return { box, body, swirl, label };
}

export function paintHole(view: HoleView, r: number, level: number): void {
  view.body.clear();
  view.body.fillStyle(HOLE_RIM, 0.35).fillCircle(0, 0, r + 7);
  view.body.fillStyle(HOLE_RIM, 1).fillCircle(0, 0, r);
  view.body.fillStyle(Palette.shadow, 1).fillCircle(0, 0, r - 6);
  view.swirl.clear().lineStyle(4, shade(HOLE_RIM, 0.45), 0.9);
  for (let i = 0; i < 3; i++) {
    const start = (i * Math.PI * 2) / 3;
    view.swirl.beginPath();
    view.swirl.arc(0, 0, r - 11, start, start + 1.1).strokePath();
  }
  view.label.setText(String(level));
}
