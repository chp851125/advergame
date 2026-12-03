import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { LobbyScene } from './scenes/LobbyScene';
import { PlaceholderScene } from './scenes/PlaceholderScene';
import { GAME_HEIGHT, GAME_WIDTH } from './core/Palette';
import { CrowdGatesScene } from './games/crowd-gates/CrowdGatesScene';

new Phaser.Game({
  type: Phaser.AUTO,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  parent: document.body,
  transparent: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, LobbyScene, PlaceholderScene, CrowdGatesScene],
});
