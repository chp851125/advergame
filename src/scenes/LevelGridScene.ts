import Phaser from 'phaser';
import { fillRoundedGradient } from '../core/art';
import { GAMES } from '../core/GameRegistry';
import { GAME_HEIGHT, GAME_WIDTH, Palette, shade } from '../core/Palette';
import { getLastPlayed, isCleared } from '../core/progress';
import { TAP_SLOP, addText, createButton, drawGradientBg } from '../core/ui';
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
  private minY = 0;
  private startY = 0;
  private startContentY = 0;
  private dragging = false;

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
    this.dragging = false;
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
    this.minY = Math.min(0, GAME_HEIGHT - height);
    this.setupDrag();
  }

  private setupDrag(): void {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.startY = p.y;
      this.startContentY = this.content.y;
      this.dragging = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const dy = p.y - this.startY;
      if (Math.abs(dy) > TAP_SLOP) this.dragging = true;
      if (this.dragging) this.content.y = Phaser.Math.Clamp(this.startContentY + dy, this.minY, 0);
    });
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
      const tapped = pressed && !this.dragging;
      release();
      if (tapped) onTap();
    });
    return cell;
  }
}
