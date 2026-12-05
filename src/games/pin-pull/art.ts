import Phaser from 'phaser';
import { Palette, shade } from '../../core/Palette';
import { BALL_R, type Line, PIN_T, WALL_T } from './layout';
import type { Kind, Piece } from './sim';

const STONE = 0x6c5b8f;
const GOLD = 0xffc93c;
const ROCK = 0x8a8f9e;

/** 液體以整團重繪呈現，不建立個別圖像 */
export const isLiquid = (kind: Kind): boolean => kind === 'lava' || kind === 'water';

function goldTexture(scene: Phaser.Scene): string {
  const key = 'pin-gold';
  if (scene.textures.exists(key)) return key;
  const r = BALL_R + 1;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(shade(GOLD, -0.35), 1).fillCircle(r, r, r);
  g.fillStyle(GOLD, 1).fillCircle(r - 1, r - 1, r - 2);
  g.lineStyle(2, shade(GOLD, -0.2), 1).strokeCircle(r, r, r - 5);
  g.fillStyle(Palette.white, 0.8).fillCircle(r - 4, r - 4, 3);
  g.generateTexture(key, r * 2, r * 2);
  g.destroy();
  return key;
}

/** 岩漿冷卻成的石頭：有稜角與裂紋 */
function rockTexture(scene: Phaser.Scene): string {
  const key = 'pin-rock';
  if (scene.textures.exists(key)) return key;
  const r = BALL_R + 2;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const shape = (scale: number, dy: number) => [[-1, -0.35], [-0.45, -0.95], [0.5, -0.9], [1, -0.2], [0.75, 0.75], [-0.2, 1], [-0.9, 0.55]]
    .map(([x, y]) => new Phaser.Math.Vector2(r + x * r * scale, r + y * r * scale + dy));
  g.fillStyle(shade(ROCK, -0.45), 1).fillPoints(shape(1, 0), true);
  g.fillStyle(ROCK, 1).fillPoints(shape(0.78, -1), true);
  g.lineStyle(2, shade(ROCK, -0.45), 1).lineBetween(r - 5, r - 4, r + 1, r + 1).lineBetween(r + 1, r + 1, r - 1, r + 7);
  g.generateTexture(key, r * 2, r * 2);
  g.destroy();
  return key;
}

export function createPiece(
  scene: Phaser.Scene,
  kind: Kind,
  r: number,
): Phaser.GameObjects.Image | Phaser.GameObjects.Container {
  if (kind !== 'monster') return scene.add.image(0, 0, kind === 'gold' ? goldTexture(scene) : rockTexture(scene));
  const color = 0x8f5cf7;
  const g = scene.add.graphics();
  g.fillStyle(shade(color, -0.35), 1);
  g.fillTriangle(-30, -16, -20, -48, -6, -30).fillTriangle(30, -16, 20, -48, 6, -30);
  g.fillCircle(0, 0, r);
  g.fillStyle(color, 1).fillCircle(0, -2, r - 3);
  g.fillStyle(Palette.white, 1).fillCircle(-13, -8, 10).fillCircle(13, -8, 10);
  g.fillStyle(Palette.ink, 1).fillCircle(-11, -6, 5).fillCircle(11, -6, 5);
  g.lineStyle(5, Palette.ink, 1).lineBetween(-24, -22, -5, -15).lineBetween(24, -22, 5, -15);
  g.fillStyle(Palette.ink, 1).fillRoundedRect(-18, 8, 36, 15, 7);
  g.fillStyle(Palette.white, 1).fillTriangle(-13, 8, -6, 8, -9, 17).fillTriangle(6, 8, 13, 8, 9, 17);
  return scene.add.container(0, 0, [g]);
}

/** 每幀重畫岩漿與水：相鄰顆粒融成一片，岩漿帶光暈、火舌與氣泡 */
export function drawLiquids(g: Phaser.GameObjects.Graphics, pieces: Piece[], time: number): void {
  g.clear();
  const water = pieces.filter((p) => p.kind === 'water').map((p) => p.body.position);
  const lava = pieces.filter((p) => p.kind === 'lava').map((p) => p.body.position);
  const dots = (list: { x: number; y: number }[], r: number, color: number, alpha = 1, dy = 0) => {
    g.fillStyle(color, alpha);
    for (const { x, y } of list) g.fillCircle(x, y + dy, r);
  };
  dots(water, 15, 0x1467b8);
  dots(water, 13, 0x3fb6ff);
  g.fillStyle(Palette.white, 0.75);
  water.forEach(({ x, y }, i) => {
    if (i % 3 === 0) g.fillEllipse(x - 3, y - 4 + Math.sin(time / 260 + i) * 1.5, 9, 4);
  });
  if (lava.length === 0) return;
  dots(lava, 28, 0xff5a1f, 0.09 + 0.04 * Math.sin(time / 200));
  // 表面（上方沒有其他岩漿）的顆粒冒出火舌
  const surface = lava.filter((p) => !lava.some((q) => q.y < p.y - 9 && Math.abs(q.x - p.x) < 15));
  surface.forEach(({ x, y }, i) => {
    const wave = Math.sin(time / 110 + i * 2.1 + x);
    const height = 22 + wave * 9;
    g.fillStyle(0xff3b14, 1).fillTriangle(x - 10, y - 6, x + 10, y - 6, x + wave * 5, y - 10 - height);
    g.fillStyle(0xffd43b, 1).fillTriangle(x - 5, y - 8, x + 5, y - 8, x + wave * 3, y - 10 - height * 0.55);
  });
  dots(lava, 16, 0x8f1604);
  dots(lava, 13.5, 0xf53d12);
  dots(lava, 7, 0xff8a1e, 1, 1);
  lava.forEach(({ x, y }, i) => {
    const t = (time / 700 + i * 0.37) % 1;
    if (i % 3 === 0) g.fillStyle(0xffec7a, 1 - t).fillCircle(x + (i % 2 ? 4 : -4), y + 4 - t * 9, 2 + t * 4);
    else if (i % 4 === 1) g.fillStyle(0x6b1003, 0.8).fillEllipse(x + 2, y - 1, 11, 6);
  });
}

function stroke(g: Phaser.GameObjects.Graphics, l: Line, width: number, color: number, dy = 0): void {
  g.lineStyle(width, color, 1).lineBetween(l.x1, l.y1 + dy, l.x2, l.y2 + dy);
  g.fillStyle(color, 1).fillCircle(l.x1, l.y1 + dy, width / 2).fillCircle(l.x2, l.y2 + dy, width / 2);
}

export function drawWalls(g: Phaser.GameObjects.Graphics, walls: Line[]): void {
  for (const l of walls) stroke(g, l, WALL_T, Palette.shadow, 7);
  for (const l of walls) stroke(g, l, WALL_T, shade(STONE, -0.2));
  for (const l of walls) stroke(g, l, WALL_T - 8, shade(STONE, 0.15), -2);
}

/** 插銷：座標相對於起點，拉環在起點外側 */
export function createPin(scene: Phaser.Scene, l: Line): Phaser.GameObjects.Container {
  const length = Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
  const ux = (l.x2 - l.x1) / length;
  const uy = (l.y2 - l.y1) / length;
  const rod: Line = { x1: -ux * 20, y1: -uy * 20, x2: l.x2 - l.x1, y2: l.y2 - l.y1 };
  const g = scene.add.graphics();
  stroke(g, rod, PIN_T, shade(Palette.secondary, -0.35));
  stroke(g, rod, PIN_T - 8, shade(Palette.secondary, 0.25), -2);
  const kx = -ux * 40;
  const ky = -uy * 40;
  g.lineStyle(11, shade(Palette.secondary, -0.35), 1).strokeCircle(kx, ky, 22);
  g.lineStyle(5, shade(Palette.secondary, 0.35), 1).strokeCircle(kx, ky, 22);
  return scene.add.container(l.x1, l.y1, [g]);
}
