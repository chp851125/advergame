import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, Palette } from '../core/Palette';
import { addText, createButton } from '../core/ui';

export interface ConfirmData {
  title: string;
  detail: string;
  cancelLabel: string;
  /** 省略時只顯示取消鈕 */
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm?: () => void;
}

/** 疊在目前場景上的確認視窗 */
export class ConfirmScene extends Phaser.Scene {
  private options!: ConfirmData;

  constructor() {
    super('ConfirmScene');
  }

  init(data: ConfirmData): void {
    this.options = data;
  }

  create(): void {
    const { title, detail, cancelLabel, confirmLabel, onCancel, onConfirm } = this.options;
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, Palette.shadow, 0.65).setInteractive();
    const w = 560;
    const h = confirmLabel ? 480 : 370;
    const top = cy - h / 2;
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(cx - w / 2, top + 12, w, h, 40);
    g.fillStyle(Palette.panel, 1).fillRoundedRect(cx - w / 2, top, w, h, 40);
    addText(this, cx, top + 80, title, 44, Palette.ink);
    addText(this, cx, top + 155, detail, 28, Palette.ink).setAlpha(0.75);
    createButton(this, cx, top + 265, 360, 84, cancelLabel, onCancel, Palette.success);
    if (confirmLabel && onConfirm) createButton(this, cx, top + 380, 360, 84, confirmLabel, onConfirm, Palette.danger);
  }
}
