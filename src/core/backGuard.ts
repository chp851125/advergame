import Phaser from 'phaser';
import { BaseGameScene } from './BaseGameScene';
import { closeDialog, openDialog } from './dialog';

/** 攔截瀏覽器／手機的上一頁：在目前頁面上多墊一筆 history，不寫入任何儲存空間 */
export function installBackGuard(game: Phaser.Game): void {
  let leaving = false;

  if (history.state?.ad !== 'guard') history.replaceState({ ad: 'base' }, '');

  const arm = () => {
    if (!leaving && history.state?.ad !== 'guard') history.pushState({ ad: 'guard' }, '');
  };
  // 部分瀏覽器會忽略未經使用者操作就新增的紀錄，因此在點擊時才墊
  window.addEventListener('pointerup', arm, true);
  window.addEventListener('keydown', arm, true);
  window.addEventListener('pageshow', () => (leaving = false));

  const leavePage = (lobby: Phaser.Scene) => {
    leaving = true;
    history.go(-2);
    // 沒有更前面的頁面時 go() 不會有任何反應
    window.setTimeout(() => {
      if (!leaving) return;
      leaving = false;
      openDialog(lobby, { title: '沒有上一頁了', detail: '直接關閉分頁即可離開', cancelLabel: '知道了' });
    }, 1000);
  };

  const onBack = () => {
    // 視窗開著時再按一次上一頁，視為取消
    if (closeDialog()) return;
    const scene = game.scene.getScenes(true)[0];
    if (!scene) return;
    if (scene instanceof BaseGameScene) {
      openDialog(scene, { title: '要回到大廳嗎？', detail: '目前這一局的進度會消失', cancelLabel: '繼續玩',
        confirmLabel: '回大廳' }, () => scene.goLobby());
    } else if (scene.scene.key === 'LobbyScene') {
      openDialog(scene, { title: '確定要離開嗎？', detail: '離開後進度會重置', cancelLabel: '留下來',
        confirmLabel: '離開' }, () => leavePage(scene));
    } else if (scene.scene.key !== 'BootScene') {
      scene.scene.start('LobbyScene');
    }
  };

  window.addEventListener('popstate', () => {
    // state 為 guard 代表是「下一頁」，不處理
    if (leaving || history.state?.ad === 'guard') return;
    arm();
    onBack();
  });
}
