import Phaser from 'phaser';
import { playSound } from '../core/audio';
import { fillRoundedGradient } from '../core/art';
import { GAMES, type GameDef } from '../core/GameRegistry';
import { GAME_WIDTH, Palette, shade } from '../core/Palette';
import { countCleared } from '../core/progress';
import { addText, createButton, drawGradientBg } from '../core/ui';
import { createVariantButton } from '../core/variantButton';

type Group = NonNullable<GameDef['levelSelect']>['groups'][number];

const CARD_W = 620;
const CARD_H = 220;
const CARD_TOP = 330;
const GAP = 44;

/** 難度選擇頁 */
export class LevelSelectScene extends Phaser.Scene {
  private gameId = '';

  constructor() {
    super('LevelSelectScene');
  }

  init(data: { id?: string }): void {
    this.gameId = data.id ?? '';
  }

  create(): void {
    const def = GAMES.find((g) => g.id === this.gameId);
    if (!def?.levelSelect) {
      this.scene.start('LobbyScene');
      return;
    }
    const cx = GAME_WIDTH / 2;
    drawGradientBg(this, Palette.bgTop, Palette.bgBottom);
    createButton(this, 110, 60, 180, 68, '返回', () => this.scene.start('LobbyScene'));
    createVariantButton(this, GAME_WIDTH - 110, 60, def, () => this.scene.restart({ id: this.gameId }));
    addText(this, cx, 170, def.title, 64).setShadow(0, 6, 'rgba(0,0,0,0.35)', 4);
    addText(this, cx, 250, '選擇難度', 28).setAlpha(0.85);
    def.levelSelect.groups.forEach((group, i) => {
      const y = CARD_TOP + CARD_H / 2 + i * (CARD_H + GAP);
      const card = this.createCard(group, cx, y + 40).setAlpha(0);
      this.tweens.add({ targets: card, y, alpha: 1, delay: i * 60, duration: 300, ease: 'Cubic.easeOut' });
    });
  }

  private createCard(group: Group, x: number, y: number): Phaser.GameObjects.Container {
    const w = CARD_W;
    const h = CARD_H;
    const done = Math.min(countCleared(this.gameId, group.id), group.count);

    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.4).fillRoundedRect(-w / 2, -h / 2 + 10, w, h, 34);
    fillRoundedGradient(g, -w / 2, -h / 2, w, h, 34, shade(group.color, 0.2), shade(group.color, -0.2));
    const barX = 30;
    const barW = 240;
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(barX, 22, barW, 16, 8);
    if (done > 0) {
      g.fillStyle(Palette.white, 1).fillRoundedRect(barX, 22, Math.max(16, (barW * done) / group.count), 16, 8);
    }

    const name = addText(this, -150, 0, group.name, 72);
    name.setShadow(0, 4, 'rgba(0,0,0,0.3)', 3);
    const count = addText(this, barX + barW / 2, -22, `已通關 ${done} / ${group.count}`, 30);
    count.setShadow(0, 2, 'rgba(0,0,0,0.3)', 2);

    const card = this.add.container(x, y, [g, name, count]);
    card.setSize(w, h).setInteractive({ useHandCursor: true });

    let pressed = false;
    const release = () => {
      pressed = false;
      card.setScale(1);
    };
    card.on('pointerdown', () => {
      pressed = true;
      card.setScale(0.97);
    });
    card.on('pointerout', release);
    card.on('pointerup', () => {
      const tapped = pressed;
      release();
      if (!tapped) return;
      playSound('click');
      this.scene.start('LevelGridScene', { id: this.gameId, groupId: group.id });
    });
    return card;
  }
}
