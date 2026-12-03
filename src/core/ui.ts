import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, Palette, mixColor, shade, toCss } from './Palette';
import { burst, fillRoundedGradient } from './art';
import { type GameMode, getMode, setMode } from './mode';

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
  const text = addText(scene, 0, 0, label, Math.round(Math.min(34, h * 0.42)));
  text.setShadow(0, 2, 'rgba(0,0,0,0.3)', 2);

  const button = scene.add.container(x, y, [g, text]);
  button.setSize(w, h).setInteractive({ useHandCursor: true });

  let pressed = false;
  const scaleTo = (scale: number) => {
    scene.tweens.add({ targets: button, scale, duration: 80 });
  };
  button.on('pointerdown', () => {
    pressed = true;
    scaleTo(0.95);
  });
  button.on('pointerout', () => {
    if (!pressed) return;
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

export function createModeToggle(
  scene: Phaser.Scene,
  x: number,
  y: number,
  onChange: (mode: GameMode) => void,
): Phaser.GameObjects.Container {
  const w = 380;
  const h = 76;
  const half = w / 2;
  const options: { mode: GameMode; label: string; color: number }[] = [
    { mode: 'casual', label: '休閒', color: Palette.success },
    { mode: 'normal', label: '一般', color: Palette.secondary },
  ];
  const g = scene.add.graphics();
  const labels = options.map((o, i) => addText(scene, -half / 2 + i * half, 0, o.label, 32));
  const render = () => {
    g.clear();
    g.fillStyle(Palette.shadow, 0.45).fillRoundedRect(-half, -h / 2, w, h, h / 2);
    options.forEach((o, i) => {
      const selected = getMode() === o.mode;
      if (selected) {
        fillRoundedGradient(g, -half + i * half + 6, -h / 2 + 6, half - 12, h - 12, (h - 12) / 2,
          shade(o.color, 0.25), o.color);
      }
      labels[i].setAlpha(selected ? 1 : 0.55);
    });
  };
  const zones = options.map((o, i) => {
    const zone = scene.add.zone(-half / 2 + i * half, 0, half, h).setInteractive({ useHandCursor: true });
    zone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pointer.getDistance() > TAP_SLOP) return;
      setMode(o.mode);
      render();
      onChange(o.mode);
    });
    return zone;
  });
  render();
  return scene.add.container(x, y, [g, ...labels, ...zones]);
}

export interface ResultHandlers {
  next?: () => void;
  retry: () => void;
  lobby: () => void;
}

export function showResultPanel(
  scene: Phaser.Scene,
  type: 'win' | 'lose',
  handlers: ResultHandlers,
  options: { title?: string; lobbyOnly?: boolean; retryLabel?: string; subtitle?: string } = {},
): Phaser.GameObjects.Container {
  const cx = GAME_WIDTH / 2;
  const cy = GAME_HEIGHT / 2;
  const buttons: { label: string; onClick: () => void; color: number }[] = [];
  if (!options.lobbyOnly) {
    if (handlers.next) buttons.push({ label: '下一關', onClick: handlers.next, color: Palette.success });
    buttons.push({ label: options.retryLabel ?? '重新開始', onClick: handlers.retry, color: Palette.secondary });
  }
  buttons.push({ label: '回大廳', onClick: handlers.lobby, color: Palette.primary });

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

  panel.setScale(0.7).setAlpha(0);
  scene.tweens.add({ targets: panel, scale: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' });

  if (type === 'win') {
    burst(scene, cx - 180, cy - h / 2);
    burst(scene, cx + 180, cy - h / 2);
    burst(scene, cx, cy - h / 2 - 60, 'spark');
  }
  return scene.add.container(0, 0, [mask, panel]).setDepth(1000);
}
