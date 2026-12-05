import Phaser from 'phaser';
import { BaseGameScene } from './BaseGameScene';
import { closeDialog } from './dialog';

/** ESC：遊戲中叫出選單，視窗開著時關閉。用 window 事件，場景暫停時仍收得到 */
export function installEscKey(game: Phaser.Game): void {
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.repeat) return;
    if (closeDialog()) return;
    // 拖曳途中暫停會收不到放開事件
    if (game.input.activePointer.isDown) return;
    const scene = game.scene.getScenes(true)[0];
    if (scene instanceof BaseGameScene) scene.openMenu();
  });
}
