import Phaser from 'phaser';
import { Palette, mixColor, shade } from './Palette';

/** 垂直漸層圓角矩形（WebGL 與 Canvas 皆適用） */
export function fillRoundedGradient(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  topColor: number,
  bottomColor: number,
): void {
  g.fillStyle(bottomColor, 1).fillRoundedRect(x, y, w, h, radius);
  const step = 3;
  for (let dy = 1; dy < h - 1; dy += step) {
    const sh = Math.min(step, h - 1 - dy);
    const edge = Math.min(dy, h - dy - sh);
    const inset = edge < radius ? radius - Math.sqrt(radius * radius - (radius - edge) ** 2) : 0;
    g.fillStyle(mixColor(topColor, bottomColor, dy / h), 1);
    g.fillRect(x + inset + 1, y + dy, w - (inset + 1) * 2, sh);
  }
}

export function makeRoundedTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  radius: number,
  color: number,
): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(color, 1).fillRoundedRect(0, 0, w, h, radius);
  g.generateTexture(key, w, h);
  g.destroy();
}

export function makeParticleTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('spark')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(Palette.white, 1).fillCircle(8, 8, 8);
    g.generateTexture('spark', 16, 16);
    g.destroy();
  }
  makeRoundedTexture(scene, 'confetti', 12, 20, 3, Palette.white);
}

export function burst(scene: Phaser.Scene, x: number, y: number, textureKey = 'confetti'): void {
  const emitter = scene.add.particles(x, y, textureKey, {
    speed: { min: 200, max: 520 },
    angle: { min: 0, max: 360 },
    rotate: { min: 0, max: 360 },
    scale: { start: 1.2, end: 0.2 },
    alpha: { start: 1, end: 0 },
    lifespan: { min: 600, max: 950 },
    gravityY: 700,
    tint: [Palette.primary, Palette.secondary, Palette.accent, Palette.success, Palette.white],
    emitting: false,
  });
  emitter.setDepth(2000);
  emitter.explode(20);
  scene.time.delayedCall(1000, () => emitter.destroy());
}

export function drawBlobHero(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  scale = 1,
): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(Palette.shadow, 0.25).fillEllipse(0, 46, 76, 18);
  g.fillStyle(shade(color, -0.2), 1).fillCircle(0, 4, 44);
  g.fillStyle(color, 1).fillCircle(0, 0, 43);
  g.fillStyle(shade(color, 0.35), 0.8).fillEllipse(-16, -22, 26, 15);
  g.fillStyle(Palette.white, 1).fillCircle(-15, -5, 11).fillCircle(15, -5, 11);
  g.fillStyle(Palette.ink, 1).fillCircle(-13, -4, 6).fillCircle(17, -4, 6);
  g.fillStyle(Palette.white, 1).fillCircle(-11, -7, 2).fillCircle(19, -7, 2);
  g.fillStyle(Palette.accent, 0.55).fillEllipse(-27, 12, 15, 9).fillEllipse(27, 12, 15, 9);
  return scene.add.container(x, y, [g]).setScale(scale);
}

export function drawStickman(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  scale = 1,
): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(Palette.shadow, 0.25).fillEllipse(0, 52, 52, 12);
  g.lineStyle(8, color, 1);
  g.lineBetween(0, -18, 0, 18);
  g.lineBetween(0, -8, -22, 10);
  g.lineBetween(0, -8, 22, 10);
  g.lineBetween(0, 18, -18, 48);
  g.lineBetween(0, 18, 18, 48);
  g.fillStyle(color, 1).fillCircle(0, -34, 18);
  // 關節圓角
  for (const [px, py] of [[0, -8], [0, 18], [-22, 10], [22, 10], [-18, 48], [18, 48]]) {
    g.fillCircle(px, py, 4);
  }
  return scene.add.container(x, y, [g]).setScale(scale);
}
