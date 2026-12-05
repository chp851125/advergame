import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, Palette, mixColor, shade, toCss } from './Palette';
import { burst, drawBlobHero, fillRoundedGradient } from './art';

export const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';

/** 手指移動超過此距離視為拖曳，不算點擊 */
export const TAP_SLOP = 14;

export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  color: number = Palette.white,
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      fontStyle: 'bold',
      color: toCss(color),
      padding: { top: 4, bottom: 4 },
    })
    .setOrigin(0.5);
}

const BOKEH: [x: number, y: number, r: number][] = [
  [80, 250, 130], [660, 90, 90], [690, 560, 160], [40, 800, 90], [200, 1180, 170], [590, 1060, 80],
];

/** 點擊處的小波紋 */
export function enableTapRipple(scene: Phaser.Scene): void {
  scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
    const ring = scene.add.circle(p.x, p.y, 16).setStrokeStyle(4, Palette.white, 0.8).setDepth(1500);
    scene.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 260, ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy() });
  });
}

export function drawGradientBg(
  scene: Phaser.Scene,
  topColor: number,
  bottomColor: number,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(-100).setScrollFactor(0);
  const step = 8;
  for (let y = 0; y < GAME_HEIGHT; y += step) {
    g.fillStyle(mixColor(topColor, bottomColor, y / GAME_HEIGHT), 1);
    g.fillRect(0, y, GAME_WIDTH, step);
  }
  // 柔和光斑增加層次
  for (const [x, y, r] of BOKEH) {
    g.fillStyle(Palette.white, 0.035).fillCircle(x, y, r);
    g.fillStyle(Palette.white, 0.03).fillCircle(x, y, r * 0.65);
  }
  scene.cameras.main.fadeIn(160, 17, 24, 64);
  return g;
}

export function createButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  color: number = Palette.primary,
): Phaser.GameObjects.Container {
  const radius = Math.min(24, h / 2);
  const g = scene.add.graphics();
  g.fillStyle(Palette.shadow, 0.3).fillRoundedRect(-w / 2, -h / 2 + 10, w, h, radius);
  g.fillStyle(shade(color, -0.35), 1).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, radius);
  fillRoundedGradient(g, -w / 2, -h / 2, w, h, radius, shade(color, 0.25), color);
  g.fillStyle(Palette.white, 0.22).fillRoundedRect(-w / 2 + radius * 0.6, -h / 2 + 5, w - radius * 1.2, h * 0.2, h * 0.1);
  const text = addText(scene, 0, 0, label, Math.round(Math.min(34, h * 0.42)));
  text.setShadow(0, 2, 'rgba(0,0,0,0.3)', 2);

  const button = scene.add.container(x, y, [g, text]);
  button.setSize(w, h).setInteractive({ useHandCursor: true });

  let pressed = false;
  const scaleTo = (scale: number) => {
    scene.tweens.add({ targets: button, scale, duration: 80 });
  };
  button.on('pointerover', (p: Phaser.Input.Pointer) => {
    if (!p.wasTouch) scaleTo(1.04);
  });
  button.on('pointerdown', () => {
    pressed = true;
    scaleTo(0.93);
  });
  button.on('pointerout', () => {
    pressed = false;
    scaleTo(1);
  });
  button.on('pointerup', () => {
    if (!pressed) return;
    pressed = false;
    scaleTo(1);
    onClick();
  });
  return button;
}

export interface ResultHandlers {
  next?: () => void;
  retry: () => void;
  back: () => void;
}

export function showResultPanel(
  scene: Phaser.Scene,
  type: 'win' | 'lose',
  handlers: ResultHandlers,
  options: { title?: string; backLabel?: string; retryLabel?: string; subtitle?: string } = {},
): Phaser.GameObjects.Container {
  const cx = GAME_WIDTH / 2;
  const cy = GAME_HEIGHT / 2;
  const buttons: { label: string; onClick: () => void; color: number }[] = [];
  if (handlers.next) buttons.push({ label: '下一關', onClick: handlers.next, color: Palette.success });
  buttons.push({ label: options.retryLabel ?? '重新開始', onClick: handlers.retry, color: Palette.secondary });
  buttons.push({ label: options.backLabel ?? '回大廳', onClick: handlers.back, color: Palette.primary });

  // 遮罩設為可互動，擋住下方物件的點擊
  const mask = scene.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, Palette.shadow, 0.65).setInteractive();

  const w = 540;
  const extra = options.subtitle ? 60 : 0;
  const h = 220 + extra + buttons.length * 110;
  const g = scene.add.graphics();
  g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(-w / 2, -h / 2 + 12, w, h, 40);
  g.fillStyle(Palette.panel, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 40);
  const title = addText(scene, 0, -h / 2 + 100, options.title ?? (type === 'win' ? '過關' : '失敗'), 72,
    type === 'win' ? Palette.success : Palette.danger);
  const panel = scene.add.container(cx, cy, [g, title]);
  if (options.subtitle) panel.add(addText(scene, 0, -h / 2 + 180, options.subtitle, 30, Palette.ink));
  buttons.forEach((b, i) => {
    panel.add(createButton(scene, 0, -h / 2 + 235 + extra + i * 110, 360, 84, b.label, b.onClick, b.color));
  });

  if (type === 'win') {
    [-120, 0, 120].forEach((x, i) => {
      const mid = x === 0;
      const star = scene.add.star(x, -h / 2 - (mid ? 22 : 0), 5, mid ? 28 : 22, mid ? 60 : 46, 0xffd43b)
        .setStrokeStyle(7, Palette.white).setScale(0);
      panel.add(star);
      scene.tweens.add({ targets: star, scale: 1, angle: { from: -120, to: 0 }, delay: 180 + i * 120, duration: 300,
        ease: 'Back.easeOut' });
    });
  } else {
    const hero = drawBlobHero(scene, 0, -h / 2 - 8, Palette.neutral);
    panel.add(hero);
    scene.tweens.add({ targets: hero, angle: { from: -10, to: 10 }, duration: 420, yoyo: true, repeat: -1,
      ease: 'Sine.easeInOut' });
  }

  panel.setScale(0.7).setAlpha(0);
  scene.tweens.add({ targets: panel, scale: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' });

  if (type === 'win') {
    burst(scene, cx - 180, cy - h / 2);
    burst(scene, cx + 180, cy - h / 2);
    burst(scene, cx, cy - h / 2 - 60, 'spark');
  }
  return scene.add.container(0, 0, [mask, panel]).setDepth(1000);
}
