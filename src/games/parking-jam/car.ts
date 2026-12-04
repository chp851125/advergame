import Phaser from 'phaser';
import { fillRoundedGradient } from '../../core/art';
import { Palette, shade } from '../../core/Palette';
import type { Car } from './levels';

export const CELL = 104;
const MARGIN = 7;

export const RED = 0xef476f;
const COLORS = [
  0x4cc9f0, 0xffd23f, 0x7bd33a, 0x8338ec, 0xff9f1c, 0x3a56d4,
  0x2ec4b6, 0xff70a6, 0x118f4d, 0x8d5a3b, 0xe8e8f0, 0x7b86a8,
];

export const carColor = (index: number) => (index === 0 ? RED : COLORS[(index - 1) % COLORS.length]);

/** 原點在車身中央；showHeading 時畫出車頭燈與行進箭頭 */
export function createCar(scene: Phaser.Scene, car: Car, color: number, showHeading: boolean): Phaser.GameObjects.Container {
  const long = car.len * CELL - MARGIN * 2;
  const wide = CELL - MARGIN * 2;
  const w = car.horizontal ? long : wide;
  const h = car.horizontal ? wide : long;
  const g = scene.add.graphics();
  g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(-w / 2 + 2, -h / 2 + 8, w, h, 26);
  fillRoundedGradient(g, -w / 2, -h / 2, w, h, 26, shade(color, 0.22), shade(color, -0.18));

  // 以車頭朝右為基準座標，再依方向轉到實際位置
  const dir = showHeading ? car.dir : 1;
  const rect = (along: number, across: number, l: number, a: number, radius: number) => {
    const c = along * dir;
    if (car.horizontal) g.fillRoundedRect(c - l / 2, across - a / 2, l, a, radius);
    else g.fillRoundedRect(across - a / 2, c - l / 2, a, l, radius);
  };

  g.fillStyle(shade(color, 0.12), 1);
  rect(-4, 0, long - 74, wide - 18, 18);
  g.fillStyle(Palette.ink, 0.75);
  rect(long / 2 - 49, 0, 18, wide - 28, 7);
  rect(-long / 2 + 39, 0, 12, wide - 32, 5);

  if (showHeading) {
    g.fillStyle(0xfff3b0, 1);
    rect(long / 2 - 10, -wide / 2 + 20, 9, 18, 4);
    rect(long / 2 - 10, wide / 2 - 20, 9, 18, 4);
    g.fillStyle(0xff3b3b, 1);
    rect(-long / 2 + 9, -wide / 2 + 20, 7, 16, 3);
    rect(-long / 2 + 9, wide / 2 - 20, 7, 16, 3);
    const at = (along: number, across: number) =>
      car.horizontal ? new Phaser.Math.Vector2(along * dir, across) : new Phaser.Math.Vector2(across, along * dir);
    const arrow = [at(-18, -9), at(0, -9), at(0, -20), at(24, 0), at(0, 20), at(0, 9), at(-18, 9)];
    g.fillStyle(Palette.white, 0.95).fillPoints(arrow, true);
    g.lineStyle(3, Palette.ink, 0.5).strokePoints(arrow, true);
  }
  return scene.add.container(0, 0, [g]);
}
