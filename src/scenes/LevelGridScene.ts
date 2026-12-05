import Phaser from 'phaser';
import { playSound } from '../core/audio';
import { fillRoundedGradient } from '../core/art';
import { GAMES } from '../core/GameRegistry';
import { GAME_HEIGHT, GAME_WIDTH, Palette, shade } from '../core/Palette';
import { getLastPlayed, isCleared } from '../core/progress';
import { setupScroll } from '../core/scroll';
import { addText, createButton, drawGradientBg } from '../core/ui';
import { createVariantButton } from '../core/variantButton';

const COLS = 5;
const CELL = 116;
const GAP = 20;
/** 格子可視區域上緣 */
const VIEW_TOP = 240;
const PAD = 24;

/** 關卡格子頁 */
export class LevelGridScene extends Phaser.Scene {
  private gameId = '';
  private groupId = '';
  private content!: Phaser.GameObjects.Container;
  private isScrolling: () => boolean = () => false;

  constructor() {
    super('LevelGridScene');
  }

  init(data: { id?: string; groupId?: string }): void {
    this.gameId = data.id ?? '';
    this.groupId = data.groupId ?? '';
  }

  create(): void {
    const def = GAMES.find((g) => g.id === this.gameId);
    const levelSelect = def?.levelSelect;
    const group = levelSelect?.groups.find((g) => g.id === this.groupId);
    if (!def || !levelSelect || !group) {
      this.scene.start('LobbyScene');
      return;
    }
    drawGradientBg(this, shade(group.color, -0.55), Palette.bgBottom);
    createButton(this, 110, 60, 180, 68, '返回', () => this.scene.start('LevelSelectScene', { id: this.gameId }));
    createVariantButton(this, GAME_WIDTH - 110, 60, def, () =>
      this.scene.restart({ id: this.gameId, groupId: this.groupId }));
    addText(this, GAME_WIDTH / 2, 165, group.name, 84, group.color).setShadow(0, 6, 'rgba(0,0,0,0.45)', 4);

    this.content = this.add.container(0, 0);
    const left = (GAME_WIDTH - COLS * CELL - (COLS - 1) * GAP) / 2;
    const last = getLastPlayed(this.gameId, this.groupId);
    for (let i = 0; i < group.count; i++) {
      const x = left + CELL / 2 + (i % COLS) * (CELL + GAP);
      const y = VIEW_TOP + PAD + CELL / 2 + Math.floor(i / COLS) * (CELL + GAP);
      this.content.add(this.createCell(i, x, y, group.color, i === last, () =>
        this.scene.start(levelSelect.playKey, { groupId: this.groupId, levelIndex: i })));
    }

    const maskShape = this.make.graphics({ x: 0, y: 0 }, false);
    maskShape.fillRect(0, VIEW_TOP, GAME_WIDTH, GAME_HEIGHT - VIEW_TOP);
    this.content.setMask(maskShape.createGeometryMask());

    const rows = Math.ceil(group.count / COLS);
    const height = VIEW_TOP + PAD * 2 + rows * (CELL + GAP);
    const minY = Math.min(0, GAME_HEIGHT - height);
    // 上次玩的關卡捲到畫面中段
    const lastRowY = Math.floor(Math.max(0, last ?? 0) / COLS) * (CELL + GAP);
    this.content.y = Phaser.Math.Clamp((GAME_HEIGHT - VIEW_TOP) / 2 - lastRowY, minY, 0);
    this.isScrolling = setupScroll(this, this.content, minY);
  }

  private createCell(
    index: number,
    x: number,
    y: number,
    color: number,
    isLast: boolean,
    onTap: () => void,
  ): Phaser.GameObjects.Container {
    const s = CELL;
    const cleared = isCleared(this.gameId, this.groupId, index);
    const cell = this.add.container(x, y);

    if (isLast) {
      const glow = this.add.graphics();
      for (let i = 3; i >= 1; i--) {
        glow.lineStyle(i * 6, Palette.white, 0.45 / i);
        glow.strokeRoundedRect(-s / 2 - 5, -s / 2 - 5, s + 10, s + 10, 32);
      }
      this.tweens.add({ targets: glow, alpha: 0.45, duration: 700, yoyo: true, repeat: -1 });
      cell.add(glow);
    }

    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.4).fillRoundedRect(-s / 2, -s / 2 + 8, s, s, 28);
    fillRoundedGradient(g, -s / 2, -s / 2, s, s, 28, shade(color, 0.22), shade(color, -0.18));
    const label = addText(this, 0, 0, String(index + 1), 48);
    label.setShadow(0, 3, 'rgba(0,0,0,0.3)', 2);
    cell.add([g, label]);

    if (cleared) {
      const badge = this.add.graphics();
      const bx = s / 2 - 18;
      const by = -s / 2 + 18;
      badge.fillStyle(Palette.white, 1).fillCircle(bx, by, 22);
      badge.fillStyle(Palette.success, 1).fillCircle(bx, by, 18);
      badge.lineStyle(5, Palette.white, 1).beginPath();
      badge.moveTo(bx - 9, by).lineTo(bx - 2, by + 7).lineTo(bx + 10, by - 7).strokePath();
      cell.add(badge);
    }

    cell.setSize(s, s).setInteractive({ useHandCursor: true });
    let pressed = false;
    const release = () => {
      pressed = false;
      cell.setScale(1);
    };
    cell.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.y < VIEW_TOP) return;
      pressed = true;
      cell.setScale(0.95);
    });
    cell.on('pointerout', release);
    cell.on('pointerup', () => {
      const tapped = pressed && !this.isScrolling();
      release();
      if (!tapped) return;
      playSound('click');
      onTap();
    });
    return cell;
  }
}
