import * as Phaser from 'phaser';
import type { NetworkDeviceId } from '@/engine/network/types';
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
import {
  useNetworkStore,
  type PacketTraceEvent,
} from '@/store/useNetworkStore';

export const LAB_WORLD_WIDTH = 960;
export const LAB_WORLD_HEIGHT = 640;

const PLAYER_SPEED = 205;
const CABLE_BUS_Y = 290;

interface Point2D {
  x: number;
  y: number;
}

const DEVICE_PORT_ANCHORS: Record<NetworkDeviceId, Point2D> = {
  'srv-01': { x: 187, y: 198 },
  'wj-01': { x: 426, y: 92 },
  'sw-01': { x: 648, y: 198 },
  'rtr-01': { x: 816, y: 198 },
  'pc-01': { x: 226, y: 458 },
};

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

interface ActivePacketPulse {
  waypoints: Point2D[];
  segmentIndex: number;
  segmentProgress: number;
  color: number;
  speedPxPerSec: number;
}

function computeCableWaypoints(
  fromDevice: NetworkDeviceId,
  toDevice: NetworkDeviceId,
  laneOffset: number,
): Point2D[] {
  const a = DEVICE_PORT_ANCHORS[fromDevice];
  const b = DEVICE_PORT_ANCHORS[toDevice];

  // Direct short upper link between SW-01 and RTR-01
  if (
    (fromDevice === 'sw-01' && toDevice === 'rtr-01') ||
    (fromDevice === 'rtr-01' && toDevice === 'sw-01')
  ) {
    const midY = 232 + laneOffset;
    return [a, { x: a.x, y: midY }, { x: b.x, y: midY }, b];
  }

  // Direct upper trunk between RTR-01 and WJ-01 along top tray
  if (
    (fromDevice === 'rtr-01' && toDevice === 'wj-01') ||
    (fromDevice === 'wj-01' && toDevice === 'rtr-01')
  ) {
    const busY = CABLE_BUS_Y - 6 + laneOffset;
    return [a, { x: a.x, y: busY }, { x: b.x, y: busY }, b];
  }

  // Orthogonal routing along central floor cable channel
  const busY = CABLE_BUS_Y + laneOffset;
  return [a, { x: a.x, y: busY }, { x: b.x, y: busY }, b];
}

function sampleQuadraticBezier(
  p0: Point2D,
  cp: Point2D,
  p1: Point2D,
  segments = 24,
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    pts.push({
      x: inv * inv * p0.x + 2 * inv * t * cp.x + t * t * p1.x,
      y: inv * inv * p0.y + 2 * inv * t * cp.y + t * t * p1.y,
    });
  }
  return pts;
}

function evalQuadraticBezier(
  p0: Point2D,
  cp: Point2D,
  p1: Point2D,
  t: number,
): Point2D {
  const inv = 1 - t;
  return {
    x: inv * inv * p0.x + 2 * inv * t * cp.x + t * t * p1.x,
    y: inv * inv * p0.y + 2 * inv * t * cp.y + t * t * p1.y,
  };
}

export class LabScene extends Phaser.Scene {
  private callbacks: LabBridgeCallbacks;
  private player!: Phaser.Physics.Arcade.Sprite;
  private workstationSprite!: Phaser.GameObjects.Image;
  private cableLayer!: Phaser.GameObjects.Graphics;
  private activeCableLayer!: Phaser.GameObjects.Graphics;
  private handCableLayer!: Phaser.GameObjects.Graphics;
  private switchLedLayer!: Phaser.GameObjects.Graphics;
  private packetLayer!: Phaser.GameObjects.Graphics;
  private carryBadge!: Phaser.GameObjects.Container;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: WasdKeys;
  private stations: InteractiveStation[] = [];
  private activeNearbyId: LabDeviceId | null = null;
  private facing: FacingDirection = 'down';
  private interactionLocked = false;
  private isDestroyed = false;
  private lastRigReadyState = false;
  private lastTraceIdRendered = 0;
  private cableSwayX = 0;
  private cableSwayY = 0;
  private activePulses: ActivePacketPulse[] = [];
  private unsubscribeGameStore?: () => void;
  private unsubscribeNetworkStore?: () => void;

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
    this.activePulses = [];

    ensureLabTexturesAndAnims(this);

    this.physics.world.setBounds(
      44,
      68,
      LAB_WORLD_WIDTH - 88,
      LAB_WORLD_HEIGHT - 108,
    );

    this.drawRoomArchitecture();

    // Dynamic floor cable & telemetry graphics layers
    this.cableLayer = this.add.graphics().setDepth(6);
    this.switchLedLayer = this.add.graphics().setDepth(22);
    this.activeCableLayer = this.add.graphics().setDepth(28);
    this.handCableLayer = this.add.graphics().setDepth(32);
    this.packetLayer = this.add.graphics().setDepth(35);

    const obstacles = this.physics.add.staticGroup();
    this.buildLabStationsAndColliders(obstacles);

    // Spawn walkable engineer character in the center aisle
    this.player = this.physics.add.sprite(
      480,
      388,
      engineerTextureKey('down', 0),
    );
    this.player.setCollideWorldBounds(true);
    this.player.setDepth(30);

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(22, 16);
    body.setOffset(13, 25);

    this.physics.add.collider(this.player, obstacles);

    // Subtle floating Cat6A cable carry indicator beside the engineer
    this.carryBadge = this.createCarryBadge();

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

    // Subscribe directly to Zustand stores (zero per-frame React re-renders)
    this.syncWorkstationTexture();
    this.unsubscribeGameStore = useGameStore.subscribe(() => {
      this.syncWorkstationTexture();
    });

    this.lastTraceIdRendered =
      useNetworkStore.getState().lastPacketTrace?.id ?? 0;
    this.syncNetworkVisuals();
    this.unsubscribeNetworkStore = useNetworkStore.subscribe(() => {
      this.syncNetworkVisuals();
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

  public update(time: number, delta: number): void {
    if (this.isDestroyed || !this.player?.active || !this.player.body) return;

    // Always animate packet pulses & live carried/tethered cable even while modal is open
    this.updatePacketPulses(delta);
    this.updateCarryBadgeAndTether(time, delta);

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

    if (this.unsubscribeGameStore) {
      this.unsubscribeGameStore();
      this.unsubscribeGameStore = undefined;
    }
    if (this.unsubscribeNetworkStore) {
      this.unsubscribeNetworkStore();
      this.unsubscribeNetworkStore = undefined;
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
    this.activePulses = [];
    this.activeNearbyId = null;
  }

  private createCarryBadge(): Phaser.GameObjects.Container {
    const bg = this.add.graphics();
    bg.fillStyle(0x06151a, 0.92);
    bg.fillRoundedRect(-24, -10, 48, 20, 6);
    bg.lineStyle(1.4, 0x38bdf8, 0.9);
    bg.strokeRoundedRect(-24, -10, 48, 20, 6);
    bg.fillStyle(0x34d399, 1);
    bg.fillCircle(-15, 0, 3);

    const text = this.add
      .text(4, 0, 'CAT6A', {
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#a7f3d0',
      })
      .setOrigin(0.5, 0.5);

    const container = this.add
      .container(480, 355, [bg, text])
      .setDepth(42)
      .setVisible(false);
    return container;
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

  private syncNetworkVisuals(): void {
    if (this.isDestroyed || !this.sys || !this.cableLayer?.scene) {
      return;
    }

    const { links, carryingCable, pendingPatch, lastPacketTrace } =
      useNetworkStore.getState();

    // Clear active carried/tethered cable graphics immediately when dropped or completed
    if (!carryingCable && !pendingPatch) {
      this.activeCableLayer?.clear();
      this.handCableLayer?.clear();
      this.carryBadge?.setVisible(false);
    }

    // 1. Redraw floor cables between patched devices
    this.cableLayer.clear();
    links.forEach((link, idx) => {
      const laneOffset = ((idx % 3) - 1) * 4;
      const waypoints = computeCableWaypoints(
        link.fromDevice,
        link.toDevice,
        laneOffset,
      );
      const isWan =
        ((link.fromDevice === 'rtr-01' && link.fromPort === 'wan0') ||
          (link.toDevice === 'rtr-01' && link.toPort === 'wan0')) &&
        ((link.fromDevice === 'wj-01' && link.fromPort === 'drop0') ||
          (link.toDevice === 'wj-01' && link.toPort === 'drop0'));
      const strokeColor =
        link.status !== 'up' ? 0xf59e0b : isWan ? 0x38bdf8 : 0x10b981;

      // Subtle outer glow
      this.cableLayer.lineStyle(6, strokeColor, 0.22);
      this.strokePolyline(this.cableLayer, waypoints);

      // Crisp Cat6A jacket
      this.cableLayer.lineStyle(2.6, strokeColor, 0.95);
      this.strokePolyline(this.cableLayer, waypoints);

      // RJ45 jack terminator dots at both endpoints
      const start = waypoints[0];
      const end = waypoints[waypoints.length - 1];
      this.cableLayer.fillStyle(strokeColor, 1);
      this.cableLayer.fillCircle(start.x, start.y, 4);
      this.cableLayer.fillCircle(end.x, end.y, 4);
    });

    // 2. Redraw live 8-port LEDs on Core Switch SW-01 (centered at x: 648, y: 168)
    this.switchLedLayer.clear();
    const switchOriginX = 648 - 63; // matches 126px texture left edge
    const switchOriginY = 168 - 32.5; // matches 65px texture top edge
    for (let portIdx = 0; portIdx < 8; portIdx++) {
      const portId = `lan${portIdx + 1}`;
      const isConnected = links.some(
        (l) =>
          l.status === 'up' &&
          ((l.fromDevice === 'sw-01' && l.fromPort === portId) ||
            (l.toDevice === 'sw-01' && l.toPort === portId)),
      );
      const isPending =
        pendingPatch?.deviceId === 'sw-01' && pendingPatch.portId === portId;

      const ledX = switchOriginX + 16 + portIdx * 11 + 4;
      const ledY = switchOriginY + 31.5;

      if (isConnected) {
        this.switchLedLayer.fillStyle(0x34d399, 0.35);
        this.switchLedLayer.fillCircle(ledX, ledY, 4);
        this.switchLedLayer.fillStyle(0x34d399, 1);
        this.switchLedLayer.fillCircle(ledX, ledY, 2);
      } else if (isPending) {
        this.switchLedLayer.fillStyle(0xf59e0b, 1);
        this.switchLedLayer.fillCircle(ledX, ledY, 2.2);
      } else {
        this.switchLedLayer.fillStyle(0x334155, 0.85);
        this.switchLedLayer.fillCircle(ledX, ledY, 1.5);
      }
    }

    // 3. Trigger animated packet pulse when a new ping trace arrives
    if (lastPacketTrace && lastPacketTrace.id !== this.lastTraceIdRendered) {
      this.lastTraceIdRendered = lastPacketTrace.id;
      this.spawnPacketPulse(lastPacketTrace);
    }
  }

  private strokePolyline(
    graphics: Phaser.GameObjects.Graphics,
    points: Point2D[],
  ): void {
    if (points.length < 2) return;
    graphics.beginPath();
    graphics.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      graphics.lineTo(points[i].x, points[i].y);
    }
    graphics.strokePath();
  }

  private spawnPacketPulse(trace: PacketTraceEvent): void {
    if (trace.hops.length < 2) return;

    const fullPath: Point2D[] = [];
    for (let i = 0; i < trace.hops.length - 1; i++) {
      const seg = computeCableWaypoints(trace.hops[i], trace.hops[i + 1], 0);
      if (i === 0) {
        fullPath.push(...seg);
      } else {
        fullPath.push(...seg.slice(1));
      }
    }

    // On success, send ICMP Echo Request out and Echo Reply back!
    const waypoints = trace.success
      ? [...fullPath, ...[...fullPath].reverse().slice(1)]
      : fullPath;

    this.activePulses.push({
      waypoints,
      segmentIndex: 0,
      segmentProgress: 0,
      color: trace.success ? 0x34d399 : 0xf43f5e,
      speedPxPerSec: 390,
    });
  }

  private updatePacketPulses(deltaMs: number): void {
    if (!this.packetLayer?.scene) return;
    this.packetLayer.clear();
    if (this.activePulses.length === 0) return;

    const dtSec = Math.min(deltaMs, 64) / 1000;
    const remaining: ActivePacketPulse[] = [];

    for (const pulse of this.activePulses) {
      const p0 = pulse.waypoints[pulse.segmentIndex];
      const p1 = pulse.waypoints[pulse.segmentIndex + 1];
      if (!p0 || !p1) continue;

      const segLen = Math.max(1, Phaser.Math.Distance.Between(p0.x, p0.y, p1.x, p1.y));
      pulse.segmentProgress += (pulse.speedPxPerSec * dtSec) / segLen;

      while (
        pulse.segmentProgress >= 1 &&
        pulse.segmentIndex < pulse.waypoints.length - 2
      ) {
        pulse.segmentProgress -= 1;
        pulse.segmentIndex += 1;
      }

      if (pulse.segmentProgress >= 1) {
        continue;
      }

      const cur0 = pulse.waypoints[pulse.segmentIndex];
      const cur1 = pulse.waypoints[pulse.segmentIndex + 1];
      const px = Phaser.Math.Linear(cur0.x, cur1.x, pulse.segmentProgress);
      const py = Phaser.Math.Linear(cur0.y, cur1.y, pulse.segmentProgress);

      this.packetLayer.fillStyle(pulse.color, 0.28);
      this.packetLayer.fillCircle(px, py, 10);
      this.packetLayer.fillStyle(pulse.color, 0.95);
      this.packetLayer.fillCircle(px, py, 4.5);
      this.packetLayer.fillStyle(0xffffff, 0.95);
      this.packetLayer.fillCircle(px, py, 2);

      remaining.push(pulse);
    }

    this.activePulses = remaining;
  }

  private getEngineerHandAnchor(): Point2D {
    switch (this.facing) {
      case 'up':
        return { x: this.player.x - 11, y: this.player.y + 1 };
      case 'left':
        return { x: this.player.x - 11, y: this.player.y + 5 };
      case 'right':
        return { x: this.player.x + 11, y: this.player.y + 5 };
      case 'down':
      default:
        return { x: this.player.x + 11, y: this.player.y + 5 };
    }
  }

  private drawRj45Tip(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    angleRad: number,
    bootColor: number,
    glowAlpha = 0.28,
  ): void {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    // Subtle glowing tip halo
    graphics.fillStyle(0xf59e0b, glowAlpha);
    graphics.fillCircle(x + cos * 3.5, y + sin * 3.5, 5.5);

    // Strain-relief boot at cable end
    graphics.lineStyle(4.2, bootColor, 1);
    graphics.lineBetween(x - cos * 3, y - sin * 3, x + cos * 1.5, y + sin * 1.5);

    // Amber RJ45 polycarbonate plug housing
    graphics.lineStyle(4.6, 0xf59e0b, 1);
    graphics.lineBetween(x + cos * 1.5, y + sin * 1.5, x + cos * 6.5, y + sin * 6.5);

    // Tiny bright gold contact pins at the nose
    graphics.fillStyle(0xfef08a, 1);
    graphics.fillCircle(x + cos * 6.5, y + sin * 6.5, 1.8);
  }

  private updateCarryBadgeAndTether(time: number, deltaMs: number): void {
    if (
      !this.carryBadge?.scene ||
      !this.activeCableLayer?.scene ||
      !this.handCableLayer?.scene
    ) {
      return;
    }

    const { carryingCable, pendingPatch } = useNetworkStore.getState();

    this.activeCableLayer.clear();
    this.handCableLayer.clear();

    if (!carryingCable && !pendingPatch) {
      this.carryBadge.setVisible(false);
      this.cableSwayX = 0;
      this.cableSwayY = 0;
      return;
    }

    // Smoothly sway cable slack opposite to the engineer's walking velocity
    const body = this.player.body as Phaser.Physics.Arcade.Body | null;
    const vx = body?.velocity.x ?? 0;
    const vy = body?.velocity.y ?? 0;
    const speedRatio = Math.min(1, Math.hypot(vx, vy) / PLAYER_SPEED);
    const targetSwayX = -(vx / PLAYER_SPEED) * 14;
    const targetSwayY = -(vy / PLAYER_SPEED) * 12;
    const lerpFactor = Math.min(1, (Math.min(deltaMs, 64) / 1000) * 9);
    this.cableSwayX = Phaser.Math.Linear(
      this.cableSwayX,
      targetSwayX,
      lerpFactor,
    );
    this.cableSwayY = Phaser.Math.Linear(
      this.cableSwayY,
      targetSwayY,
      lerpFactor,
    );

    const hand = this.getEngineerHandAnchor();
    const bob = Math.sin(time * 0.008) * 2.0;
    const pulse = 0.55 + 0.45 * Math.sin(time * 0.007);

    this.carryBadge.setVisible(true);
    this.carryBadge.setPosition(this.player.x + 28, this.player.y - 24 + bob);

    // MODE 2: Live Tethered Stretching Cable (End 1 plugged into source device -> Engineer)
    if (pendingPatch) {
      const anchor = DEVICE_PORT_ANCHORS[pendingPatch.deviceId];
      if (!anchor) return;

      const isWan =
        pendingPatch.deviceId === 'wj-01' || pendingPatch.portId === 'wan0';
      const cableColor = isWan ? 0x38bdf8 : 0x10b981;
      const highlightColor = isWan ? 0xbae6fd : 0x6ee7b7;

      const dist = Phaser.Math.Distance.Between(
        anchor.x,
        anchor.y,
        hand.x,
        hand.y,
      );
      const midX = (anchor.x + hand.x) / 2;
      const midY = (anchor.y + hand.y) / 2;

      // Realistic physical slack sag that eases slightly when stretched far, plus gentle sway
      const baseSag = Phaser.Math.Clamp(34 - dist * 0.03, 12, 34);
      const gentleWave = Math.sin(time * 0.005) * (2.2 + speedRatio * 2.0);
      const controlPoint: Point2D = {
        x: midX + this.cableSwayX * 0.8,
        y: midY + baseSag + gentleWave + this.cableSwayY * 0.65,
      };

      const curvePts = sampleQuadraticBezier(anchor, controlPoint, hand, 26);

      // Soft floor drop shadow under the dragging cable
      const shadowPts = curvePts.map((pt) => ({ x: pt.x, y: pt.y + 4 }));
      this.activeCableLayer.lineStyle(5, 0x020617, 0.42);
      this.strokePolyline(this.activeCableLayer, shadowPts);

      // Pulsing outer glow
      this.activeCableLayer.lineStyle(7.5, cableColor, 0.16 + 0.14 * pulse);
      this.strokePolyline(this.activeCableLayer, curvePts);

      // Main Cat6A jacket
      this.activeCableLayer.lineStyle(2.8, cableColor, 0.96);
      this.strokePolyline(this.activeCableLayer, curvePts);

      // Crisp specular highlight ridge
      this.activeCableLayer.lineStyle(1.0, highlightColor, 0.55);
      this.strokePolyline(this.activeCableLayer, curvePts);

      // Traveling subtle live-link pulse bead from source port toward the held end
      const pulseT = (time * 0.0006) % 1;
      const bead = evalQuadraticBezier(anchor, controlPoint, hand, pulseT);
      this.activeCableLayer.fillStyle(highlightColor, 0.45);
      this.activeCableLayer.fillCircle(bead.x, bead.y, 5.2);
      this.activeCableLayer.fillStyle(0xffffff, 0.9);
      this.activeCableLayer.fillCircle(bead.x, bead.y, 2.0);

      // Seated source port terminator ring + amber RJ45 collar
      this.activeCableLayer.fillStyle(cableColor, 0.28 + 0.2 * pulse);
      this.activeCableLayer.fillCircle(anchor.x, anchor.y, 8.5);
      this.activeCableLayer.fillStyle(cableColor, 1);
      this.activeCableLayer.fillCircle(anchor.x, anchor.y, 4.2);
      this.activeCableLayer.fillStyle(0xf59e0b, 1);
      this.activeCableLayer.fillCircle(anchor.x, anchor.y, 2.0);

      // Glowing RJ45 connector tip held in the engineer's hand, aligned to curve tangent
      const prevPt = curvePts[curvePts.length - 2] ?? anchor;
      const tipAngle = Math.atan2(hand.y - prevPt.y, hand.x - prevPt.x);
      this.drawRj45Tip(
        this.handCableLayer,
        hand.x,
        hand.y,
        tipAngle,
        cableColor,
        0.24 + 0.2 * pulse,
      );
      return;
    }

    // MODE 1: Loose Coiled/Dangling Cat6A Cable In-Hand (carryingCable && !pendingPatch)
    const idleSwayX = Math.sin(time * 0.0055) * 2.4;
    const idleSwayY = Math.cos(time * 0.0055) * 1.4;
    const sideDir = this.facing === 'left' || this.facing === 'up' ? -1 : 1;

    const tailX = hand.x + sideDir * 7 + this.cableSwayX + idleSwayX;
    const tailY = hand.y + 15 + this.cableSwayY * 0.85 + idleSwayY;

    // Outer coiled loop hanging below/beside hand
    const loopCtrl1: Point2D = {
      x: hand.x + sideDir * 15 + this.cableSwayX * 0.9 + idleSwayX,
      y: hand.y + 12 + this.cableSwayY * 0.6,
    };
    const loopCtrl2: Point2D = {
      x: hand.x - sideDir * 3 + this.cableSwayX * 1.15 + idleSwayX * 1.1,
      y: hand.y + 22 + this.cableSwayY * 0.95 + idleSwayY,
    };

    const loopStrandA = sampleQuadraticBezier(
      hand,
      loopCtrl1,
      { x: tailX, y: tailY },
      14,
    );
    const loopStrandB = sampleQuadraticBezier(
      { x: tailX, y: tailY },
      loopCtrl2,
      { x: hand.x + sideDir * 2, y: hand.y + 3 },
      14,
    );

    const drawLooseStrand = (pts: Point2D[], jacketColor: number) => {
      const shadow = pts.map((p) => ({ x: p.x, y: p.y + 3 }));
      this.activeCableLayer.lineStyle(4.2, 0x020617, 0.35);
      this.strokePolyline(this.activeCableLayer, shadow);

      this.activeCableLayer.lineStyle(5.2, 0x2dd4bf, 0.22);
      this.strokePolyline(this.activeCableLayer, pts);

      this.activeCableLayer.lineStyle(2.4, jacketColor, 0.96);
      this.strokePolyline(this.activeCableLayer, pts);
    };

    // Draw coiled dangling Cat6A loops behind/beside engineer
    drawLooseStrand(loopStrandB, 0x10b981);
    drawLooseStrand(loopStrandA, 0x2dd4bf);

    // Dangling RJ45 tip at the lower tail of the coiled cord
    const tailPrev = loopStrandA[loopStrandA.length - 2] ?? hand;
    const tailAngle = Math.atan2(tailY - tailPrev.y, tailX - tailPrev.x);
    this.drawRj45Tip(
      this.activeCableLayer,
      tailX,
      tailY,
      tailAngle,
      0x0d9488,
      0.24,
    );

    // Held RJ45 connector tip neatly clutched at the engineer's hand
    const handTipAngle = sideDir > 0 ? -0.35 : Math.PI + 0.35;
    this.drawRj45Tip(
      this.handCableLayer,
      hand.x,
      hand.y,
      handTipAngle,
      0x10b981,
      0.26 + 0.14 * pulse,
    );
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
    zoneGraphics.fillRoundedRect(64, 84, 250, 174, 10);
    zoneGraphics.strokeRoundedRect(64, 84, 250, 174, 10);

    // Telecom & Core Switching Zone (Top-Right)
    zoneGraphics.lineStyle(1.5, 0x38bdf8, 0.22);
    zoneGraphics.fillStyle(0x38bdf8, 0.03);
    zoneGraphics.fillRoundedRect(540, 84, 356, 174, 10);
    zoneGraphics.strokeRoundedRect(540, 84, 356, 174, 10);

    // Engineer Desk Bay (Bottom-Left)
    zoneGraphics.lineStyle(1.5, 0x64748b, 0.22);
    zoneGraphics.fillStyle(0x94a3b8, 0.025);
    zoneGraphics.fillRoundedRect(92, 412, 270, 168, 10);
    zoneGraphics.strokeRoundedRect(92, 412, 270, 168, 10);

    // Floor cable channel runs linking Workstation -> Wall Jack -> Core Switch -> Router -> Racks
    this.add
      .tileSprite(500, CABLE_BUS_Y, 648, 22, TEXTURE_KEYS.CABLE_TRAY_H)
      .setDepth(2);
    this.add
      .tileSprite(226, 376, 22, 154, TEXTURE_KEYS.CABLE_TRAY_V)
      .setDepth(2);
    this.add
      .tileSprite(187, 242, 22, 86, TEXTURE_KEYS.CABLE_TRAY_V)
      .setDepth(2);
    this.add
      .tileSprite(648, 242, 22, 86, TEXTURE_KEYS.CABLE_TRAY_V)
      .setDepth(2);
    this.add
      .tileSprite(816, 242, 22, 86, TEXTURE_KEYS.CABLE_TRAY_V)
      .setDepth(2);
    this.add
      .tileSprite(426, 186, 22, 190, TEXTURE_KEYS.CABLE_TRAY_V)
      .setDepth(2);

    this.add.image(187, CABLE_BUS_Y, TEXTURE_KEYS.CABLE_TRAY_CORNER).setDepth(3);
    this.add.image(226, CABLE_BUS_Y, TEXTURE_KEYS.CABLE_TRAY_CORNER).setDepth(3);
    this.add.image(426, CABLE_BUS_Y, TEXTURE_KEYS.CABLE_TRAY_CORNER).setDepth(3);
    this.add.image(648, CABLE_BUS_Y, TEXTURE_KEYS.CABLE_TRAY_CORNER).setDepth(3);
    this.add.image(816, CABLE_BUS_Y, TEXTURE_KEYS.CABLE_TRAY_CORNER).setDepth(3);

    // Outer structural room walls & matte glass studio partitions
    const wallGraphics = this.add.graphics().setDepth(4);

    // Top north header wall (height 68)
    wallGraphics.fillStyle(0x111824, 1);
    wallGraphics.fillRect(0, 0, LAB_WORLD_WIDTH, 68);
    wallGraphics.fillStyle(0x182233, 1);
    wallGraphics.fillRect(24, 18, LAB_WORLD_WIDTH - 48, 46);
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
    wallGraphics.strokeRect(
      40,
      68,
      LAB_WORLD_WIDTH - 80,
      LAB_WORLD_HEIGHT - 104,
    );

    // Crisp floor stencil labels positioned cleanly away from device pills
    const stencilStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: '10px',
      color: '#475569',
    };
    this.add.text(76, 92, 'ZONE A // SERVER RACKS', stencilStyle).setDepth(2);
    this.add
      .text(554, 92, 'ZONE B // CORE SWITCHING & WAN', stencilStyle)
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
    pillBg.fillStyle(0x090d14, 0.92);
    pillBg.fillRoundedRect(-w / 2, -h / 2, w, h, 5);
    pillBg.lineStyle(1, info.accentHex, 0.65);
    pillBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 5);

    const tagPill = this.add
      .container(config.x, config.y + config.labelOffsetY, [pillBg, labelText])
      .setDepth(40);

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
    // Label placed below rack front (+50) so it stays completely clear of ZONE A floor text
    const rack1 = this.add
      .sprite(136, 166, TEXTURE_KEYS.SERVER_RACK_A)
      .setDepth(14);
    const rack2 = this.add
      .sprite(238, 166, TEXTURE_KEYS.SERVER_RACK_B)
      .setDepth(14);
    rack1.play('rack_led_blink');
    rack2.play({ key: 'rack_led_blink', startFrame: 1 });

    this.addStaticColliderBox(obstacles, 187, 164, 194, 62);
    this.registerInteractiveStation({
      id: 'server_rack',
      x: 187,
      y: 166,
      haloWidth: 204,
      haloHeight: 76,
      interactRadius: 118,
      labelOffsetY: 50,
    });

    // 2. Wall Ethernet Patch Drop (North Wall Center-Left: WJ-01)
    this.add.image(426, 78, TEXTURE_KEYS.WALL_JACK).setDepth(12);
    this.registerInteractiveStation({
      id: 'wall_jack',
      x: 426,
      y: 80,
      haloWidth: 66,
      haloHeight: 38,
      interactRadius: 88,
      labelOffsetY: 28,
    });

    // 3. Core 8-Port Managed Switch Table (Top-Right: SW-01)
    // Label placed cleanly below switch (+48) to stay clear of ZONE B floor text
    this.add.image(648, 168, TEXTURE_KEYS.SWITCH_BENCH).setDepth(14);
    this.addStaticColliderBox(obstacles, 648, 166, 122, 56);
    this.registerInteractiveStation({
      id: 'switch',
      x: 648,
      y: 168,
      haloWidth: 138,
      haloHeight: 74,
      interactRadius: 108,
      labelOffsetY: 48,
    });

    // 4. ISP Edge Router / Modem Pedestal (Top-Far-Right: RTR-01)
    this.add.image(816, 168, TEXTURE_KEYS.ROUTER_UNIT).setDepth(14);
    this.addStaticColliderBox(obstacles, 816, 166, 100, 56);
    this.registerInteractiveStation({
      id: 'router',
      x: 816,
      y: 168,
      haloWidth: 116,
      haloHeight: 74,
      interactRadius: 104,
      labelOffsetY: 48,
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
