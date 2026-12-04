/** 通關記錄只存記憶體，重新整理即清空 */
const cleared = new Map<string, Set<number>>();
const lastPlayed = new Map<string, number>();

/** 有多種玩法的遊戲目前選哪一種；通關記錄依玩法分開 */
const variants = new Map<string, number>();

export const getVariant = (gameId: string): number => variants.get(gameId) ?? 0;

export function setVariant(gameId: string, variant: number): void {
  variants.set(gameId, variant);
}

const keyOf = (gameId: string, groupId: string) => `${gameId}/${groupId}/${getVariant(gameId)}`;

export function markCleared(gameId: string, groupId: string, index: number): void {
  const key = keyOf(gameId, groupId);
  const set = cleared.get(key) ?? new Set<number>();
  set.add(index);
  cleared.set(key, set);
}

export function isCleared(gameId: string, groupId: string, index: number): boolean {
  return cleared.get(keyOf(gameId, groupId))?.has(index) ?? false;
}

export function countCleared(gameId: string, groupId: string): number {
  return cleared.get(keyOf(gameId, groupId))?.size ?? 0;
}

export function setLastPlayed(gameId: string, groupId: string, index: number): void {
  lastPlayed.set(keyOf(gameId, groupId), index);
}

export function getLastPlayed(gameId: string, groupId: string): number | undefined {
  return lastPlayed.get(keyOf(gameId, groupId));
}
