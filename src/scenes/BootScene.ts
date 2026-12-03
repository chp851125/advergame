import Phaser from 'phaser';
import { makeParticleTextures } from '../core/art';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    makeParticleTextures(this);
    this.scene.start('LobbyScene');
  }
}
