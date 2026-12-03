import Phaser from 'phaser';
import { GAMES, type GameDef } from './GameRegistry';
import { GAME_HEIGHT, GAME_WIDTH, Palette, shade } from './Palette';
import { getMode } from './mode';
import { addText, createButton, drawGradientBg, showResultPanel } from './ui';

export const TOP_BAR_HEIGHT = 120;

/** 各遊戲目前關卡，只存在記憶體 */
const progress = new Map<string, number>();

export abstract class BaseGameScene extends Phaser.Scene {
  protected levelIndex = 0;
  protected gameDef: GameDef;
  private finished = false;

  constructor(id: string) {
    super(id);
    const def = GAMES.find((g) => g.id === id);
    if (!def) throw new Error(`未登錄的遊戲：${id}`);
    this.gameDef = def;
  }

  protected abstract buildLevel(index: number): void;
  protected abstract getTotalLevels(): number;

  create(): void {
    this.finished = false;
    this.levelIndex = Phaser.Math.Clamp(progress.get(this.gameDef.id) ?? 0, 0, this.getTotalLevels() - 1);
    drawGradientBg(this, shade(this.gameDef.color, -0.35), Palette.bgBottom);
    this.createTopBar();
    this.buildLevel(this.levelIndex);
  }

  private createTopBar(): void {
    const y = TOP_BAR_HEIGHT / 2;
    createButton(this, 110, y, 180, 68, '返回大廳', () => this.goLobby()).setDepth(500);
    addText(this, GAME_WIDTH / 2, y, `第 ${this.levelIndex + 1} / ${this.getTotalLevels()} 關`, 32).setDepth(500);
    createButton(this, GAME_WIDTH - 110, y, 180, 68, '重新開始', () => this.restartLevel(), Palette.secondary)
      .setDepth(500);
    if (this.supportsUndo()) {
      createButton(this, GAME_WIDTH / 2, GAME_HEIGHT - 70, 200, 76, '復原', () => {
        if (!this.finished) this.undo();
      }, Palette.neutral).setDepth(500);
    }
  }

  protected win(): void {
    if (this.finished) return;
    this.finished = true;
    const isLast = this.levelIndex >= this.getTotalLevels() - 1;
    showResultPanel(
      this,
      'win',
      {
        next: () => {
          progress.set(this.gameDef.id, this.levelIndex + 1);
          this.scene.restart();
        },
        retry: () => this.restartLevel(),
        lobby: () => this.goLobby(),
      },
      isLast ? { title: '全破', lobbyOnly: true } : {},
    );
  }

  protected lose(): void {
    if (this.finished) return;
    this.finished = true;
    showResultPanel(this, 'lose', { retry: () => this.restartLevel(), lobby: () => this.goLobby() });
  }

  /** 重啟場景：物件、計時器、tween、物理世界一併清除後重新 buildLevel */
  protected restartLevel(): void {
    progress.set(this.gameDef.id, this.levelIndex);
    this.scene.restart();
  }

  protected isCasual(): boolean {
    return getMode() === 'casual';
  }

  protected supportsUndo(): boolean {
    return false;
  }

  protected undo(): void {}

  private goLobby(): void {
    // 全破後再進入時從第 1 關開始
    if (this.finished && this.levelIndex >= this.getTotalLevels() - 1) progress.delete(this.gameDef.id);
    this.scene.start('LobbyScene');
  }
}
