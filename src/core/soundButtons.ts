import Phaser from 'phaser';
import { type SoundChannel, isSoundOn, toggleSound } from './audio';
import { Palette } from './Palette';
import { createButton } from './ui';

const LABELS: Record<SoundChannel, string> = { music: '音樂', sfx: '音效' };

/** 音樂或音效的開關鈕，點一下切換並原地重畫 */
export function createSoundToggle(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  channel: SoundChannel,
  parent?: Phaser.GameObjects.Container,
): void {
  const on = isSoundOn(channel);
  const button = createButton(scene, x, y, w, h, `${LABELS[channel]}：${on ? '開' : '關'}`, () => {
    toggleSound(channel);
    createSoundToggle(scene, x, y, w, h, channel, parent);
    button.destroy();
  }, on ? Palette.success : Palette.neutral);
  parent?.add(button);
}

/** 圓形喇叭鈕，用在遊戲頂部列開啟聲音設定 */
export function createSoundButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  onClick: () => void,
): Phaser.GameObjects.Container {
  const button = createButton(scene, x, y, 58, 58, '', onClick, Palette.neutral);
  const g = scene.add.graphics();
  g.fillStyle(Palette.white, 1).fillRect(-16, -7, 9, 14).fillTriangle(-11, 0, 3, -15, 3, 15);
  g.lineStyle(4, Palette.white, 1);
  for (const r of [9, 16]) g.beginPath().arc(2, 0, r, -0.8, 0.8).strokePath();
  button.add(g);
  return button;
}
