import Phaser from 'phaser';
import { GAMES, type GameDef } from './GameRegistry';
import { GAME_WIDTH, Palette, shade } from './Palette';
import { openDialog } from './dialog';
import { getDifficulty } from './mode';
import { addText, createButton, drawGradientBg, showResultPanel } from './ui';

export const TOP_BAR_HEIGHT = 120;
const UNDO_LIMIT = 3;

/** 各遊戲目前關卡，只存在記憶體 */
const progress = new Map<string, number>();

export abstract class BaseGameScene extends Phaser.Scene {
  protected levelIndex = 0;
  protected gameDef: GameDef;
  private finished = false;
  private hudText?: Phaser.GameObjects.Text;
  private undoLeft = UNDO_LIMIT;
  private undoButtons: Phaser.GameObjects.Container[] = [];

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
    this.undoLeft = UNDO_LIMIT;
    this.undoButtons = [];
    this.levelIndex = this.isEndless()
      ? 0
      : Phaser.Math.Clamp(progress.get(this.gameDef.id) ?? 0, 0, this.getTotalLevels() - 1);
    drawGradientBg(this, shade(this.gameDef.color, -0.35), Palette.bgBottom);
    this.createTopBar();
    this.buildLevel(this.levelIndex);
    this.refreshUndoButton();
  }

  private createTopBar(): void {
    const y = TOP_BAR_HEIGHT / 2;
    createButton(this, 110, y, 180, 68, '返回大廳', () => this.goLobby()).setDepth(500);
    const center = this.isEndless() ? this.getHudText() : `第 ${this.levelIndex + 1} / ${this.getTotalLevels()} 關`;
    this.hudText = addText(this, GAME_WIDTH / 2, y, center, 32).setDepth(500);
    createButton(this, GAME_WIDTH - 110, y, 180, 68, '重新開始', () => this.restartLevel(), Palette.secondary)
      .setDepth(500);
    if (this.supportsUndo()) this.createUndoButton();
    if (this.supportsPause()) {
      createButton(this, GAME_WIDTH - 110, TOP_BAR_HEIGHT + 48, 180, 64, '暫停', () => this.pauseGame(), Palette.accent)
        .setDepth(500);
    }
  }

  private pauseGame(): void {
    if (this.finished) return;
    openDialog(this, { title: '已暫停', detail: '回大廳會結束這一局', cancelLabel: '繼續玩', confirmLabel: '回大廳' },
      () => this.goLobby());
  }

  /** 即時進行的遊戲提供暫停鈕 */
  protected supportsPause(): boolean {
    return false;
  }

  /** 可用與灰色停用兩顆按鈕疊放，依狀態切換顯示 */
  private createUndoButton(): void {
    this.undoButtons = [Palette.accent, Palette.neutral].map((color) =>
      createButton(this, 110, TOP_BAR_HEIGHT + 48, 180, 64, '復原', () => this.useUndo(), color).setDepth(500),
    );
    this.undoButtons[1].disableInteractive().setAlpha(0.7);
  }

  private useUndo(): void {
    if (this.finished || !this.canUndo()) return;
    if (!this.isCasual()) {
      if (this.undoLeft <= 0) return;
      this.undoLeft--;
    }
    this.undo();
    this.refreshUndoButton();
  }

  /** 子類別在 canUndo() 結果改變後呼叫 */
  protected refreshUndoButton(): void {
    if (this.undoButtons.length === 0) return;
    const enabled = this.canUndo() && (this.isCasual() || this.undoLeft > 0);
    const label = this.isCasual() ? '復原' : `復原 (${this.undoLeft})`;
    this.undoButtons.forEach((button, i) => {
      (button.list[1] as Phaser.GameObjects.Text).setText(label);
      button.setVisible(enabled === (i === 0));
    });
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
    showResultPanel(
      this,
      'lose',
      { retry: () => this.restartLevel(), lobby: () => this.goLobby() },
      this.isEndless() ? { retryLabel: '再玩一次', subtitle: this.getResultText() } : {},
    );
  }

  /** 重啟場景：物件、計時器、tween、物理世界一併清除後重新 buildLevel */
  protected restartLevel(): void {
    progress.set(this.gameDef.id, this.levelIndex);
    this.scene.restart();
  }

  protected isCasual(): boolean {
    return getDifficulty() === 'casual';
  }

  /** 無盡模式：沒有關卡與過關 */
  protected isEndless(): boolean {
    return false;
  }

  /** 無盡模式的頂部列中間文字 */
  protected getHudText(): string {
    return '';
  }

  /** 無盡模式結果面板標題下方的文字 */
  protected getResultText(): string {
    return '';
  }

  protected refreshHud(): void {
    this.hudText?.setText(this.getHudText());
  }

  protected supportsUndo(): boolean {
    return false;
  }

  /** 目前是否有可復原的步驟 */
  protected canUndo(): boolean {
    return true;
  }

  protected undo(): void {}

  goLobby(): void {
    // 全破後再進入時從第 1 關開始
    if (!this.isEndless() && this.finished && this.levelIndex >= this.getTotalLevels() - 1) {
      progress.delete(this.gameDef.id);
    }
    this.scene.start('LobbyScene');
  }
}
