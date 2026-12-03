/** 難度在進入遊戲後選擇；各遊戲的選項定義於 GameRegistry */
export interface Difficulty {
  id: string;
  label: string;
  desc: string;
  color: number;
}

export const DEFAULT_DIFFICULTIES: Difficulty[] = [
  { id: 'casual', label: '休閒', desc: '無限制，輕鬆玩', color: 0x3ecf8e },
  { id: 'normal', label: '一般', desc: '有步數等限制', color: 0xffb22e },
];

export const THREE_LEVELS: Difficulty[] = [
  { id: 'easy', label: '簡單', desc: '速度慢，沒有 ×0 陷阱', color: 0x3ecf8e },
  { id: 'normal', label: '普通', desc: '偶爾出現 ×0 陷阱', color: 0xffb22e },
  { id: 'hard', label: '困難', desc: '速度快、陷阱多、BOSS 強', color: 0xff5a5a },
];

let current = 'casual';

export function getDifficulty(): string {
  return current;
}

export function setDifficulty(id: string): void {
  current = id;
}
