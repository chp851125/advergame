/** 通關記錄只存記憶體，重新整理即清空 */
const cleared = new Map<string, Set<number>>();
const lastPlayed = new Map<string, number>();

const keyOf = (gameId: string, groupId: string) => `${gameId}/${groupId}`;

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
