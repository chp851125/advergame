import Phaser from 'phaser';
import { TAP_SLOP } from './ui';

const FRICTION = 0.93;

/** 直向捲動：拖曳、放開後慣性滑行、滑鼠滾輪。回傳「這次按壓是否為捲動」，用來忽略誤點 */
export function setupScroll(
  scene: Phaser.Scene,
  content: Phaser.GameObjects.Container,
  minY: number,
): () => boolean {
  let startY = 0;
  let startContentY = 0;
  let lastY = 0;
  let velocity = 0;
  let dragging = false;
  let holding = false;
  const moveTo = (y: number) => (content.y = Phaser.Math.Clamp(y, minY, 0));

  scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
    // 滑行中按下只是煞車，不算點擊
    dragging = Math.abs(velocity) > 3;
    holding = true;
    velocity = 0;
    startY = lastY = p.y;
    startContentY = content.y;
  });
  scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (!holding || !p.isDown) return;
    const dy = p.y - startY;
    if (Math.abs(dy) > TAP_SLOP) dragging = true;
    if (!dragging) return;
    moveTo(startContentY + dy);
    velocity = p.y - lastY;
    lastY = p.y;
  });
  const release = () => (holding = false);
  scene.input.on('pointerup', release);
  scene.input.on('pointerupoutside', release);
  scene.input.on('wheel', (_p: unknown, _over: unknown, _dx: number, dy: number) => {
    velocity = 0;
    moveTo(content.y - dy);
  });

  const glide = (_time: number, delta: number) => {
    const frames = Math.min(delta, 50) / (1000 / 60);
    if (holding) {
      // 按住不動就不該有慣性
      velocity *= 0.8 ** frames;
      return;
    }
    if (Math.abs(velocity) < 0.3) {
      velocity = 0;
      return;
    }
    moveTo(content.y + velocity * frames);
    velocity *= FRICTION ** frames;
  };
  scene.events.on('update', glide);
  scene.events.once('shutdown', () => scene.events.off('update', glide));
  return () => dragging;
}
