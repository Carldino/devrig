import * as Phaser from 'phaser';
import {
  LAB_WORLD_HEIGHT,
  LAB_WORLD_WIDTH,
  LabScene,
} from '@/game/scenes/LabScene';
import type { LabBridgeCallbacks } from '@/game/types';

export interface CreateNetworkLabGameResult {
  game: Phaser.Game;
  scene: LabScene;
}

/**
 * Factory creating a Phaser 3/4 WebGL/Canvas instance mounted cleanly inside
 * the provided DOM container with responsive FIT scaling.
 */
export function createNetworkLabGame(
  parent: HTMLElement,
  callbacks: LabBridgeCallbacks,
): CreateNetworkLabGameResult {
  const labScene = new LabScene(callbacks);

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: LAB_WORLD_WIDTH,
    height: LAB_WORLD_HEIGHT,
    backgroundColor: '#090d14',
    antialias: true,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: LAB_WORLD_WIDTH,
      height: LAB_WORLD_HEIGHT,
    },
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 0 },
        debug: false,
      },
    },
    input: {
      keyboard: true,
    },
    scene: [labScene],
  };

  const game = new Phaser.Game(config);
  return { game, scene: labScene };
}
