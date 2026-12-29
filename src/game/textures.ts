import * as Phaser from 'phaser';
import type { FacingDirection } from '@/game/types';

export const TEXTURE_KEYS = {
  FLOOR_TILE: 'lab_floor_tile',
  CABLE_TRAY_H: 'lab_cable_tray_h',
  CABLE_TRAY_V: 'lab_cable_tray_v',
  CABLE_TRAY_CORNER: 'lab_cable_tray_corner',
  SERVER_RACK_A: 'lab_server_rack_a',
  SERVER_RACK_B: 'lab_server_rack_b',
  WORKSTATION_EMPTY: 'lab_workstation_empty',
  WORKSTATION_READY: 'lab_workstation_ready',
  SWITCH_BENCH: 'lab_switch_bench',
  ROUTER_UNIT: 'lab_router_unit',
  WALL_JACK: 'lab_wall_jack',
  CABLE_BOX: 'lab_cable_box',
} as const;

export function engineerTextureKey(
  direction: FacingDirection,
  frame: 0 | 1 | 2,
): string {
  return `lab_engineer_${direction}_${frame}`;
}

function createOffscreenGraphics(
  scene: Phaser.Scene,
): Phaser.GameObjects.Graphics {
  return scene.make.graphics({ x: 0, y: 0 }, false);
}

function generateFloorTile(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEXTURE_KEYS.FLOOR_TILE)) return;
  const g = createOffscreenGraphics(scene);

  // Dark slate raised server-room tile (64x64)
  g.fillStyle(0x0c1118, 1);
  g.fillRect(0, 0, 64, 64);

  // Subtle matte tile face
  g.fillStyle(0x0f1621, 1);
  g.fillRect(1, 1, 62, 62);

  // Top-left bevel highlight & bottom-right seam
  g.lineStyle(1, 0x1a2434, 0.9);
  g.strokeRect(0.5, 0.5, 63, 63);

  // Micro perforated airflow / tile fastener dimples in corners
  g.fillStyle(0x1f2b3e, 0.85);
  g.fillCircle(6, 6, 1.2);
  g.fillCircle(58, 6, 1.2);
  g.fillCircle(6, 58, 1.2);
  g.fillCircle(58, 58, 1.2);

  g.generateTexture(TEXTURE_KEYS.FLOOR_TILE, 64, 64);
  g.destroy();
}

function generateCableTrays(scene: Phaser.Scene): void {
  if (!scene.textures.exists(TEXTURE_KEYS.CABLE_TRAY_H)) {
    const g = createOffscreenGraphics(scene);
    g.fillStyle(0x080c12, 1);
    g.fillRect(0, 0, 64, 22);
    g.lineStyle(1, 0x263449, 1);
    g.strokeRect(0, 0.5, 64, 21);

    // Sub-floor fiber/copper lines visible inside channel grate
    g.fillStyle(0x0ea5e9, 0.45);
    g.fillRect(0, 7, 64, 2);
    g.fillStyle(0x10b981, 0.5);
    g.fillRect(0, 13, 64, 2);

    // Transverse grate ribs + subtle amber safety edge ticks
    g.fillStyle(0x182231, 0.92);
    for (let x = 4; x < 64; x += 10) {
      g.fillRect(x, 2, 4, 18);
    }
    g.fillStyle(0xf59e0b, 0.55);
    g.fillRect(6, 1, 8, 1.5);
    g.fillRect(38, 1, 8, 1.5);
    g.fillRect(6, 19.5, 8, 1.5);
    g.fillRect(38, 19.5, 8, 1.5);

    g.generateTexture(TEXTURE_KEYS.CABLE_TRAY_H, 64, 22);
    g.destroy();
  }

  if (!scene.textures.exists(TEXTURE_KEYS.CABLE_TRAY_V)) {
    const g = createOffscreenGraphics(scene);
    g.fillStyle(0x080c12, 1);
    g.fillRect(0, 0, 22, 64);
    g.lineStyle(1, 0x263449, 1);
    g.strokeRect(0.5, 0, 21, 64);

    g.fillStyle(0x0ea5e9, 0.45);
    g.fillRect(7, 0, 2, 64);
    g.fillStyle(0x10b981, 0.5);
    g.fillRect(13, 0, 2, 64);

    g.fillStyle(0x182231, 0.92);
    for (let y = 4; y < 64; y += 10) {
      g.fillRect(2, y, 18, 4);
    }
    g.fillStyle(0xf59e0b, 0.55);
    g.fillRect(1, 6, 1.5, 8);
    g.fillRect(1, 38, 1.5, 8);
    g.fillRect(19.5, 6, 1.5, 8);
    g.fillRect(19.5, 38, 1.5, 8);

    g.generateTexture(TEXTURE_KEYS.CABLE_TRAY_V, 22, 64);
    g.destroy();
  }

  if (!scene.textures.exists(TEXTURE_KEYS.CABLE_TRAY_CORNER)) {
    const g = createOffscreenGraphics(scene);
    g.fillStyle(0x111824, 1);
    g.fillRect(0, 0, 24, 24);
    g.lineStyle(1.5, 0x2e3f59, 1);
    g.strokeRect(1, 1, 22, 22);
    g.fillStyle(0xf59e0b, 0.7);
    g.fillCircle(6, 6, 1.5);
    g.fillCircle(18, 6, 1.5);
    g.fillCircle(6, 18, 1.5);
    g.fillCircle(18, 18, 1.5);
    g.generateTexture(TEXTURE_KEYS.CABLE_TRAY_CORNER, 24, 24);
    g.destroy();
  }
}

function generateServerRackPair(scene: Phaser.Scene): void {
  const variants: Array<{ key: string; phase: 0 | 1 }> = [
    { key: TEXTURE_KEYS.SERVER_RACK_A, phase: 0 },
    { key: TEXTURE_KEYS.SERVER_RACK_B, phase: 1 },
  ];

  for (const { key, phase } of variants) {
    if (scene.textures.exists(key)) continue;
    const g = createOffscreenGraphics(scene);

    // Drop shadow
    g.fillStyle(0x030508, 0.55);
    g.fillRoundedRect(4, 6, 86, 64, 7);

    // Main 42U brushed gunmetal cabinet (88x66)
    g.fillStyle(0x151d2a, 1);
    g.fillRoundedRect(0, 0, 86, 64, 6);
    g.lineStyle(2, 0x33435c, 1);
    g.strokeRoundedRect(1, 1, 84, 62, 6);

    // Top dual exhaust fan grilles
    for (const cx of [26, 60]) {
      g.fillStyle(0x090d14, 1);
      g.fillCircle(cx, 24, 13);
      g.lineStyle(1.5, 0x263449, 1);
      g.strokeCircle(cx, 24, 13);
      g.lineStyle(1, 0x1e293b, 0.9);
      g.strokeCircle(cx, 24, 8);
      g.fillStyle(0x334155, 1);
      g.fillCircle(cx, 24, 3);
    }

    // Front perforated blade bezel (bottom edge facing player)
    g.fillStyle(0x0a0f17, 1);
    g.fillRoundedRect(6, 44, 74, 15, 3);
    g.lineStyle(1, 0x253247, 1);
    g.strokeRoundedRect(6, 44, 74, 15, 3);

    // Server blade slots & blinking emerald/amber status LEDs
    g.fillStyle(0x1e293b, 1);
    g.fillRect(10, 47, 42, 3);
    g.fillRect(10, 53, 42, 3);

    const led1 = phase === 0 ? 0x34d399 : 0x10b981;
    const led2 = phase === 0 ? 0xf59e0b : 0x38bdf8;
    const led3 = phase === 0 ? 0x065f46 : 0x34d399;

    g.fillStyle(led1, 1);
    g.fillCircle(60, 48.5, 2);
    g.fillStyle(led2, 1);
    g.fillCircle(67, 48.5, 2);
    g.fillStyle(led3, 1);
    g.fillCircle(74, 48.5, 2);

    g.fillStyle(phase === 0 ? 0x38bdf8 : 0x34d399, 1);
    g.fillCircle(60, 54.5, 1.8);
    g.fillStyle(phase === 0 ? 0x34d399 : 0xf59e0b, 1);
    g.fillCircle(67, 54.5, 1.8);

    g.generateTexture(key, 90, 70);
    g.destroy();
  }
}

function generateWorkstationDesks(scene: Phaser.Scene): void {
  const variants: Array<{ key: string; built: boolean }> = [
    { key: TEXTURE_KEYS.WORKSTATION_EMPTY, built: false },
    { key: TEXTURE_KEYS.WORKSTATION_READY, built: true },
  ];

  for (const { key, built } of variants) {
    if (scene.textures.exists(key)) continue;
    const g = createOffscreenGraphics(scene);

    // Desk drop shadow
    g.fillStyle(0x030508, 0.5);
    g.fillRoundedRect(4, 6, 154, 74, 10);

    // Matte dark walnut / gunmetal studio desk surface
    g.fillStyle(0x1b2230, 1);
    g.fillRoundedRect(0, 0, 154, 72, 9);
    // Warm dark wood inlay top
    g.fillStyle(0x231d1a, 0.85);
    g.fillRoundedRect(3, 3, 148, 66, 7);
    g.lineStyle(2, 0x38465e, 1);
    g.strokeRoundedRect(1, 1, 152, 70, 9);

    // Extended desk mat
    g.fillStyle(0x0d121b, 1);
    g.fillRoundedRect(16, 32, 88, 32, 5);
    g.lineStyle(1, 0x1f2b3d, 1);
    g.strokeRoundedRect(16, 32, 88, 32, 5);

    // Ultrawide studio monitor + aluminum stand
    g.fillStyle(0x334155, 1);
    g.fillRoundedRect(46, 8, 28, 7, 2);
    g.fillStyle(0x090d14, 1);
    g.fillRoundedRect(20, 11, 80, 16, 3);
    g.lineStyle(1.5, built ? 0x34d399 : 0x475569, built ? 0.9 : 0.7);
    g.strokeRoundedRect(20, 11, 80, 16, 3);

    if (built) {
      // Soft emerald/cyan terminal glow on screen + forward light spill
      g.fillStyle(0x064e3b, 0.9);
      g.fillRect(23, 14, 74, 10);
      g.fillStyle(0x34d399, 0.95);
      g.fillRect(26, 16, 26, 2);
      g.fillStyle(0x38bdf8, 0.85);
      g.fillRect(26, 20, 42, 2);
      g.fillStyle(0x34d399, 0.12);
      g.fillRoundedRect(22, 28, 76, 12, 4);
    } else {
      // Standby amber LED dot
      g.fillStyle(0x111827, 1);
      g.fillRect(23, 14, 74, 10);
      g.fillStyle(0xf59e0b, 0.9);
      g.fillCircle(93, 22, 1.5);
    }

    // Tenkeyless mechanical keyboard
    g.fillStyle(0x1e293b, 1);
    g.fillRoundedRect(28, 40, 46, 16, 3);
    g.fillStyle(0x475569, 1);
    for (let row = 0; row < 3; row++) {
      g.fillRect(31, 43 + row * 4, 40, 2);
    }

    // Wireless ergonomic mouse
    g.fillStyle(0x334155, 1);
    g.fillRoundedRect(84, 43, 11, 15, 5);
    g.fillStyle(0x38bdf8, 0.8);
    g.fillRect(89, 45, 1.5, 4);

    // Right-hand PC Tower mount on desk
    if (built) {
      g.fillStyle(0x0f172a, 1);
      g.fillRoundedRect(114, 10, 30, 52, 5);
      g.lineStyle(1.8, 0x34d399, 0.85);
      g.strokeRoundedRect(114, 10, 30, 52, 5);
      // Tempered glass top RGB lightbar & fan vent
      g.fillStyle(0x34d399, 0.9);
      g.fillRect(118, 15, 4, 42);
      g.fillStyle(0x38bdf8, 0.75);
      g.fillRect(125, 18, 14, 14);
      g.fillStyle(0x1e293b, 1);
      g.fillRect(125, 36, 14, 20);
    } else {
      // Dashed empty chassis footprint
      g.fillStyle(0x0b0f17, 0.75);
      g.fillRoundedRect(114, 10, 30, 52, 5);
      g.lineStyle(1.5, 0xf59e0b, 0.55);
      g.strokeRoundedRect(114, 10, 30, 52, 5);
      g.fillStyle(0xf59e0b, 0.7);
      g.fillRect(128, 31, 2, 10);
      g.fillRect(124, 35, 10, 2);
    }

    g.generateTexture(key, 158, 80);
    g.destroy();
  }
}

function generateSwitchBench(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEXTURE_KEYS.SWITCH_BENCH)) return;
  const g = createOffscreenGraphics(scene);

  // Shadow & slate equipment table (126x64)
  g.fillStyle(0x030508, 0.5);
  g.fillRoundedRect(4, 5, 122, 60, 8);

  g.fillStyle(0x141c28, 1);
  g.fillRoundedRect(0, 0, 122, 60, 8);
  g.lineStyle(2, 0x2d3d56, 1);
  g.strokeRoundedRect(1, 1, 120, 58, 8);

  // 1U Managed Gigabit Switch Chassis
  g.fillStyle(0x0b1018, 1);
  g.fillRoundedRect(10, 12, 102, 38, 5);
  g.lineStyle(1.6, 0x38bdf8, 0.7);
  g.strokeRoundedRect(10, 12, 102, 38, 5);

  // Rack mounting ears
  g.fillStyle(0x334155, 1);
  g.fillRect(6, 16, 4, 30);
  g.fillRect(112, 16, 4, 30);

  // Top cooling vents
  g.fillStyle(0x162030, 1);
  for (let x = 16; x < 74; x += 8) {
    g.fillRect(x, 17, 5, 10);
  }
  // SFP uplink cage
  g.fillStyle(0x1e293b, 1);
  g.fillRect(92, 17, 14, 10);

  // 8 visible front RJ45 switchports + tiny status LEDs
  for (let port = 0; port < 8; port++) {
    const px = 16 + port * 11;
    g.fillStyle(0x1e293b, 1);
    g.fillRect(px, 34, 8, 11);
    g.fillStyle(0x05070b, 1);
    g.fillRect(px + 1.5, 36, 5, 7);
    // Port status LED (amber standby ready for Step 3 cables)
    g.fillStyle(port === 0 ? 0x38bdf8 : 0x475569, 1);
    g.fillCircle(px + 4, 31.5, 1.3);
  }

  g.generateTexture(TEXTURE_KEYS.SWITCH_BENCH, 126, 65);
  g.destroy();
}

function generateRouterUnit(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEXTURE_KEYS.ROUTER_UNIT)) return;
  const g = createOffscreenGraphics(scene);

  // Shadow & telecom pedestal (106x64)
  g.fillStyle(0x030508, 0.5);
  g.fillRoundedRect(4, 5, 102, 60, 8);

  g.fillStyle(0x141c28, 1);
  g.fillRoundedRect(0, 0, 102, 60, 8);
  g.lineStyle(2, 0x2d3d56, 1);
  g.strokeRoundedRect(1, 1, 100, 58, 8);

  // Dual angled dipole antennas
  g.lineStyle(3.5, 0x334155, 1);
  g.lineBetween(24, 14, 12, 3);
  g.lineBetween(78, 14, 90, 3);
  g.fillStyle(0xf59e0b, 0.9);
  g.fillCircle(12, 3, 2);
  g.fillCircle(90, 3, 2);

  // Edge Router appliance chassis
  g.fillStyle(0x0c121b, 1);
  g.fillRoundedRect(16, 14, 70, 36, 6);
  g.lineStyle(1.6, 0xf59e0b, 0.75);
  g.strokeRoundedRect(16, 14, 70, 36, 6);

  // Diagonal heat dissipation slats
  g.lineStyle(1.5, 0x1e293b, 1);
  for (let x = 24; x <= 56; x += 7) {
    g.lineBetween(x, 20, x + 6, 32);
  }

  // WAN Fiber & LAN RJ45 status LEDs
  g.fillStyle(0x34d399, 1);
  g.fillCircle(26, 42, 2.2); // PWR
  g.fillStyle(0x34d399, 1);
  g.fillCircle(35, 42, 2.2); // WAN Fiber UP
  g.fillStyle(0xf59e0b, 1);
  g.fillCircle(44, 42, 2.2); // LAN0 Standby
  g.fillStyle(0x38bdf8, 1);
  g.fillCircle(53, 42, 2.2); // MGMT

  // WAN & LAN port housings
  g.fillStyle(0x0284c7, 1);
  g.fillRect(64, 37, 8, 9);
  g.fillStyle(0x334155, 1);
  g.fillRect(74, 37, 8, 9);

  g.generateTexture(TEXTURE_KEYS.ROUTER_UNIT, 106, 65);
  g.destroy();
}

function generateWallJackAndCableBox(scene: Phaser.Scene): void {
  if (!scene.textures.exists(TEXTURE_KEYS.WALL_JACK)) {
    const g = createOffscreenGraphics(scene);
    // Brushed aluminum dual-keystone wall faceplate (52x26)
    g.fillStyle(0x334155, 1);
    g.fillRoundedRect(0, 0, 52, 26, 4);
    g.lineStyle(1.5, 0x64748b, 1);
    g.strokeRoundedRect(1, 1, 50, 24, 4);

    // Label strip
    g.fillStyle(0x0f172a, 1);
    g.fillRect(8, 4, 36, 5);
    g.fillStyle(0x38bdf8, 0.9);
    g.fillRect(10, 5.5, 14, 2);

    // Dual RJ45 keystone jacks
    for (const jx of [11, 29]) {
      g.fillStyle(0x090d14, 1);
      g.fillRect(jx, 12, 12, 10);
      g.lineStyle(1, 0x38bdf8, 0.75);
      g.strokeRect(jx, 12, 12, 10);
    }

    g.generateTexture(TEXTURE_KEYS.WALL_JACK, 52, 26);
    g.destroy();
  }

  if (!scene.textures.exists(TEXTURE_KEYS.CABLE_BOX)) {
    const g = createOffscreenGraphics(scene);
    // Drop shadow
    g.fillStyle(0x030508, 0.5);
    g.fillRoundedRect(3, 4, 64, 54, 7);

    // Industrial parts crate (64x54)
    g.fillStyle(0x161f2d, 1);
    g.fillRoundedRect(0, 0, 64, 54, 7);
    g.lineStyle(2, 0x3b4d6b, 1);
    g.strokeRoundedRect(1, 1, 62, 52, 7);

    // Recessed crate interior
    g.fillStyle(0x090d14, 1);
    g.fillRoundedRect(6, 6, 52, 42, 4);

    // Coiled Cat6 RJ45 patch cables (emerald, cyan, amber)
    g.lineStyle(3, 0x10b981, 0.95);
    g.strokeCircle(23, 25, 11);
    g.lineStyle(3, 0x38bdf8, 0.95);
    g.strokeCircle(39, 24, 10);
    g.lineStyle(2.8, 0xf59e0b, 0.95);
    g.strokeCircle(31, 32, 9);

    // Translucent RJ45 snagless connector tips
    g.fillStyle(0xe2e8f0, 0.95);
    g.fillRect(14, 12, 5, 4);
    g.fillRect(44, 13, 5, 4);
    g.fillRect(28, 40, 5, 4);

    g.generateTexture(TEXTURE_KEYS.CABLE_BOX, 68, 58);
    g.destroy();
  }
}

function generateEngineerSprites(scene: Phaser.Scene): void {
  const directions: FacingDirection[] = ['down', 'up', 'left', 'right'];
  const frames: Array<0 | 1 | 2> = [0, 1, 2];

  for (const dir of directions) {
    for (const frame of frames) {
      const key = engineerTextureKey(dir, frame);
      if (scene.textures.exists(key)) continue;

      const g = createOffscreenGraphics(scene);
      const cx = 24;
      const cy = 25;
      const stride = frame === 0 ? 0 : frame === 1 ? -3.5 : 3.5;
      const bob = frame === 0 ? 0 : -1;

      // Soft ground contact shadow
      g.fillStyle(0x020408, 0.48);
      g.fillEllipse(cx, 39, 24, 10);

      // Boots / stride animation
      g.fillStyle(0x0f172a, 1);
      if (dir === 'down' || dir === 'up') {
        g.fillRoundedRect(cx - 9, 31 + stride * 0.7, 7, 8, 3);
        g.fillRoundedRect(cx + 2, 31 - stride * 0.7, 7, 8, 3);
      } else {
        g.fillRoundedRect(cx - 4 + stride, 32, 8, 7, 3);
        g.fillRoundedRect(cx - 4 - stride, 31, 8, 7, 3);
      }

      // Studio tech vest / charcoal hoodie torso
      g.fillStyle(0x1e293b, 1);
      if (dir === 'left' || dir === 'right') {
        g.fillRoundedRect(cx - 9, cy - 3 + bob, 18, 17, 7);
      } else {
        g.fillRoundedRect(cx - 12, cy - 3 + bob, 24, 17, 7);
      }
      g.lineStyle(1.5, 0x334155, 1);
      if (dir === 'left' || dir === 'right') {
        g.strokeRoundedRect(cx - 9, cy - 3 + bob, 18, 17, 7);
      } else {
        g.strokeRoundedRect(cx - 12, cy - 3 + bob, 24, 17, 7);
      }

      // Emerald engineer lanyard / badge accent on front, hoodie seam on back
      if (dir === 'down') {
        g.lineStyle(1.6, 0x10b981, 0.95);
        g.lineBetween(cx - 4, cy - 1 + bob, cx, cy + 7 + bob);
        g.lineBetween(cx + 4, cy - 1 + bob, cx, cy + 7 + bob);
        g.fillStyle(0x34d399, 1);
        g.fillRoundedRect(cx - 3, cy + 7 + bob, 6, 4, 1);
      } else if (dir === 'up') {
        g.fillStyle(0x0f172a, 1);
        g.fillRoundedRect(cx - 8, cy - 2 + bob, 16, 7, 4);
      }

      // Swinging arms
      g.fillStyle(0x263449, 1);
      if (dir === 'down' || dir === 'up') {
        g.fillRoundedRect(cx - 16, cy - 1 - stride * 0.5 + bob, 5, 13, 2.5);
        g.fillRoundedRect(cx + 11, cy - 1 + stride * 0.5 + bob, 5, 13, 2.5);
      } else {
        const armShift = dir === 'right' ? stride * 0.7 : -stride * 0.7;
        g.fillRoundedRect(cx - 3 + armShift, cy + bob, 6, 13, 3);
      }

      // Head & hair
      const headY = cy - 9 + bob;
      g.fillStyle(0xe2c2a8, 1);
      g.fillCircle(cx, headY, 8.5);

      // Dark styled hair cap oriented by facing direction
      g.fillStyle(0x0f172a, 1);
      if (dir === 'up') {
        g.fillCircle(cx, headY, 8.8);
      } else if (dir === 'down') {
        g.fillEllipse(cx, headY - 3.5, 17.5, 10);
        // Subtle eyes
        g.fillStyle(0x0f172a, 1);
        g.fillCircle(cx - 3, headY + 1, 1.2);
        g.fillCircle(cx + 3, headY + 1, 1.2);
      } else if (dir === 'left') {
        g.fillEllipse(cx + 2, headY - 2, 15, 14);
        g.fillCircle(cx - 4.5, headY + 0.8, 1.2);
      } else {
        g.fillEllipse(cx - 2, headY - 2, 15, 14);
        g.fillCircle(cx + 4.5, headY + 0.8, 1.2);
      }

      // Studio headset band + cyan earcups
      g.lineStyle(2, 0x475569, 1);
      g.strokeEllipse(cx, headY - 2, 18, 13);
      g.fillStyle(0x38bdf8, 1);
      if (dir === 'down' || dir === 'up') {
        g.fillRoundedRect(cx - 10.5, headY - 3, 3, 6, 1.5);
        g.fillRoundedRect(cx + 7.5, headY - 3, 3, 6, 1.5);
      } else if (dir === 'left') {
        g.fillRoundedRect(cx - 2, headY - 3, 4, 6, 1.5);
        g.lineStyle(1.4, 0x34d399, 1);
        g.lineBetween(cx - 1, headY + 2, cx - 7, headY + 4);
      } else {
        g.fillRoundedRect(cx - 2, headY - 3, 4, 6, 1.5);
        g.lineStyle(1.4, 0x34d399, 1);
        g.lineBetween(cx + 1, headY + 2, cx + 7, headY + 4);
      }

      g.generateTexture(key, 48, 48);
      g.destroy();
    }
  }
}

/**
 * Procedurally generates all 2D Top-Down Network Lab textures & walk-cycle animations.
 * Safe to invoke multiple times across remounts.
 */
export function ensureLabTexturesAndAnims(scene: Phaser.Scene): void {
  generateFloorTile(scene);
  generateCableTrays(scene);
  generateServerRackPair(scene);
  generateWorkstationDesks(scene);
  generateSwitchBench(scene);
  generateRouterUnit(scene);
  generateWallJackAndCableBox(scene);
  generateEngineerSprites(scene);

  const directions: FacingDirection[] = ['down', 'up', 'left', 'right'];
  for (const dir of directions) {
    const walkKey = `engineer_walk_${dir}`;
    if (!scene.anims.exists(walkKey)) {
      scene.anims.create({
        key: walkKey,
        frames: [
          { key: engineerTextureKey(dir, 1) },
          { key: engineerTextureKey(dir, 0) },
          { key: engineerTextureKey(dir, 2) },
          { key: engineerTextureKey(dir, 0) },
        ],
        frameRate: 9,
        repeat: -1,
      });
    }
  }

  if (!scene.anims.exists('rack_led_blink')) {
    scene.anims.create({
      key: 'rack_led_blink',
      frames: [
        { key: TEXTURE_KEYS.SERVER_RACK_A },
        { key: TEXTURE_KEYS.SERVER_RACK_B },
      ],
      frameRate: 1.6,
      repeat: -1,
    });
  }
}
