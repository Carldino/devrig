import * as Phaser from 'phaser';
import {
  engineerTextureKey,
  ensureLabTexturesAndAnims,
  TEXTURE_KEYS,
} from '@/game/textures';
import {
  LAB_DEVICES,
  type FacingDirection,
  type LabBridgeCallbacks,
  type LabDeviceId,
  type LabDeviceInfo,
} from '@/game/types';
import { validateBuild } from '@/lib/compatibility';
import { useGameStore } from '@/store/useGameStore';

export const LAB_WORLD_WIDTH = 960;
export const LAB_WORLD_HEIGHT = 640;

const PLAYER_SPEED = 205;

interface InteractiveStation {
  info: LabDeviceInfo;
  x: number;
  y: number;
  haloWidth: number;
  haloHeight: number;
  interactRadius: number;
  halo: Phaser.GameObjects.Graphics;
  tagPill: Phaser.GameObjects.Container;
}

interface WasdKeys {
  W: Phaser.Input.Keyboard.Key;
  A: Phaser.Input.Keyboard.Key;
  S: Phaser.Input.Keyboard.Key;
  D: Phaser.Input.Keyboard.Key;
  E: Phaser.Input.Keyboard.Key;
  SPACE: Phaser.Input.Keyboard.Key;
}

export class LabScene extends Phaser.Scene {
  private callbacks: LabBridgeCallbacks;
  private player!: Phaser.Physics.Arcade.Sprite;
  private workstationSprite!: Phaser.GameObjects.Image;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: WasdKeys;
  private stations: InteractiveStation[] = [];
  private activeNearbyId: LabDeviceId | null = null;
  private facing: FacingDirection = 'down';
  private interactionLocked = false;
  private isDestroyed = false;
  private lastRigReadyState = false;
  private unsubscribeStore?: () => void;

  constructor(callbacks: LabBridgeCallbacks) {
    super({ key: 'LabScene' });
    this.callbacks = callbacks;
  }

  public setCallbacks(callbacks: LabBridgeCallbacks): void {
    this.callbacks = callbacks;
  }

  public setInteractionLocked(locked: boolean): void {
    this.interactionLocked = locked;
    if (this.isDestroyed || !this.sys) {
      return;
    }

    if (locked && this.player?.active && this.player.body) {
      this.player.setVelocity(0, 0);
      this.player.anims?.stop();
      const idleKey = engineerTextureKey(this.facing, 0);
      if (this.textures?.exists(idleKey)) {
        this.player.setTexture(idleKey);
      }
    }

    const keyboard = this.input?.keyboard;
    if (keyboard && keyboard.manager) {
      keyboard.enabled = !locked;
      if (locked) {
        keyboard.resetKeys();
      }
    }
  }

  public triggerNearbyInspection(): void {
    if (this.interactionLocked || !this.activeNearbyId) return;
    const station = this.stations.find((s) => s.info.id === this.activeNearbyId);
    if (station) {
      this.callbacks.onInspectDevice(station.info);
    }
  }

  public create(): void {
    this.isDestroyed = false;
    this.stations = [];
    this.activeNearbyId = null;

    ensureLabTexturesAndAnims(this);

    this.physics.world.setBounds(44, 68, LAB_WORLD_WIDTH - 88, LAB_WORLD_HEIGHT - 108);

    this.drawRoomArchitecture();

    const obstacles = this.physics.add.staticGroup();
    this.buildLabStationsAndColliders(obstacles);

    // Spawn walkable engineer character in the center aisle
    this.player = this.physics.add.sprite(480, 395, engineerTextureKey('down', 0));
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(30);

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(22, 16);
    body.setOffset(13, 25);

    this.physics.add.collider(this.player, obstacles);

    // Keyboard input setup (avoid global browser key hijacking outside canvas life)
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.wasd = {
        W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
        A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
        S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
        D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
        E: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, false),
        SPACE: this.input.keyboard.addKey(
          Phaser.Input.Keyboard.KeyCodes.SPACE,
          false,
        ),
      };
    }

    // Subscribe directly to Zustand store so the Workstation desk sprite reflects live rig state
    this.syncWorkstationTexture();
    this.unsubscribeStore = useGameStore.subscribe(() => {
      this.syncWorkstationTexture();
    });

    // Apply any lock state requested before create() finished running
    if (this.interactionLocked) {
      this.setInteractionLocked(true);
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cleanupScene(false);
    });
    this.events.once(Phaser.Scenes.Events.DESTROY, () => {
      this.cleanupScene(true);
    });
  }

  public update(time: number): void {
    if (this.isDestroyed || !this.player?.active || !this.player.body) return;

    if (this.interactionLocked) {
      this.player.setVelocity(0, 0);
      return;
    }

    this.handlePlayerMovement();
    this.updateProximityAndHalos(time);

    if (
      this.activeNearbyId &&
      this.wasd &&
      (Phaser.Input.Keyboard.JustDown(this.wasd.E) ||
        Phaser.Input.Keyboard.JustDown(this.wasd.SPACE))
    ) {
      const station = this.stations.find(
        (s) => s.info.id === this.activeNearbyId,
      );
      if (station) {
        this.callbacks.onInspectDevice(station.info);
      }
    }
  }

  private cleanupScene(isDestroying: boolean): void {
    this.isDestroyed = true;

    if (this.unsubscribeStore) {
      this.unsubscribeStore();
      this.unsubscribeStore = undefined;
    }

    // Only clear key captures during SHUTDOWN while KeyboardPlugin.manager is still alive.
    // During DESTROY, Phaser's InputPlugin/KeyboardPlugin teardown may have already nulled `manager`.
    const keyboard = this.input?.keyboard;
    if (!isDestroying && keyboard && keyboard.manager) {
      keyboard.clearCaptures();
    }

    this.cursors = undefined;
    this.wasd = undefined;
    this.stations = [];
    this.activeNearbyId = null;
  }

  private isWorkstationRigPresent(): boolean {
    const { installedParts } = useGameStore.getState();
    const installedCount = Object.values(installedParts).filter(Boolean).length;
    if (installedCount === 0) return false;
    return validateBuild(installedParts).isBootable || installedCount >= 4;
  }

  private syncWorkstationTexture(): void {
    if (
      this.isDestroyed ||
      !this.sys ||
      !this.workstationSprite ||
      !this.workstationSprite.active ||
      !this.workstationSprite.scene
    ) {
      return;
    }
    const hasRig = this.isWorkstationRigPresent();
    if (hasRig !== this.lastRigReadyState) {
      const nextKey = hasRig
        ? TEXTURE_KEYS.WORKSTATION_READY
        : TEXTURE_KEYS.WORKSTATION_EMPTY;
      if (this.textures?.exists(nextKey)) {
        this.lastRigReadyState = hasRig;
        this.workstationSprite.setTexture(nextKey);
      }
    }
  }

  private drawRoomArchitecture(): void {
    // Raised server-room floor grid
    this.add
      .tileSprite(
        LAB_WORLD_WIDTH / 2,
        LAB_WORLD_HEIGHT / 2,
        LAB_WORLD_WIDTH,
        LAB_WORLD_HEIGHT,
        TEXTURE_KEYS.FLOOR_TILE,
      )
      .setDepth(0);

    // Subtle floor zone markings (Cold Aisle / Patch Zone / Engineering Desk Zone)
    const zoneGraphics = this.add.graphics().setDepth(1);

    // Server Cold-Aisle zone frame (Top-Left)
    zoneGraphics.lineStyle(1.5, 0x10b981, 0.22);
    zoneGraphics.fillStyle(0x10b981, 0.03);
    zoneGraphics.fillRoundedRect(64, 88, 250, 165, 10);
    zoneGraphics.strokeRoundedRect(64, 88, 250, 165, 10);

    // Telecom & Core Switching Zone (Top-Right)
    zoneGraphics.lineStyle(1.5, 0x38bdf8, 0.22);
    zoneGraphics.fillStyle(0x38bdf8, 0.03);
    zoneGraphics.fillRoundedRect(540, 88, 356, 175, 10);
    zoneGraphics.strokeRoundedRect(540, 88, 356, 175, 10);

    // Engineer Desk Bay (Bottom-Left)
    zoneGraphics.lineStyle(1.5, 0x64748b, 0.22);
    zoneGraphics.fillStyle(0x94a3b8, 0.025);
    zoneGraphics.fillRoundedRect(92, 412, 270, 168, 10);
    zoneGraphics.strokeRoundedRect(92, 412, 270, 168, 10);

    // Floor cable channel runs linking Workstation -> Wall Jack -> Core Switch -> Router -> Racks
    this.add
      .tileSprite(480, 290, 620, 22, TEXTURE_KEYS.CABLE_TRAY_H)
      .setDepth(2);
    this.add
      .tileSprite(226, 376, 22, 154, TEXTURE_KEYS.CABLE_TRAY_V)
      .setDepth(2);
    this.add
      .tileSprite(648, 232, 22, 96, TEXTURE_KEYS.CABLE_TRAY_V)
      .setDepth(2);
    this.add
      .tileSprite(426, 186, 22, 190, TEXTURE_KEYS.CABLE_TRAY_V)
      .setDepth(2);

    this.add.image(226, 290, TEXTURE_KEYS.CABLE_TRAY_CORNER).setDepth(3);
    this.add.image(426, 290, TEXTURE_KEYS.CABLE_TRAY_CORNER).setDepth(3);
    this.add.image(648, 290, TEXTURE_KEYS.CABLE_TRAY_CORNER).setDepth(3);

    // Outer structural room walls & matte glass studio partitions
    const wallGraphics = this.add.graphics().setDepth(4);

    // Top north header wall (height 68)
    wallGraphics.fillStyle(0x111824, 1);
    wallGraphics.fillRect(0, 0, LAB_WORLD_WIDTH, 68);
    wallGraphics.fillStyle(0x182233, 1);
    wallGraphics.fillRect(24, 18, LAB_WORLD_WIDTH - 48, 46);
    // Brushed baseboard & emerald/cyan architectural light strip
    wallGraphics.fillStyle(0x28364d, 1);
    wallGraphics.fillRect(24, 62, LAB_WORLD_WIDTH - 48, 6);
    wallGraphics.fillStyle(0x10b981, 0.45);
    wallGraphics.fillRect(44, 66, 280, 2);
    wallGraphics.fillStyle(0x38bdf8, 0.45);
    wallGraphics.fillRect(530, 66, 386, 2);

    // Glass partition window mullions along north wall
    wallGraphics.fillStyle(0x0b121c, 0.95);
    for (const wx of [340, 495]) {
      wallGraphics.fillRoundedRect(wx, 24, 130, 30, 4);
      wallGraphics.lineStyle(1.5, 0x2c3d57, 1);
      wallGraphics.strokeRoundedRect(wx, 24, 130, 30, 4);
    }

    // Perimeter side & bottom walls
    wallGraphics.fillStyle(0x101723, 1);
    wallGraphics.fillRect(0, 0, 40, LAB_WORLD_HEIGHT);
    wallGraphics.fillRect(LAB_WORLD_WIDTH - 40, 0, 40, LAB_WORLD_HEIGHT);
    wallGraphics.fillRect(0, LAB_WORLD_HEIGHT - 36, LAB_WORLD_WIDTH, 36);

    wallGraphics.lineStyle(2, 0x29384f, 1);
    wallGraphics.strokeRect(40, 68, LAB_WORLD_WIDTH - 80, LAB_WORLD_HEIGHT - 104);

    // Subtle floor stencil typography (modern sans/mono)
    const stencilStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: '10px',
      color: '#475569',
    };
    this.add.text(76, 96, 'ZONE A // SERVER RACKS', stencilStyle).setDepth(2);
    this.add
      .text(554, 96, 'ZONE B // CORE SWITCHING & WAN', stencilStyle)
      .setDepth(2);
    this.add
      .text(106, 560, 'ZONE C // ENGINEER WORKSTATION', stencilStyle)
      .setDepth(2);
  }

  private addStaticColliderBox(
    group: Phaser.Physics.Arcade.StaticGroup,
    cx: number,
    cy: number,
    width: number,
    height: number,
  ): void {
    const zone = this.add.rectangle(cx, cy, width, height, 0x000000, 0);
    this.physics.add.existing(zone, true);
    group.add(zone);
  }

  private registerInteractiveStation(config: {
    id: LabDeviceId;
    x: number;
    y: number;
    haloWidth: number;
    haloHeight: number;
    interactRadius: number;
    labelOffsetY: number;
  }): void {
    const info = LAB_DEVICES[config.id];
    const halo = this.add.graphics().setDepth(9);

    const pillBg = this.add.graphics();
    const labelText = this.add.text(0, 0, info.code, {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#e2e8f0',
    });
    labelText.setOrigin(0.5, 0.5);

    const padX = 14;
    const w = Math.max(48, labelText.width + padX);
    const h = 19;
    pillBg.fillStyle(0x090d14, 0.9);
    pillBg.fillRoundedRect(-w / 2, -h / 2, w, h, 5);
    pillBg.lineStyle(1, info.accentHex, 0.65);
    pillBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 5);

    const tagPill = this.add
      .container(config.x, config.y + config.labelOffsetY, [pillBg, labelText])
      .setDepth(40);

    // Allow clicking directly on a station's code pill or sprite area when nearby
    this.stations.push({
      info,
      x: config.x,
      y: config.y,
      haloWidth: config.haloWidth,
      haloHeight: config.haloHeight,
      interactRadius: config.interactRadius,
      halo,
      tagPill,
    });
  }

  private buildLabStationsAndColliders(
    obstacles: Phaser.Physics.Arcade.StaticGroup,
  ): void {
    // 1. Twin Production Server Racks (Top-Left: SRV-RACK-A)
    const rack1 = this.add
      .sprite(136, 158, TEXTURE_KEYS.SERVER_RACK_A)
      .setDepth(14);
    const rack2 = this.add
      .sprite(238, 158, TEXTURE_KEYS.SERVER_RACK_B)
      .setDepth(14);
    rack1.play('rack_led_blink');
    rack2.play({ key: 'rack_led_blink', startFrame: 1 });

    this.addStaticColliderBox(obstacles, 187, 156, 194, 62);
    this.registerInteractiveStation({
      id: 'server_rack',
      x: 187,
      y: 158,
      haloWidth: 204,
      haloHeight: 76,
      interactRadius: 118,
      labelOffsetY: -48,
    });

    // 2. Wall Ethernet Patch Drop (North Wall Center-Left: WJ-01)
    this.add.image(426, 76, TEXTURE_KEYS.WALL_JACK).setDepth(12);
    this.registerInteractiveStation({
      id: 'wall_jack',
      x: 426,
      y: 78,
      haloWidth: 66,
      haloHeight: 38,
      interactRadius: 88,
      labelOffsetY: -26,
    });

    // 3. Core 8-Port Managed Switch Table (Top-Right: SW-01)
    this.add.image(648, 162, TEXTURE_KEYS.SWITCH_BENCH).setDepth(14);
    this.addStaticColliderBox(obstacles, 648, 160, 122, 56);
    this.registerInteractiveStation({
      id: 'switch',
      x: 648,
      y: 162,
      haloWidth: 138,
      haloHeight: 74,
      interactRadius: 106,
      labelOffsetY: -46,
    });

    // 4. ISP Edge Router / Modem Pedestal (Top-Far-Right: RTR-01)
    this.add.image(816, 162, TEXTURE_KEYS.ROUTER_UNIT).setDepth(14);
    this.addStaticColliderBox(obstacles, 816, 160, 100, 56);
    this.registerInteractiveStation({
      id: 'router',
      x: 816,
      y: 162,
      haloWidth: 116,
      haloHeight: 74,
      interactRadius: 102,
      labelOffsetY: -46,
    });

    // 5. Engineer Workstation Desk (Bottom-Left: PC-01 — synced to Zustand build!)
    this.lastRigReadyState = this.isWorkstationRigPresent();
    this.workstationSprite = this.add
      .image(
        226,
        492,
        this.lastRigReadyState
          ? TEXTURE_KEYS.WORKSTATION_READY
          : TEXTURE_KEYS.WORKSTATION_EMPTY,
      )
      .setDepth(15);
    this.addStaticColliderBox(obstacles, 226, 492, 152, 68);
    this.registerInteractiveStation({
      id: 'workstation',
      x: 226,
      y: 492,
      haloWidth: 168,
      haloHeight: 86,
      interactRadius: 116,
      labelOffsetY: -54,
    });

    // 6. RJ45 Patch Cable Supply Bin (Bottom-Right Supply Corner: CAB-BIN)
    this.add.image(766, 492, TEXTURE_KEYS.CABLE_BOX).setDepth(15);
    this.addStaticColliderBox(obstacles, 766, 492, 64, 52);
    this.registerInteractiveStation({
      id: 'cable_box',
      x: 766,
      y: 492,
      haloWidth: 82,
      haloHeight: 70,
      interactRadius: 96,
      labelOffsetY: -45,
    });
  }

  private handlePlayerMovement(): void {
    const left = Boolean(this.cursors?.left.isDown || this.wasd?.A.isDown);
    const right = Boolean(this.cursors?.right.isDown || this.wasd?.D.isDown);
    const up = Boolean(this.cursors?.up.isDown || this.wasd?.W.isDown);
    const down = Boolean(this.cursors?.down.isDown || this.wasd?.S.isDown);

    let vx = 0;
    let vy = 0;
    if (left) vx -= 1;
    if (right) vx += 1;
    if (up) vy -= 1;
    if (down) vy += 1;

    if (vx === 0 && vy === 0) {
      this.player.setVelocity(0, 0);
      this.player.anims.stop();
      this.player.setTexture(engineerTextureKey(this.facing, 0));
      return;
    }

    // Normalize diagonal movement vector so speed is uniform in all 8 directions
    const length = Math.hypot(vx, vy);
    const normX = (vx / length) * PLAYER_SPEED;
    const normY = (vy / length) * PLAYER_SPEED;
    this.player.setVelocity(normX, normY);

    if (Math.abs(vx) > Math.abs(vy)) {
      this.facing = vx < 0 ? 'left' : 'right';
    } else {
      this.facing = vy < 0 ? 'up' : 'down';
    }

    this.player.play(`engineer_walk_${this.facing}`, true);
  }

  private updateProximityAndHalos(time: number): void {
    let closest: InteractiveStation | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const station of this.stations) {
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        station.x,
        station.y,
      );
      if (dist <= station.interactRadius && dist < bestDistance) {
        bestDistance = dist;
        closest = station;
      }
    }

    const pulse = 0.55 + 0.35 * Math.sin(time * 0.006);

    for (const station of this.stations) {
      station.halo.clear();
      const isTarget = closest?.info.id === station.info.id;

      if (isTarget) {
        station.halo.fillStyle(station.info.accentHex, 0.08 * pulse);
        station.halo.fillRoundedRect(
          station.x - station.haloWidth / 2,
          station.y - station.haloHeight / 2,
          station.haloWidth,
          station.haloHeight,
          12,
        );
        station.halo.lineStyle(2.2, station.info.accentHex, 0.85 * pulse);
        station.halo.strokeRoundedRect(
          station.x - station.haloWidth / 2,
          station.y - station.haloHeight / 2,
          station.haloWidth,
          station.haloHeight,
          12,
        );
        station.tagPill.setScale(1.06);
      } else {
        station.tagPill.setScale(1);
      }
    }

    const nextId = closest ? closest.info.id : null;
    if (nextId !== this.activeNearbyId) {
      this.activeNearbyId = nextId;
      this.callbacks.onNearbyDeviceChange(closest ? closest.info : null);
    }
  }
}
