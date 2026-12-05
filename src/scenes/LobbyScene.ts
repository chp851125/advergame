import Phaser from 'phaser';
import { fillRoundedGradient } from '../core/art';
import { GAMES, type GameDef } from '../core/GameRegistry';
import { GAME_HEIGHT, GAME_WIDTH, Palette, shade } from '../core/Palette';
import { setupScroll } from '../core/scroll';
import { createSoundToggle } from '../core/soundButtons';
import { addText, drawGradientBg } from '../core/ui';
import { playSound } from '../core/audio';

const CARD_W = 320;
const CARD_H = 270;
const GAP = 24;
const GRID_TOP = 170;

export class LobbyScene extends Phaser.Scene {
  private content!: Phaser.GameObjects.Container;
  private isScrolling: () => boolean = () => false;
  /** 回到大廳時停在原本的捲動位置 */
  private scrollY = 0;

  constructor() {
    super('LobbyScene');
  }

  create(): void {
    drawGradientBg(this, Palette.bgTop, Palette.bgBottom);
    this.content = this.add.container(0, 0);

    const title = addText(this, GAME_WIDTH / 2, 80, '那些廣告遊戲', 64);
    title.setShadow(0, 6, 'rgba(0,0,0,0.35)', 4);
    this.content.add(title);
    createSoundToggle(this, 85, 80, 130, 60, 'music', this.content);
    createSoundToggle(this, GAME_WIDTH - 85, 80, 130, 60, 'sfx', this.content);

    const left = (GAME_WIDTH - CARD_W * 2 - GAP) / 2;
    GAMES.forEach((def, i) => {
      const x = left + CARD_W / 2 + (i % 2) * (CARD_W + GAP);
      const y = GRID_TOP + CARD_H / 2 + Math.floor(i / 2) * (CARD_H + GAP);
      const card = this.createCard(def, x, y + 40).setAlpha(0);
      this.content.add(card);
      this.tweens.add({ targets: card, y, alpha: 1, delay: i * 60, duration: 300, ease: 'Cubic.easeOut' });
    });

    const rows = Math.ceil(GAMES.length / 2);
    const height = GRID_TOP + rows * (CARD_H + GAP) + 20;
    const minY = Math.min(0, GAME_HEIGHT - height);
    this.content.y = Phaser.Math.Clamp(this.scrollY, minY, 0);
    this.isScrolling = setupScroll(this, this.content, minY);
    this.events.once('shutdown', () => (this.scrollY = this.content.y));
  }

  private createCard(def: GameDef, x: number, y: number): Phaser.GameObjects.Container {
    const w = CARD_W;
    const h = CARD_H;
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.4).fillRoundedRect(-w / 2, -h / 2 + 10, w, h, 30);
    fillRoundedGradient(g, -w / 2, -h / 2, w, h, 30, shade(def.color, 0.2), shade(def.color, -0.2));
    drawIcon(g, def.id, 0, -38, def.color);

    const title = addText(this, 0, 58, def.title, 34);
    title.setShadow(0, 3, 'rgba(0,0,0,0.3)', 2);
    const subtitle = addText(this, 0, 102, def.subtitle, 22).setAlpha(0.9);

    const card = this.add.container(x, y, [g, title, subtitle]);
    if (def.status !== 'ready') {
      g.fillStyle(Palette.shadow, 0.45).fillRoundedRect(w / 2 - 130, -h / 2 + 12, 118, 36, 18);
      card.add(addText(this, w / 2 - 71, -h / 2 + 30, '即將推出', 20));
    }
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
      const tapped = pressed && !this.isScrolling();
      release();
      if (!tapped) return;
      playSound('click');
      if (def.status !== 'ready') this.scene.start('PlaceholderScene', { id: def.id });
      else if (def.levelSelect) this.scene.start('LevelSelectScene', { id: def.id });
      else if (def.difficulties.length > 0) this.scene.start('DifficultyScene', { id: def.id });
      else this.scene.start(def.sceneKey);
    });
    return card;
  }
}

/** 卡片示意圖示，範圍約 200x120，中心在 (x, y) */
function drawIcon(g: Phaser.GameObjects.Graphics, id: string, x: number, y: number, color: number): void {
  const white = Palette.white;
  const dark = shade(color, -0.45);
  const yellow = 0xffd43b;
  switch (id) {
    case 'crowd-gates':
      g.fillStyle(white, 0.9).fillRoundedRect(x - 80, y - 45, 70, 55, 10);
      g.fillStyle(yellow, 1).fillRoundedRect(x + 10, y - 45, 70, 55, 10);
      g.fillStyle(dark, 1).fillRect(x - 54, y - 22, 18, 6).fillRect(x - 48, y - 28, 6, 18);
      g.fillRect(x + 36, y - 22, 18, 6);
      g.fillStyle(white, 1).fillCircle(x - 20, y + 35, 11).fillCircle(x + 5, y + 28, 11).fillCircle(x + 24, y + 40, 11);
      break;
    case 'water-sort':
      [0xff6b6b, yellow, 0x69db7c].forEach((c, i) => {
        const tx = x - 70 + i * 52;
        g.fillStyle(c, 1).fillRoundedRect(tx, y - 10 - i * 8, 36, 58 + i * 8, { tl: 0, tr: 0, bl: 18, br: 18 });
        g.lineStyle(5, white, 1).strokeRoundedRect(tx, y - 48, 36, 96, { tl: 4, tr: 4, bl: 18, br: 18 });
      });
      break;
    case 'parking-jam':
      g.fillStyle(white, 0.95).fillRoundedRect(x - 75, y - 40, 90, 38, 12);
      g.fillStyle(0xff6b6b, 1).fillRoundedRect(x + 28, y - 45, 38, 90, 12);
      g.fillStyle(0x4f8cff, 1).fillRoundedRect(x - 60, y + 10, 70, 38, 12);
      g.fillStyle(dark, 0.6).fillRoundedRect(x - 20, y - 34, 24, 26, 6).fillRoundedRect(x + 35, y - 28, 24, 24, 6);
      break;
    case 'pipe-connect':
      g.fillStyle(white, 1).fillRect(x - 80, y - 32, 80, 26).fillRect(x - 13, y - 32, 26, 64).fillRect(x, y + 6, 80, 26);
      g.fillStyle(dark, 1).fillRoundedRect(x - 90, y - 38, 18, 38, 5).fillRoundedRect(x + 72, y, 18, 38, 5);
      g.fillStyle(0x74c0fc, 1).fillCircle(x + 48, y - 25, 12).fillTriangle(x + 37, y - 29, x + 59, y - 29, x + 48, y - 50);
      break;
    case 'number-tower':
      for (let i = 0; i < 3; i++) {
        g.fillStyle(white, 1 - i * 0.12).fillRoundedRect(x - 48 + i * 6, y + 18 - i * 34, 96 - i * 12, 30, 6);
      }
      g.fillStyle(yellow, 1).fillTriangle(x - 40, y - 50, x + 40, y - 50, x, y - 68);
      g.fillStyle(dark, 1).fillCircle(x, y - 1, 7).fillCircle(x, y + 33, 7);
      break;
    case 'blackhole':
      g.fillStyle(white, 0.25).fillEllipse(x, y + 8, 160, 80);
      g.fillStyle(Palette.shadow, 1).fillEllipse(x, y + 8, 108, 52);
      g.fillStyle(yellow, 1).fillRoundedRect(x - 80, y - 52, 28, 28, 6);
      g.fillStyle(0xff8787, 1).fillCircle(x + 62, y - 36, 17);
      g.fillStyle(0x8ce99a, 1).fillTriangle(x - 14, y - 22, x + 16, y - 22, x + 1, y - 52);
      break;
    case 'pin-pull':
      g.lineStyle(7, white, 1).lineBetween(x - 55, y - 55, x - 55, y + 52).lineBetween(x + 55, y - 55, x + 55, y + 52);
      g.fillStyle(yellow, 1).fillRect(x - 78, y - 8, 150, 11).fillCircle(x + 80, y - 3, 15);
      g.fillStyle(0x74c0fc, 1).fillCircle(x - 28, y - 28, 14).fillCircle(x + 2, y - 28, 14).fillCircle(x - 13, y - 50, 14);
      g.fillStyle(white, 1).fillCircle(x, y + 32, 22);
      g.fillStyle(dark, 1).fillCircle(x - 8, y + 28, 4).fillCircle(x + 8, y + 28, 4);
      break;
    case 'screw-puzzle':
      g.fillStyle(shade(color, 0.5), 1).fillRoundedRect(x - 85, y - 40, 170, 36, 18);
      g.fillStyle(shade(color, 0.3), 1).fillRoundedRect(x - 20, y - 40, 40, 94, 20);
      for (const [sx, sy] of [[-64, -22], [0, -22], [0, 34], [64, -22]]) {
        g.fillStyle(0xdee2e6, 1).fillCircle(x + sx, y + sy, 13);
        g.fillStyle(dark, 1).fillRect(x + sx - 8, y + sy - 2, 16, 4).fillRect(x + sx - 2, y + sy - 8, 4, 16);
      }
      break;
    case 'screw-box':
      [0xff6b6b, 0x4f8cff].forEach((c, i) => {
        const bx = x - 80 + i * 86;
        g.fillStyle(c, 1).fillRoundedRect(bx, y - 50, 74, 38, 9);
        g.fillStyle(white, 1).fillCircle(bx + 20, y - 31, 10).fillCircle(bx + 52, y - 31, 10);
      });
      g.fillStyle(white, 0.3).fillRoundedRect(x - 80, y + 6, 160, 40, 20);
      [yellow, 0xff6b6b, 0x8ce99a, white].forEach((c, i) => g.fillStyle(c, 1).fillCircle(x - 57 + i * 38, y + 26, 14));
      break;
    case 'draw-shield':
      g.lineStyle(10, white, 1).beginPath();
      g.arc(x, y + 40, 65, Math.PI, Math.PI * 2).strokePath();
      g.fillStyle(yellow, 1).fillCircle(x, y + 25, 22);
      g.fillStyle(dark, 1).fillCircle(x - 8, y + 21, 4).fillCircle(x + 8, y + 21, 4);
      g.fillStyle(Palette.shadow, 0.8).fillCircle(x - 62, y - 42, 12).fillCircle(x + 8, y - 52, 12).fillCircle(x + 66, y - 34, 12);
      break;
    case 'arrow-out':
      g.fillStyle(white, 1).fillRect(x - 80, y - 36, 100, 18).fillTriangle(x + 18, y - 52, x + 18, y - 2, x + 50, y - 27);
      g.fillStyle(yellow, 1).fillRect(x + 54, y - 2, 18, 56).fillTriangle(x + 38, y, x + 88, y, x + 63, y - 34);
      g.fillStyle(dark, 1).fillRect(x - 40, y + 6, 18, 36).fillRect(x - 40, y + 24, 62, 18);
      g.fillTriangle(x - 56, y + 12, x - 6, y + 12, x - 31, y - 14);
      break;
    case 'bus-jam':
      g.fillStyle(white, 1).fillRoundedRect(x - 78, y - 50, 156, 78, 18);
      [0xff6b6b, yellow, 0x69db7c].forEach((c, i) => {
        g.fillStyle(dark, 0.45).fillRoundedRect(x - 64 + i * 46, y - 38, 36, 38, 8);
        g.fillStyle(c, 1).fillCircle(x - 46 + i * 46, y - 14, 13);
      });
      g.fillStyle(Palette.shadow, 1).fillCircle(x - 44, y + 32, 16).fillCircle(x + 44, y + 32, 16);
      g.fillStyle(0xff6b6b, 1).fillCircle(x - 20, y + 52, 9);
      g.fillStyle(yellow, 1).fillCircle(x + 8, y + 52, 9);
      break;
    case 'rope-untangle': {
      const knots: [number, number, number][] = [[-72, -42, 0xff6b6b], [70, 42, 0xff6b6b], [68, -44, yellow],
        [-70, 40, yellow], [-4, -54, 0x69db7c], [8, 54, 0x69db7c]];
      for (let i = 0; i < knots.length; i += 2) {
        const [ax, ay, c] = knots[i];
        const [bx, by] = knots[i + 1];
        g.lineStyle(14, dark, 1).lineBetween(x + ax, y + ay, x + bx, y + by);
        g.lineStyle(9, c, 1).lineBetween(x + ax, y + ay, x + bx, y + by);
      }
      for (const [kx, ky, c] of knots) {
        g.fillStyle(c, 1).fillCircle(x + kx, y + ky, 13);
        g.fillStyle(white, 1).fillCircle(x + kx, y + ky, 5);
      }
      break;
    }
  }
}
