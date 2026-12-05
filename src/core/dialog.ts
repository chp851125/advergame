import Phaser from 'phaser';
import type { ConfirmData } from '../scenes/ConfirmScene';

let close: (() => void) | undefined;

/** 暫停 under 場景並疊上確認視窗；同一時間只會有一個。action 省略時只有取消鈕 */
export function openDialog(
  under: Phaser.Scene,
  data: Omit<ConfirmData, 'onCancel' | 'onConfirm'>,
  action?: () => void,
): void {
  if (close) return;
  const manager = under.game.scene;
  const dismiss = () => {
    close = undefined;
    manager.stop('ConfirmScene');
    manager.resume(under.scene.key);
  };
  close = dismiss;
  manager.pause(under.scene.key);
  const closeThen = (next: () => void) => () => {
    dismiss();
    next();
  };
  manager.run('ConfirmScene', {
    ...data,
    extras: data.extras?.map((e) => ({ ...e, onClick: closeThen(e.onClick) })),
    onCancel: dismiss,
    onConfirm: action && closeThen(action),
  } satisfies ConfirmData);
  manager.bringToTop('ConfirmScene');
}

/** 以「取消」關閉目前的視窗；沒有視窗時回傳 false */
export function closeDialog(): boolean {
  if (!close) return false;
  close();
  return true;
}
