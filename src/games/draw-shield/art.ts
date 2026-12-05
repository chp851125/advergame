import Phaser from 'phaser';
import { Palette, shade } from '../../core/Palette';
import type { LevelDef, Point } from './levels';
import { BEE_R, DOG_R, HIVE_R, LAVA_Y, LINE_W } from './sim';

const FUR = 0xf2a84b;
const CREAM = 0xfff0d2;
const GRASS = 0x62c96b;
const SOIL = 0x9a6a45;
const HIVE = 0xe8a22c;
const ROCK = 0x8a8f9e;

export function drawArena(g: Phaser.GameObjects.Graphics, terrain: LevelDef['terrain']): void {
  g.fillStyle(0xcdeeff, 1).fillRoundedRect(0, 216, 720, 1064, 28);
  g.fillStyle(0xffffff, 0.7);
  for (const [x, y] of [[130, 280], [520, 470], [260, 680]]) {
    g.fillEllipse(x, y, 130, 40).fillEllipse(x + 30, y - 18, 80, 44);
  }
  g.fillStyle(0xff7a2e, 1).fillRect(0, LAVA_Y, 720, 1280 - LAVA_Y);
  g.fillStyle(0xffd23c, 1);
  for (let x = 18; x < 720; x += 46) g.fillCircle(x, LAVA_Y + 6 + (x % 3) * 4, 9);
  for (const [x, y, w, h] of terrain) {
    // 貼著場地底部的地塊畫到畫面外
    const tall = y + h >= 1180 ? 1280 - y : h;
    const radius = Math.min(12, w / 2, tall / 2);
    g.fillStyle(shade(SOIL, -0.35), 1).fillRoundedRect(x, y, w, tall, radius);
    g.fillStyle(SOIL, 1).fillRoundedRect(x + 3, y + 3, w - 6, tall - 6, radius);
    g.fillStyle(GRASS, 1).fillRoundedRect(x, y, w, Math.min(18, tall), radius);
    g.fillStyle(shade(GRASS, 0.35), 1).fillRect(x + radius, y + 3, w - radius * 2, 4);
  }
}

export function createDog(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const r = DOG_R;
  const g = scene.add.graphics();
  g.fillStyle(shade(FUR, -0.25), 1)
    .fillTriangle(-r + 2, -8, -r + 6, -r - 9, -6, -r + 4)
    .fillTriangle(r - 2, -8, r - 6, -r - 9, 6, -r + 4);
  g.fillStyle(shade(FUR, -0.2), 1).fillCircle(0, 0, r);
  g.fillStyle(FUR, 1).fillCircle(0, -2, r - 2);
  g.fillStyle(CREAM, 1).fillEllipse(0, 11, 38, 28);
  g.fillStyle(Palette.ink, 1).fillCircle(-11, -6, 5).fillCircle(11, -6, 5).fillEllipse(0, 5, 11, 8);
  g.fillStyle(Palette.white, 1).fillCircle(-9, -8, 2).fillCircle(13, -8, 2);
  g.lineStyle(2, Palette.ink, 1).lineBetween(0, 8, -6, 15).lineBetween(0, 8, 6, 15);
  g.fillStyle(Palette.accent, 0.55).fillEllipse(-20, 7, 10, 6).fillEllipse(20, 7, 10, 6);
  return scene.add.container(x, y, [g]);
}

export function drawHive(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  const r = HIVE_R;
  g.lineStyle(5, shade(SOIL, -0.2), 1).lineBetween(x, y - r - 12, x, y - r + 4);
  [[0.55, -0.68], [0.85, -0.34], [1, 0.04], [0.88, 0.42], [0.58, 0.74]].forEach(([w, dy]) => {
    g.fillStyle(shade(HIVE, -0.3), 1).fillEllipse(x, y + dy * r + 2, w * r * 2, r * 0.5);
    g.fillStyle(HIVE, 1).fillEllipse(x, y + dy * r - 1, w * r * 2 - 4, r * 0.42);
  });
  g.fillStyle(0x4a2c12, 1).fillCircle(x, y + 6, 10);
}

function beeTexture(scene: Phaser.Scene): string {
  const key = 'shield-bee';
  if (scene.textures.exists(key)) return key;
  const s = 34;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(Palette.white, 0.95).fillEllipse(12, 9, 13, 16).fillEllipse(23, 9, 13, 16);
  g.fillStyle(0x3a2a10, 1).fillEllipse(17, 20, BEE_R * 2 + 6, BEE_R * 2);
  g.fillStyle(0xffd23c, 1).fillEllipse(17, 20, BEE_R * 2 + 2, BEE_R * 2 - 4);
  g.fillStyle(0x3a2a10, 1).fillRect(13, 12, 4, 16).fillRect(21, 13, 4, 14);
  g.fillStyle(Palette.white, 1).fillCircle(29, 18, 3);
  g.fillStyle(Palette.danger, 1).fillCircle(30, 18, 2);
  g.generateTexture(key, s, s);
  g.destroy();
  return key;
}

export function createBee(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Image {
  return scene.add.image(x, y, beeTexture(scene));
}

export function createRock(scene: Phaser.Scene, x: number, y: number, r: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(shade(ROCK, -0.45), 1).fillCircle(0, 0, r);
  g.fillStyle(ROCK, 1).fillCircle(-2, -3, r - 4);
  g.fillStyle(shade(ROCK, 0.35), 0.8).fillEllipse(-r * 0.35, -r * 0.45, r * 0.6, r * 0.35);
  g.lineStyle(3, shade(ROCK, -0.45), 1).lineBetween(r * 0.1, -r * 0.2, r * 0.35, r * 0.25).lineBetween(r * 0.35, r * 0.25, r * 0.15, r * 0.55);
  return scene.add.container(x, y, [g]);
}

export function drawStroke(g: Phaser.GameObjects.Graphics, points: Point[]): void {
  if (!points.length) return;
  g.fillStyle(Palette.ink, 1);
  g.lineStyle(LINE_W, Palette.ink, 1);
  for (let i = 1; i < points.length; i++) g.lineBetween(...points[i - 1], ...points[i]);
  for (const [x, y] of points) g.fillCircle(x, y, LINE_W / 2);
}
