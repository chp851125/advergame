import Phaser from 'phaser';
import type { GameDef } from './GameRegistry';
import { Palette } from './Palette';
import { getVariant, setVariant } from './progress';
import { createButton } from './ui';

/** 玩法切換鈕：顯示目前玩法，點一下換下一種；遊戲沒有多種玩法則不建立 */
export function createVariantButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  def: GameDef,
  onChange: () => void,
): Phaser.GameObjects.Container | undefined {
  const variants = def.levelSelect?.variants;
  if (!variants) return undefined;
  const current = getVariant(def.id);
  return createButton(scene, x, y, 180, 64, `模式：${variants[current].name}`, () => {
    setVariant(def.id, (current + 1) % variants.length);
    onChange();
  }, Palette.success);
}
