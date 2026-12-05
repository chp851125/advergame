import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, Palette } from '../core/Palette';
import { createSoundToggle } from '../core/soundButtons';
import { addText, createButton } from '../core/ui';

export interface ConfirmData {
  title: string;
  detail: string;
  cancelLabel: string;
  /** 省略時只顯示取消鈕 */
  confirmLabel?: string;
  /** 夾在取消與確認之間的額外選項 */
  extras?: { label: string; color: number; onClick: () => void }[];
  /** 顯示一列音樂、音效開關 */
  sound?: boolean;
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
    const { title, detail, cancelLabel, confirmLabel, extras = [], sound, onCancel, onConfirm } = this.options;
    const buttons = [{ label: cancelLabel, color: Palette.success as number, onClick: onCancel }, ...extras];
    if (confirmLabel && onConfirm) buttons.push({ label: confirmLabel, color: Palette.danger, onClick: onConfirm });
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    this.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, Palette.shadow, 0.65).setInteractive();
    const w = 560;
    const soundRow = sound ? 1 : 0;
    const h = 260 + (buttons.length + soundRow) * 110;
    const top = cy - h / 2;
    const g = this.add.graphics();
    g.fillStyle(Palette.shadow, 0.35).fillRoundedRect(cx - w / 2, top + 12, w, h, 40);
    g.fillStyle(Palette.panel, 1).fillRoundedRect(cx - w / 2, top, w, h, 40);
    addText(this, cx, top + 80, title, 44, Palette.ink);
    addText(this, cx, top + 155, detail, 28, Palette.ink).setAlpha(0.75);
    const rowY = (i: number) => top + 265 + i * 112;
    if (sound) {
      createSoundToggle(this, cx - 105, rowY(0), 190, 84, 'music');
      createSoundToggle(this, cx + 105, rowY(0), 190, 84, 'sfx');
    }
    buttons.forEach((b, i) => createButton(this, cx, rowY(i + soundRow), 360, 84, b.label, b.onClick, b.color));
  }
}
