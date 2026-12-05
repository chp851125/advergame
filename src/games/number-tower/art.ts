import Phaser from 'phaser';
import { Palette, shade } from '../../core/Palette';
import { addText } from '../../core/ui';
import type { Room } from './levels';

const MONSTER_COLORS = [0xff8787, 0x8ce99a, 0xffc078, 0x74c0fc, 0xe599f7];
const STONE = 0xb7a7e8;

/** 超過四位數加上「萬」，保留完整數值（差 1 就分勝負） */
export function formatPower(n: number): string {
  if (n < 10000) return String(n);
  return `${Math.floor(n / 10000)}萬${n % 10000 || ''}`;
}

export function roomLabel(room: Room): string {
  const sign = { monster: '', add: '+', mul: '×', sub: '−', div: '÷' }[room.kind];
  return sign + formatPower(room.v);
}

const isTrap = (room: Room) => room.kind === 'sub' || room.kind === 'div';

export function drawRoomFrame(g: Phaser.GameObjects.Graphics, w: number, h: number, cleared: boolean): void {
  g.fillStyle(shade(STONE, -0.25), 1).fillRoundedRect(-w / 2, -h / 2, w, h, 12);
  g.fillStyle(cleared ? shade(STONE, -0.65) : shade(STONE, -0.5), 1)
    .fillRoundedRect(-w / 2 + 8, -h / 2 + 7, w - 16, h - 14, 10);
}

function drawIcon(g: Phaser.GameObjects.Graphics, room: Room, index: number, r: number): void {
  const white = Palette.white;
  if (room.kind === 'monster') {
    const color = room.boss ? 0x9b5de5 : MONSTER_COLORS[index % MONSTER_COLORS.length];
    g.fillStyle(color, 1).fillTriangle(-r, -r * 0.2, -r * 0.8, -r * 1.2, -r * 0.2, -r * 0.8);
    g.fillTriangle(r, -r * 0.2, r * 0.8, -r * 1.2, r * 0.2, -r * 0.8);
    g.fillCircle(0, 0, r);
    g.fillStyle(white, 1).fillCircle(-r * 0.35, -r * 0.1, r * 0.25).fillCircle(r * 0.35, -r * 0.1, r * 0.25);
    g.fillStyle(Palette.ink, 1).fillCircle(-r * 0.32, -r * 0.06, r * 0.13).fillCircle(r * 0.32, -r * 0.06, r * 0.13);
    g.lineStyle(4, Palette.ink, 1).lineBetween(-r * 0.3, r * 0.5, r * 0.3, r * 0.5);
    if (room.boss) {
      g.fillStyle(0xffd43b, 1).fillRect(-r * 0.6, -r * 1.15, r * 1.2, r * 0.3);
      for (const x of [-0.6, -0.2, 0.2]) g.fillTriangle(x * r, -r * 1.1, (x + 0.4) * r, -r * 1.1, (x + 0.2) * r, -r * 1.55);
    }
  } else if (room.kind === 'add') {
    g.lineStyle(r * 0.35, 0xdee2e6, 1).lineBetween(-r * 0.45, r * 0.45, r * 0.8, -r * 0.8);
    g.lineStyle(r * 0.25, 0xffd43b, 1).lineBetween(-r * 0.75, -r * 0.05, r * 0.05, r * 0.75);
    g.lineBetween(-r * 0.45, r * 0.45, -r * 0.85, r * 0.85);
  } else if (room.kind === 'mul') {
    g.fillStyle(white, 1).fillRect(-r * 0.22, -r, r * 0.44, r * 0.7);
    g.fillStyle(0x38d9a9, 1).fillCircle(0, r * 0.2, r * 0.75);
    g.fillStyle(0xc98a4b, 1).fillRect(-r * 0.3, -r * 1.15, r * 0.6, r * 0.25);
    g.fillStyle(white, 0.8).fillCircle(-r * 0.28, r * 0.02, r * 0.16);
  } else {
    g.fillStyle(room.kind === 'div' ? 0xff6b6b : 0xced4da, 1);
    for (const x of [-1, -0.33, 0.34]) g.fillTriangle(x * r, r * 0.65, (x + 0.66) * r, r * 0.65, (x + 0.33) * r, -r * 0.75);
    g.fillStyle(Palette.ink, 1).fillRect(-r * 1.05, r * 0.65, r * 2.1, r * 0.25);
  }
}

export function createRoom(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  room: Room,
  index: number,
  cleared: boolean,
): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  drawRoomFrame(g, w, h, cleared);
  const view = scene.add.container(x, y, [g]);
  if (cleared) return view;
  const icon = scene.add.graphics();
  drawIcon(icon, room, index, Math.min(30, h * 0.27));
  icon.setPosition(w * 0.22, h * 0.04);
  const color = isTrap(room) ? 0xffa8a8 : room.kind === 'monster' ? Palette.white : 0xb2f2bb;
  const label = addText(scene, -w * 0.18, 0, roomLabel(room), Math.min(40, h * 0.38), color);
  label.setShadow(0, 3, 'rgba(0,0,0,0.5)', 3);
  view.add([icon, label]);
  return view;
}

export function drawBattlements(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
  g.fillStyle(shade(STONE, -0.25), 1).fillRect(x - w / 2 - 8, y - 14, w + 16, 14);
  const n = Math.max(3, Math.floor(w / 50));
  const step = (w + 16) / (n * 2 - 1);
  for (let i = 0; i < n; i++) g.fillRect(x - w / 2 - 8 + i * step * 2, y - 34, step, 22);
}

export function drawPrincess(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setPosition(x, y);
  g.fillStyle(0xf783ac, 1).fillTriangle(-34, 44, 34, 44, 0, -10);
  g.fillStyle(0xffd8a8, 1).fillCircle(0, -14, 23);
  g.fillStyle(0xffd43b, 1).fillTriangle(-17, -33, 17, -33, 0, -55);
  g.fillStyle(Palette.ink, 1).fillCircle(-8, -15, 4).fillCircle(8, -15, 4);
  return g;
}
