import Phaser from 'phaser';
import { Palette, shade } from '../../core/Palette';
import { BALL_R, type Kind, type Line, PIN_T, WALL_T } from './sim';

const BALL_COLORS = { gold: 0xffc93c, water: 0x3fb6ff, lava: 0xff6230, rock: 0x7d8299 } as const;
const STONE = 0x6c5b8f;

function ballTexture(scene: Phaser.Scene, kind: keyof typeof BALL_COLORS): string {
  const key = `pin-${kind}`;
  if (scene.textures.exists(key)) return key;
  const r = BALL_R + 1;
  const color = BALL_COLORS[kind];
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(shade(color, -0.3), 1).fillCircle(r, r, r);
  g.fillStyle(color, 1).fillCircle(r - 1, r - 1, r - 2);
  if (kind === 'gold') g.lineStyle(2, shade(color, -0.2), 1).strokeCircle(r, r, r - 5);
  if (kind === 'lava') g.fillStyle(0xffd43b, 0.9).fillCircle(r + 2, r + 2, 3);
  if (kind === 'rock') g.fillStyle(shade(color, -0.25), 1).fillCircle(r + 3, r + 1, 3);
  g.fillStyle(Palette.white, 0.7).fillCircle(r - 4, r - 4, 3);
  g.generateTexture(key, r * 2, r * 2);
  g.destroy();
  return key;
}

export function createPiece(
  scene: Phaser.Scene,
  kind: Kind,
  r: number,
): Phaser.GameObjects.Image | Phaser.GameObjects.Container {
  if (kind !== 'monster') return scene.add.image(0, 0, ballTexture(scene, kind));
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
