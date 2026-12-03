import Phaser from 'phaser';
import { fillRoundedGradient } from '../../core/art';
import { GAME_WIDTH, Palette, shade } from '../../core/Palette';
import { addText } from '../../core/ui';
import type { Opt, Seg } from './generator';
import { Bubble, Squad, formatCount } from './Squad';

const OPTION_GAP = 12;
const PANEL_H = 160;
const ENEMY_H = 210;
const GOLD = 0xffd43b;

type Gate = Extract<Opt, { type: 'gate' }>;

export const GATE_COLOR: Record<Gate['op'], number> = {
  '+': 0x1fb6ff,
  '*': 0x2fcb71,
  '-': 0xff4d5e,
  '/': 0xff9426,
};
const OP_LABEL: Record<Gate['op'], string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

export const gateLabel = (gate: Gate) => OP_LABEL[gate.op] + formatCount(gate.v);

export interface OptionView {
  opt: Opt;
  box: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Graphics;
  squad?: Squad;
}

export interface Row {
  view: Phaser.GameObjects.Container;
  /** 新區塊淡入用 */
  fade: { a: number };
  judged: boolean;
  options: OptionView[];
  boss?: { value: number; image: Phaser.GameObjects.Image; bubble: Bubble };
}

function goldFrame(scene: Phaser.Scene, w: number, h: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setVisible(false);
  g.lineStyle(14, GOLD, 0.35).strokeRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 23);
  g.lineStyle(7, GOLD, 1).strokeRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 17);
  return g;
}

function gateOption(scene: Phaser.Scene, gate: Gate, x: number, w: number): OptionView {
  const color = GATE_COLOR[gate.op];
  const h = PANEL_H;
  const g = scene.add.graphics();
  g.fillStyle(Palette.shadow, 0.25).fillEllipse(0, h / 2 + 24, w, 18);
  for (const px of [-w / 2 + 22, w / 2 - 22]) {
    g.fillStyle(shade(color, -0.45), 1).fillRoundedRect(px - 9, h / 2 - 12, 18, 38, 7);
  }

  const face = scene.add.graphics();
  face.setAlpha(0.86);
  fillRoundedGradient(face, -w / 2, -h / 2, w, h, 20, shade(color, 0.35), shade(color, -0.18));
  const gloss = scene.add.graphics();
  gloss.fillStyle(Palette.white, 0.35).fillRoundedRect(-w / 2 + 14, -h / 2 + 12, w - 28, 24, 12);
  gloss.lineStyle(6, Palette.white, 1).strokeRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 18);
  const text = addText(scene, 0, 4, gateLabel(gate), 72).setStroke('#000000', 8);
  if (text.width > w - 24) text.setScale((w - 24) / text.width);

  const glow = goldFrame(scene, w, h);
  const panel = scene.add.container(0, 0, [face, gloss, glow, text]);
  scene.tweens.add({ targets: panel, y: { from: -4, to: 4 }, duration: 900, yoyo: true, repeat: -1,
    ease: 'Sine.easeInOut', delay: Math.random() * 600 });
  return { opt: gate, box: scene.add.container(x, 0, [g, panel]), glow };
}

function enemyOption(scene: Phaser.Scene, n: number, x: number, w: number): OptionView {
  const h = ENEMY_H;
  const zone = scene.add.graphics();
  zone.fillStyle(Palette.danger, 0.32).fillRoundedRect(-w / 2, -h / 2, w, h, 20);
  zone.lineStyle(4, 0xff8787, 0.8).strokeRoundedRect(-w / 2, -h / 2, w, h, 20);
  const squad = new Squad(scene, 'hero_red', 20, n);
  squad.root.y = 35;
  const glow = goldFrame(scene, w, h);
  return { opt: { type: 'enemy', n }, box: scene.add.container(x, 0, [zone, glow, squad.root]), glow, squad };
}

function emptyRow(scene: Phaser.Scene, y: number): Row {
  return { view: scene.add.container(0, y).setDepth(10), fade: { a: 1 }, judged: false, options: [] };
}

export function createOptionRow(scene: Phaser.Scene, seg: Seg, y: number): Row {
  const row = emptyRow(scene, y);
  const pitch = GAME_WIDTH / seg.opts.length;
  row.options = seg.opts.map((opt, i) => {
    const x = pitch * (i + 0.5);
    const w = pitch - OPTION_GAP;
    return opt.type === 'gate' ? gateOption(scene, opt, x, w) : enemyOption(scene, opt.n, x, w);
  });
  row.view.add(row.options.map((o) => o.box));
  return row;
}

export function createBossRow(scene: Phaser.Scene, value: number, y: number): Row {
  const row = emptyRow(scene, y);
  row.view.setDepth(11);
  const image = scene.add.image(GAME_WIDTH / 2, 0, 'boss');
  scene.tweens.add({ targets: image, scaleX: 1.04, scaleY: 1.06, y: -5, duration: 700, yoyo: true,
    repeat: -1, ease: 'Sine.easeInOut' });
  const bubble = new Bubble(scene, 0xa61e8c, 64, value);
  bubble.root.setPosition(GAME_WIDTH / 2, -210);
  row.view.add([image, bubble.root]);
  row.boss = { value, image, bubble };
  return row;
}

export function destroyRow(scene: Phaser.Scene, row: Row): void {
  scene.tweens.killTweensOf(row.fade);
  for (const o of row.options) {
    // 閘門的浮動面板與敵人群體都有無限 tween，需一併清除
    scene.tweens.killTweensOf([o.box, ...o.box.list]);
    o.squad?.destroy();
  }
  if (row.boss) {
    scene.tweens.killTweensOf(row.boss.image);
    row.boss.bubble.destroy();
  }
  row.view.destroy();
}
