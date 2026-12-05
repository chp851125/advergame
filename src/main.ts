import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { ConfirmScene } from './scenes/ConfirmScene';
import { DifficultyScene } from './scenes/DifficultyScene';
import { LevelGridScene } from './scenes/LevelGridScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { LobbyScene } from './scenes/LobbyScene';
import { PlaceholderScene } from './scenes/PlaceholderScene';
import { GAME_HEIGHT, GAME_WIDTH } from './core/Palette';
import { installAudio } from './core/audio';
import { installBackGuard } from './core/backGuard';
import { installEscKey } from './core/escKey';
import { ArrowOutScene } from './games/arrow-out/ArrowOutScene';
import { BusJamScene } from './games/bus-jam/BusJamScene';
import { RopeUntangleScene } from './games/rope-untangle/RopeUntangleScene';
import { BlackholeScene } from './games/blackhole/BlackholeScene';
import { CrowdGatesScene } from './games/crowd-gates/CrowdGatesScene';
import { DrawShieldScene } from './games/draw-shield/DrawShieldScene';
import { NumberTowerScene } from './games/number-tower/NumberTowerScene';
import { ParkingJamScene }from './games/parking-jam/ParkingJamScene';
import { PinPullScene } from './games/pin-pull/PinPullScene';
import { PipeConnectScene } from './games/pipe-connect/PipeConnectScene';
import { ScrewBoxScene } from './games/screw-box/ScrewBoxScene';
import { ScrewPuzzleScene } from './games/screw-puzzle/ScrewPuzzleScene';
import { WaterSortScene } from './games/water-sort/WaterSortScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  parent: document.body,
  transparent: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [
    BootScene, LobbyScene, DifficultyScene, LevelSelectScene, LevelGridScene, PlaceholderScene,
    CrowdGatesScene, WaterSortScene, ParkingJamScene, PipeConnectScene, BlackholeScene,
    PinPullScene, NumberTowerScene, ScrewPuzzleScene, ScrewBoxScene,
    DrawShieldScene, ArrowOutScene, BusJamScene, RopeUntangleScene, ConfirmScene,
  ],
});

installBackGuard(game);
installEscKey(game);
installAudio();
