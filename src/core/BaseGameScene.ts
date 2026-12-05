import Phaser from 'phaser';
import { GAMES, type GameDef } from './GameRegistry';
import { GAME_WIDTH, Palette, shade } from './Palette';
import { openDialog } from './dialog';
import { markCleared, setLastPlayed } from './progress';
import { createSoundButton } from './soundButtons';
import { addText, createButton, drawGradientBg, enableTapRipple, showResultPanel } from './ui';
import { createVariantButton } from './variantButton';
import { playSound } from './audio';

export const TOP_BAR_HEIGHT = 120;
/** 頂部列中間文字略偏左，讓出右側的聲音鈕 */
export const HUD_TEXT_X = 335;
const SOUND_X = 486;

export abstract class BaseGameScene extends Phaser.Scene {
  protected levelIndex = 0;
  protected groupId = '';
  protected gameDef: GameDef;
  private finished = false;
  private hudText?: Phaser.GameObjects.Text;
  private undoLeft = 0;
  private undoButtons: Phaser.GameObjects.Container[] = [];

  constructor(id: string, sceneKey: string = id) {
    super(sceneKey);
    const def = GAMES.find((g) => g.id === id);
    if (!def) throw new Error(`未登錄的遊戲：${id}`);
    this.gameDef = def;
  }

  protected abstract buildLevel(index: number): void;
  protected abstract getTotalLevels(): number;

  init(data: { groupId?: string; levelIndex?: number }): void {
    this.groupId = data.groupId ?? '';
    this.levelIndex = data.levelIndex ?? 0;
  }

  create(): void {
    this.finished = false;
    this.undoLeft = this.undoLimit();
    this.undoButtons = [];
    this.levelIndex = this.isEndless() ? 0 : Phaser.Math.Clamp(this.levelIndex, 0, this.getTotalLevels() - 1);
    if (!this.isEndless()) setLastPlayed(this.gameDef.id, this.groupId, this.levelIndex);
    drawGradientBg(this, shade(this.gameDef.color, -0.35), Palette.bgBottom);
    this.createTopBar();
    enableTapRipple(this);
    this.buildLevel(this.levelIndex);
    this.refreshUndoButton();
  }

  private createTopBar(): void {
    const y = TOP_BAR_HEIGHT / 2;
    createButton(this, 110, y, 180, 68, this.backScene().label, () => this.goBack()).setDepth(500);
    const center = this.isEndless() ? this.getHudText() : this.getLevelText();
    this.hudText = addText(this, HUD_TEXT_X, y, center, 32).setDepth(500);
    createSoundButton(this, SOUND_X, y, () => this.openSoundMenu()).setDepth(500);
    createButton(this, GAME_WIDTH - 110, y, 180, 68, '重新開始', () => this.restartLevel(), Palette.secondary)
      .setDepth(500);
    if (this.supportsUndo()) this.createUndoButton();
    createVariantButton(this, GAME_WIDTH - 110, TOP_BAR_HEIGHT + 48, this.gameDef, () => this.restartLevel())
      ?.setDepth(500);
    if (this.supportsPause()) {
      createButton(this, GAME_WIDTH - 110, TOP_BAR_HEIGHT + 48, 180, 64, '暫停', () => this.openMenu(), Palette.accent)
        .setDepth(500);
    }
  }

  /** 遊戲選單：暫停鈕與 ESC 鍵共用；結果面板出現後不再開啟 */
  openMenu(): void {
    if (this.finished) return;
    const extras = [{ label: '重新開始', color: Palette.secondary as number, onClick: () => this.restartLevel() }];
    const back = this.backScene();
    if (back.key !== 'LobbyScene') {
      extras.push({ label: `回${back.label}`, color: Palette.primary, onClick: () => this.goBack() });
    }
    openDialog(this, {
      title: this.supportsPause() ? '已暫停' : '選單',
      detail: '離開或重新開始會結束這一局',
      cancelLabel: '繼續玩',
      confirmLabel: '回大廳',
      extras,
      sound: true,
    }, () => this.goLobby());
  }

  private openSoundMenu(): void {
    openDialog(this, { title: '聲音設定', detail: '重新整理網頁後會回到預設', cancelLabel: '完成', sound: true });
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
    if (this.finished || this.undoLeft <= 0 || !this.canUndo()) return;
    this.undoLeft--;
    this.undo();
    this.refreshUndoButton();
  }

  /** 子類別在 canUndo() 結果改變後呼叫 */
  protected refreshUndoButton(): void {
    if (this.undoButtons.length === 0) return;
    const enabled = this.canUndo() && this.undoLeft > 0;
    const label = Number.isFinite(this.undoLeft) ? `復原 (${this.undoLeft})` : '復原';
    this.undoButtons.forEach((button, i) => {
      (button.list[1] as Phaser.GameObjects.Text).setText(label);
      button.setVisible(enabled === (i === 0));
    });
  }

  protected win(): void {
    if (this.finished) return;
    this.finished = true;
    playSound('win');
    markCleared(this.gameDef.id, this.groupId, this.levelIndex);
    const isLast = this.levelIndex >= this.getTotalLevels() - 1;
    showResultPanel(
      this,
      'win',
      {
        next: isLast ? undefined : () => this.startLevel(this.levelIndex + 1),
        retry: () => this.restartLevel(),
        back: () => this.goBack(),
      },
      { backLabel: this.backScene().label },
    );
  }

  protected lose(): void {
    if (this.finished) return;
    this.finished = true;
    playSound('lose');
    showResultPanel(
      this,
      'lose',
      { retry: () => this.restartLevel(), back: () => this.goBack() },
      {
        backLabel: this.backScene().label,
        ...(this.isEndless() ? { retryLabel: '再玩一次', subtitle: this.getResultText() } : {}),
      },
    );
  }

  /** 重啟場景：物件、計時器、tween、物理世界一併清除後重新 buildLevel */
  protected restartLevel(): void {
    this.startLevel(this.levelIndex);
  }

  private startLevel(levelIndex: number): void {
    this.scene.restart({ groupId: this.groupId, levelIndex });
  }

  /** 頂部列與結果面板「返回」按鈕的去處 */
  protected backScene(): { key: string; data?: object; label: string } {
    return { key: 'LobbyScene', label: '回大廳' };
  }

  private goBack(): void {
    const { key, data } = this.backScene();
    this.scene.start(key, data);
  }

  /** 關卡模式的頂部列中間文字 */
  protected getLevelText(): string {
    return `第 ${this.levelIndex + 1} / ${this.getTotalLevels()} 關`;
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

  /** 每關可復原次數 */
  protected undoLimit(): number {
    return Infinity;
  }

  /** 目前是否有可復原的步驟 */
  protected canUndo(): boolean {
    return true;
  }

  protected undo(): void {}

  goLobby(): void {
    this.scene.start('LobbyScene');
  }
}
