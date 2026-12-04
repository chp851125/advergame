import Phaser from 'phaser';
import { Palette, mixColor, shade } from '../../core/Palette';
import { addText } from '../../core/ui';
import { CAPACITY } from './levels';

export const TUBE_W = 76;
export const TUBE_H = 300;
const INNER_R = TUBE_W / 2 - 6;
const INNER_BOTTOM = TUBE_H - 6;
const UNIT = 66;
const SEAM = 2;
const MYSTERY = 0x4a5278;

/** 原點在管口中央，方便傾倒時旋轉 */
export interface TubeView {
  root: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Graphics;
  liquid: Phaser.GameObjects.Graphics;
  marks: Phaser.GameObjects.Text[];
  cap: Phaser.GameObjects.Graphics;
  homeX: number;
  homeY: number;
}

/** 液面相對管口的高度 */
export function liquidTop(fill: number): number {
  return INNER_BOTTOM - fill * UNIT;
}

/** 圓底管身輪廓（開口在上） */
function outline(halfW: number, top: number, bottom: number): Phaser.Math.Vector2[] {
  const cy = bottom - halfW;
  const points = [new Phaser.Math.Vector2(-halfW, top)];
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI * (1 - i / 16);
    points.push(new Phaser.Math.Vector2(Math.cos(a) * halfW, cy + Math.sin(a) * halfW));
  }
  points.push(new Phaser.Math.Vector2(halfW, top));
  return points;
}

/** 液體在高度 y 處的半寬 */
function halfAt(y: number): number {
  const dy = y - (INNER_BOTTOM - INNER_R);
  return dy <= 0 ? INNER_R : Math.sqrt(Math.max(0, INNER_R * INNER_R - dy * dy));
}

function fillBand(g: Phaser.GameObjects.Graphics, y0: number, y1: number, color: number, alpha = 1): void {
  const a = halfAt(y0);
  const b = halfAt(y1);
  g.fillStyle(color, alpha);
  g.fillPoints(
    [
      new Phaser.Math.Vector2(-a, y0),
      new Phaser.Math.Vector2(a, y0),
      new Phaser.Math.Vector2(b, y1),
      new Phaser.Math.Vector2(-b, y1),
    ],
    true,
  );
}

export function createTube(scene: Phaser.Scene, x: number, y: number): TubeView {
  const shadow = scene.add.graphics();
  for (let i = 3; i >= 1; i--) {
    shadow.fillStyle(Palette.shadow, 0.14).fillEllipse(0, TUBE_H + 30, 46 + i * 16, 8 + i * 6);
  }
  shadow.setVisible(false);

  const back = scene.add.graphics();
  back.fillStyle(Palette.white, 0.12).fillPoints(outline(TUBE_W / 2, 0, TUBE_H), true);

  const liquid = scene.add.graphics();
  const marks = Array.from({ length: CAPACITY }, () => addText(scene, 0, 0, '?', 34).setVisible(false));

  const glass = scene.add.graphics();
  glass.lineStyle(4, Palette.white, 0.75).strokePoints(outline(TUBE_W / 2, 0, TUBE_H), false);
  glass.fillStyle(Palette.white, 0.32).fillRoundedRect(-29, 18, 8, TUBE_H - 70, 4);
  glass.fillStyle(Palette.white, 0.2).fillRoundedRect(20, 30, 4, 90, 2);
  glass.fillStyle(Palette.white, 0.75).fillRoundedRect(-TUBE_W / 2 - 6, -7, TUBE_W + 12, 14, 7);

  const cap = scene.add.graphics();
  cap.fillStyle(shade(Palette.secondary, -0.3), 1).fillRoundedRect(-36, -20, 72, 30, 10);
  cap.fillStyle(Palette.secondary, 1).fillRoundedRect(-36, -24, 72, 28, 10);
  cap.fillStyle(Palette.white, 0.4).fillRoundedRect(-28, -20, 56, 7, 3);
  cap.setVisible(false);

  const root = scene.add.container(x, y, [back, liquid, ...marks, glass, cap]).setDepth(10);
  // 陰影留在原位，不跟著管身上浮
  shadow.setPosition(x, y).setDepth(5);
  return { root, shadow, liquid, marks, cap, homeX: x, homeY: y };
}

/** fill 為目前段數（倒水中可為小數）；索引小於 revealedFrom 的段顯示為神秘段 */
export function drawLiquid(
  view: TubeView,
  tube: readonly number[],
  fill: number,
  revealedFrom: number,
  colors: readonly number[],
): void {
  const g = view.liquid;
  g.clear();
  view.marks.forEach((m) => m.setVisible(false));
  for (let i = 0; i < tube.length && i < fill - 0.001; i++) {
    const amount = Math.min(1, fill - i);
    const bottom = INNER_BOTTOM - i * UNIT - (i > 0 ? SEAM : 0);
    const top = INNER_BOTTOM - (i + amount) * UNIT;
    if (bottom - top < 1) continue;
    const mystery = i < revealedFrom;
    const base = mystery ? MYSTERY : colors[tube[i]];
    for (let y = top; y < bottom; y += 3) {
      const next = Math.min(bottom, y + 3);
      fillBand(g, y, next, mixColor(shade(base, 0.18), shade(base, -0.18), (y - top) / (bottom - top)));
    }
    fillBand(g, top, Math.min(bottom, top + 5), Palette.white, mystery ? 0.15 : 0.35);
    if (bottom - top < 36) continue;
    const cy = (top + bottom) / 2;
    if (mystery) view.marks[i].setPosition(0, cy).setVisible(true);
    else drawSymbol(g, tube[i], 0, cy);
  }
}

/** 色盲辨識用的小圖形，每種顏色不同 */
function drawSymbol(g: Phaser.GameObjects.Graphics, index: number, x: number, y: number): void {
  const r = 9;
  g.fillStyle(Palette.white, 0.5);
  g.lineStyle(4, Palette.white, 0.5);
  const polygon = (sides: number, rotation: number, radius = r + 1, inner = radius) => {
    const steps = inner === radius ? sides : sides * 2;
    const points = Array.from({ length: steps }, (_, i) => {
      const a = rotation + (i / steps) * Math.PI * 2;
      const d = i % 2 === 0 ? radius : inner;
      return new Phaser.Math.Vector2(x + Math.cos(a) * d, y + Math.sin(a) * d);
    });
    g.fillPoints(points, true);
  };
  const up = -Math.PI / 2;
  switch (index) {
    case 0: g.fillCircle(x, y, r); break;
    case 1: polygon(3, up, r + 3); break;
    case 2: g.fillRect(x - 8, y - 8, 16, 16); break;
    case 3: polygon(5, up, r + 3, 5); break;
    case 4: polygon(4, up, r + 3); break;
    case 5: g.fillRect(x - 10, y - 3, 20, 6).fillRect(x - 3, y - 10, 6, 7).fillRect(x - 3, y + 3, 6, 7); break;
    case 6: g.strokeCircle(x, y, r - 1); break;
    case 7: polygon(3, -up, r + 3); break;
    case 8: polygon(6, 0); break;
    case 9: g.lineBetween(x - 7, y - 7, x + 7, y + 7).lineBetween(x - 7, y + 7, x + 7, y - 7); break;
    case 10: g.fillRect(x - 10, y - 8, 20, 6).fillRect(x - 10, y + 2, 20, 6); break;
    default: polygon(4, up, r + 4, 4); break;
  }
}
