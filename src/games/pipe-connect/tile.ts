import Phaser from 'phaser';
import { Palette, mixColor, shade } from '../../core/Palette';
import { DIRS, degree } from './levels';

export const WATER = 0x35b6ff;
const DRY = 0xc3cde0;
const RIM = 0x4a5578;
const BLOOM = 0xff6fa5;
const BUD = 0x9aa6c4;

const VEC = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export interface TileView {
  x: number;
  y: number;
  size: number;
  bg: Phaser.GameObjects.Graphics;
  /** 依解答形狀繪製，旋轉靠 angle */
  pipe: Phaser.GameObjects.Graphics;
  /** 水源或花朵，不跟著轉 */
  icon?: Phaser.GameObjects.Graphics;
  shape: number;
  /** 水管目前角度，不取餘數（Phaser 的 angle 會折回 ±180，直接補間會繞遠路） */
  spin: number;
  isSource: boolean;
  wet?: boolean;
}

export function createTile(
  scene: Phaser.Scene,
  x: number,
  y: number,
  size: number,
  shape: number,
  isSource: boolean,
): TileView {
  const bg = scene.add.graphics({ x, y });
  const pipe = scene.add.graphics({ x, y }).setDepth(10);
  const icon = isSource || degree(shape) === 1 ? scene.add.graphics({ x, y }).setDepth(20) : undefined;
  return { x, y, size, bg, pipe, icon, shape, spin: 0, isSource };
}

/** 依通水狀態重繪；狀態沒變就略過 */
export function paintTile(view: TileView, wet: boolean): void {
  if (view.wet === wet) return;
  view.wet = wet;
  const s = view.size;
  const half = s / 2 - 3;

  view.bg.clear();
  view.bg.fillStyle(Palette.shadow, 0.35).fillRoundedRect(-half, -half + 5, half * 2, half * 2, s * 0.18);
  view.bg.fillStyle(wet ? 0xe6f6ff : 0xf6f3ea, 1).fillRoundedRect(-half, -half, half * 2, half * 2, s * 0.18);

  drawPipe(view.pipe, view.shape, half, s * 0.28, wet ? WATER : DRY);
  if (!view.icon) return;
  view.icon.clear();
  if (view.isSource) drawSource(view.icon, s);
  else drawFlower(view.icon, s, wet);
}

function drawPipe(g: Phaser.GameObjects.Graphics, shape: number, half: number, w: number, color: number): void {
  const arms = VEC.filter((_, dir) => shape & DIRS[dir]);
  const arm = (vx: number, vy: number, width: number, from: number, to: number) => {
    const x0 = vx ? Math.min(vx * from, vx * to) : -width / 2;
    const y0 = vy ? Math.min(vy * from, vy * to) : -width / 2;
    g.fillRect(x0, y0, vx ? to - from : width, vy ? to - from : width);
  };
  g.clear();
  // 先鋪外框，再鋪管身，接合處才不會有線
  g.fillStyle(RIM, 1).fillCircle(0, 0, w / 2 + 4);
  arms.forEach(([vx, vy]) => arm(vx, vy, w + 8, 0, half));
  g.fillStyle(color, 1).fillCircle(0, 0, w / 2);
  arms.forEach(([vx, vy]) => arm(vx, vy, w, 0, half));
  g.fillStyle(mixColor(color, Palette.white, 0.55), 1).fillCircle(0, 0, w * 0.16);
  arms.forEach(([vx, vy]) => arm(vx, vy, w * 0.28, 0, half));
  // 接頭
  g.fillStyle(shade(color, -0.25), 1);
  arms.forEach(([vx, vy]) => arm(vx, vy, w + 12, half - 7, half));
}

function drawSource(g: Phaser.GameObjects.Graphics, s: number): void {
  const r = s * 0.3;
  g.fillStyle(RIM, 1).fillCircle(0, 0, r + 4);
  g.fillStyle(0x1f7fe0, 1).fillCircle(0, 0, r);
  g.fillStyle(Palette.white, 1).fillCircle(0, r * 0.18, r * 0.4);
  g.fillTriangle(0, -r * 0.65, -r * 0.36, r * 0.02, r * 0.36, r * 0.02);
  g.fillStyle(WATER, 1).fillCircle(-r * 0.13, r * 0.22, r * 0.12);
}

function drawFlower(g: Phaser.GameObjects.Graphics, s: number, wet: boolean): void {
  const r = s * 0.15;
  const petal = wet ? BLOOM : BUD;
  const spread = wet ? r * 1.15 : r * 0.7;
  g.fillStyle(shade(petal, -0.3), 1);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    g.fillCircle(Math.cos(a) * spread, Math.sin(a) * spread, r * 0.85 + 2);
  }
  g.fillStyle(petal, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    g.fillCircle(Math.cos(a) * spread, Math.sin(a) * spread, r * 0.85);
  }
  g.fillStyle(wet ? Palette.secondary : 0xd5dbea, 1).fillCircle(0, 0, r * 1.15);
  g.fillStyle(Palette.ink, 1).fillCircle(-r * 0.4, -r * 0.1, r * 0.17).fillCircle(r * 0.4, -r * 0.1, r * 0.17);
  g.lineStyle(Math.max(2, r * 0.18), Palette.ink, 1).beginPath();
  if (wet) g.arc(0, r * 0.15, r * 0.35, 0.2, Math.PI - 0.2);
  else g.moveTo(-r * 0.3, r * 0.4).lineTo(r * 0.3, r * 0.4);
  g.strokePath();
}

/** 缺口處的噴水水滴 */
export function drawLeak(g: Phaser.GameObjects.Graphics, view: TileView, dir: number): void {
  const [vx, vy] = VEC[dir];
  const s = view.size;
  const drop = (along: number, side: number, r: number) => {
    const x = view.x + vx * s * along - vy * s * side;
    const y = view.y + vy * s * along + vx * s * side;
    g.fillStyle(Palette.white, 1).fillCircle(x, y, r + 2);
    g.fillStyle(WATER, 1).fillCircle(x, y, r);
  };
  drop(0.5, 0, s * 0.065);
  drop(0.44, 0.17, s * 0.04);
  drop(0.44, -0.17, s * 0.04);
}
