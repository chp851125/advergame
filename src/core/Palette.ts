export const GAME_WIDTH = 720;
export const GAME_HEIGHT = 1280;

export const Palette = {
  primary: 0x4f8cff,
  secondary: 0xffb22e,
  accent: 0xff5d8f,
  success: 0x3ecf8e,
  danger: 0xff5a5a,
  neutral: 0x8a93b2,
  bgTop: 0x2b3f8c,
  bgBottom: 0x111840,
  panel: 0xffffff,
  ink: 0x263056,
  shadow: 0x050a24,
  white: 0xffffff,
} as const;

/** amount > 0 變亮，< 0 變暗（-1 ~ 1） */
export function shade(color: number, amount: number): number {
  const target = amount > 0 ? 255 : 0;
  const t = Math.abs(amount);
  const mix = (c: number) => Math.round(c + (target - c) * t);
  return (mix((color >> 16) & 255) << 16) | (mix((color >> 8) & 255) << 8) | mix(color & 255);
}

export function mixColor(a: number, b: number, t: number): number {
  const mix = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

export function toCss(color: number): string {
  return '#' + color.toString(16).padStart(6, '0');
}
