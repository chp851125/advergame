import Phaser from 'phaser';
import { makeParticleTextures } from '../../core/art';
import { Palette, mixColor, shade } from '../../core/Palette';

type G = Phaser.GameObjects.Graphics;

function texture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

const points = (list: number[][]) => list.map(([x, y]) => new Phaser.Math.Vector2(x, y));

/** 圓形雙色漸層：由深到淺的同心圓往左上偏移 */
function ball(g: G, x: number, y: number, r: number, dark: number, light: number): void {
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    g.fillStyle(mixColor(dark, light, t), 1).fillCircle(x - r * 0.26 * t, y - r * 0.34 * t, r * (1 - 0.6 * t));
  }
}

function drawHero(g: G, dark: number, light: number, angry: boolean): void {
  g.fillStyle(Palette.shadow, 0.25).fillEllipse(48, 100, 66, 16);
  g.fillStyle(shade(dark, -0.35), 1).fillEllipse(34, 93, 22, 14).fillEllipse(62, 93, 22, 14);
  ball(g, 48, 52, 41, dark, light);
  g.fillStyle(Palette.white, 0.6).fillEllipse(33, 25, 18, 10);
  g.fillStyle(Palette.white, 1).fillCircle(35, 47, 11).fillCircle(62, 47, 11);
  g.fillStyle(Palette.ink, 1).fillCircle(37, 49, 6).fillCircle(60, 49, 6);
  g.fillStyle(Palette.white, 1).fillCircle(39, 46, 2.5).fillCircle(62, 46, 2.5);
  g.fillStyle(0xff8fab, 0.75).fillEllipse(21, 63, 14, 8).fillEllipse(76, 63, 14, 8);
  g.fillStyle(Palette.ink, 1).fillEllipse(48, 68, 12, angry ? 5 : 8);
  if (angry) {
    g.lineStyle(6, Palette.ink, 1).lineBetween(22, 29, 44, 39).lineBetween(75, 29, 53, 39);
  }
}

function drawBoss(g: G): void {
  const dark = 0x8a1c7c;
  const light = 0xf06595;
  g.fillStyle(Palette.shadow, 0.28).fillEllipse(150, 310, 240, 36);
  g.fillStyle(shade(dark, -0.35), 1).fillEllipse(100, 294, 76, 40).fillEllipse(200, 294, 76, 40);
  for (const horn of [[[40, 130], [22, 40], [105, 80]], [[260, 130], [278, 40], [195, 80]]]) {
    g.fillStyle(0xfff3bf, 1).fillPoints(points(horn), true);
    g.lineStyle(5, shade(dark, -0.3), 1).strokePoints(points(horn), true);
  }
  ball(g, 150, 175, 130, dark, light);
  g.fillStyle(Palette.white, 0.45).fillEllipse(95, 100, 54, 28);
  const crown = points([[105, 62], [98, 6], [128, 32], [150, 0], [172, 32], [202, 6], [195, 62]]);
  g.fillStyle(0xffd43b, 1).fillPoints(crown, true);
  g.lineStyle(5, shade(0xffd43b, -0.35), 1).strokePoints(crown, true);
  g.fillStyle(Palette.danger, 1).fillCircle(150, 42, 9);
  g.fillStyle(Palette.white, 1).fillCircle(108, 160, 31).fillCircle(192, 160, 31);
  g.fillStyle(0xc92a2a, 1).fillCircle(114, 166, 17).fillCircle(186, 166, 17);
  g.fillStyle(Palette.ink, 1).fillCircle(114, 166, 9).fillCircle(186, 166, 9);
  g.fillStyle(Palette.white, 1).fillCircle(120, 159, 5).fillCircle(192, 159, 5);
  g.lineStyle(17, Palette.ink, 1).lineBetween(68, 112, 137, 142).lineBetween(232, 112, 163, 142);
  g.fillStyle(0xff8fab, 0.7).fillEllipse(62, 205, 38, 22).fillEllipse(238, 205, 38, 22);
  g.fillStyle(Palette.ink, 1).fillRoundedRect(100, 215, 100, 46, 20);
  g.fillStyle(Palette.white, 1);
  g.fillTriangle(110, 216, 134, 216, 122, 238).fillTriangle(166, 216, 190, 216, 178, 238);
}

export function ensureCrowdTextures(scene: Phaser.Scene): void {
  makeParticleTextures(scene);
  texture(scene, 'hero_blue', 96, 112, (g) => drawHero(g, 0x1c7ed6, 0x66e3ff, false));
  texture(scene, 'hero_red', 96, 112, (g) => drawHero(g, 0xc92a2a, 0xff8787, true));
  texture(scene, 'boss', 300, 330, drawBoss);
  texture(scene, 'cloud', 180, 100, (g) => {
    g.fillStyle(Palette.white, 0.95);
    g.fillCircle(50, 62, 30).fillCircle(90, 45, 42).fillCircle(130, 60, 32);
    g.fillRoundedRect(20, 58, 142, 36, 18);
  });
  texture(scene, 'road_dash', 16, 128, (g) => {
    g.fillStyle(Palette.white, 0.85).fillRoundedRect(3, 0, 10, 68, 5);
  });
  texture(scene, 'grass_edge', 32, 256, (g) => {
    g.fillStyle(0x69c552, 1).fillRect(0, 0, 28, 256);
    g.fillStyle(0xd9e2ec, 1).fillRect(28, 0, 4, 256);
    for (const [x, y] of [[12, 30], [18, 118], [9, 196]]) {
      g.fillStyle(0x3f9c35, 1);
      g.fillTriangle(x - 9, y + 10, x - 6, y - 8, x, y + 10);
      g.fillTriangle(x - 4, y + 10, x + 1, y - 14, x + 6, y + 10);
      g.fillTriangle(x + 2, y + 10, x + 9, y - 7, x + 11, y + 10);
    }
    for (const [x, y] of [[15, 77], [12, 158], [19, 232]]) {
      g.fillStyle(0x8f9bb0, 1).fillEllipse(x, y, 16, 11);
      g.fillStyle(0xc5cede, 1).fillEllipse(x - 2, y - 2, 9, 5);
    }
  });
  texture(scene, 'star', 24, 24, (g) => {
    const star = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 === 0 ? 12 : 5;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      return [12 + Math.cos(a) * r, 12 + Math.sin(a) * r];
    });
    g.fillStyle(0xffe066, 1).fillPoints(points(star), true);
  });
}
