export type GameMode = 'casual' | 'normal';

let current: GameMode = 'casual';

export function getMode(): GameMode {
  return current;
}

export function setMode(m: GameMode): void {
  current = m;
}
