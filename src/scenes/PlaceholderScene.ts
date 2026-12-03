import Phaser from 'phaser';
import { drawBlobHero } from '../core/art';
import { GAMES } from '../core/GameRegistry';
import { GAME_WIDTH, Palette, shade } from '../core/Palette';
import { addText, createButton, drawGradientBg } from '../core/ui';

export class PlaceholderScene extends Phaser.Scene {
  private gameId = '';

  constructor() {
    super('PlaceholderScene');
  }

  init(data: { id?: string }): void {
    this.gameId = data.id ?? '';
  }

  create(): void {
    const def = GAMES.find((g) => g.id === this.gameId);
    const color = def?.color ?? Palette.primary;
    const cx = GAME_WIDTH / 2;
    drawGradientBg(this, shade(color, -0.3), Palette.bgBottom);
    const hero = drawBlobHero(this, cx, 420, color, 2);
    this.tweens.add({ targets: hero, y: 395, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    addText(this, cx, 610, def?.title ?? '未知遊戲', 64);
    addText(this, cx, 710, '即將推出', 40, Palette.secondary);
    createButton(this, cx, 880, 360, 92, '回大廳', () => this.scene.start('LobbyScene'));
  }
}
