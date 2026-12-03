import Phaser from 'phaser';
import { GAMES } from '../core/GameRegistry';
import { GAME_WIDTH, Palette, shade } from '../core/Palette';
import { setDifficulty } from '../core/mode';
import { addText, createButton, drawGradientBg } from '../core/ui';

/** 進入遊戲後的難度選擇畫面 */
export class DifficultyScene extends Phaser.Scene {
  private gameId = '';

  constructor() {
    super('DifficultyScene');
  }

  init(data: { id?: string }): void {
    this.gameId = data.id ?? '';
  }

  create(): void {
    const def = GAMES.find((g) => g.id === this.gameId);
    if (!def) {
      this.scene.start('LobbyScene');
      return;
    }
    const cx = GAME_WIDTH / 2;
    drawGradientBg(this, shade(def.color, -0.3), Palette.bgBottom);
    addText(this, cx, 250, def.title, 60).setShadow(0, 6, 'rgba(0,0,0,0.35)', 4);
    addText(this, cx, 350, '選擇難度', 36, Palette.secondary);
    def.difficulties.forEach((d, i) => {
      const y = 490 + i * 180;
      createButton(this, cx, y, 420, 100, d.label, () => {
        setDifficulty(d.id);
        this.scene.start(def.sceneKey);
      }, d.color);
      addText(this, cx, y + 84, d.desc, 26).setAlpha(0.85);
    });
    createButton(this, cx, 1140, 300, 80, '回大廳', () => this.scene.start('LobbyScene'), Palette.neutral);
  }
}
