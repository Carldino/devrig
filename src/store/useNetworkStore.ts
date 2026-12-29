import { create } from 'zustand';
import {
  validateNetworkLevel,
  type NetworkLevelValidationResult,
} from '@/engine/network/levelValidator';
import {
  findLayer2Path,
  getLinksForDevice,
  simulatePing,
} from '@/engine/network/simulator';
import type {
  CableLink,
  InterfaceConfig,
  NetworkDevice,
  NetworkDeviceId,
  PendingPatchEndpoint,
  PingLogEntry,
  PingResult,
} from '@/engine/network/types';
import type { LabDeviceId } from '@/game/types';
import { validateBuild } from '@/lib/compatibility';
import {
  VALIDATED_NETWORK_LEVELS,
  type NetworkLevel,
} from '@/schemas/networkLevelSchema';
import { useGameStore } from '@/store/useGameStore';

const COMPLETED_NET_LEVELS_STORAGE_KEY = 'devrig_completed_network_levels_v1';

function readStoredCompletedNetworkLevels(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPLETED_NET_LEVELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    // Ignore storage read failures
  }
  return [];
}

function writeStoredCompletedNetworkLevels(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      COMPLETED_NET_LEVELS_STORAGE_KEY,
      JSON.stringify(ids),
    );
  } catch {
    // Ignore storage write failures
  }
}

/**
 * Builds the starting devices & cables snapshot for a data-driven Network Lab ticket.
 */
export function buildTopologyForNetworkLevel(level: NetworkLevel): {
  devices: Record<NetworkDeviceId, NetworkDevice>;
  links: CableLink[];
} {
  const devices = createInitialNetworkDevices();

  for (const [devId, portMap] of Object.entries(level.initialConfigs) as Array<
    [
      NetworkDeviceId,
      Record<string, Partial<InterfaceConfig>> | undefined,
    ]
  >) {
    if (!portMap) continue;
    const targetDev = devices[devId];
    if (!targetDev) continue;

    for (const [portId, override] of Object.entries(portMap)) {
      const existingIface = targetDev.interfaces[portId];
      if (!existingIface) continue;
      targetDev.interfaces[portId] = {
        ...existingIface,
        ...override,
      };
    }
  }

  const links: CableLink[] = level.initialCables.map((spec, idx) => ({
    id: `lvl-${level.id}-cable-${idx + 1}`,
    fromDevice: spec.fromDevice,
    fromPort: spec.fromPort,
    toDevice: spec.toDevice,
    toPort: spec.toPort,
    cableType: 'cat6a',
    status: spec.status ?? 'up',
  }));

  return { devices, links };
}

export const LAB_TO_NETWORK_ID: Partial<Record<LabDeviceId, NetworkDeviceId>> = {
  workstation: 'pc-01',
  switch: 'sw-01',
  router: 'rtr-01',
  wall_jack: 'wj-01',
  server_rack: 'srv-01',
};

export const NETWORK_TO_LAB_ID: Record<NetworkDeviceId, LabDeviceId> = {
  'pc-01': 'workstation',
  'sw-01': 'switch',
  'rtr-01': 'router',
  'wj-01': 'wall_jack',
  'srv-01': 'server_rack',
};

export function createInitialNetworkDevices(): Record<
  NetworkDeviceId,
  NetworkDevice
> {
  return {
    'pc-01': {
      id: 'pc-01',
      code: 'PC-01',
      name: 'Engineer Workstation',
      role: 'host',
      ports: [
        {
          id: 'eth0',
          label: 'eth0',
          kind: 'ethernet',
          roleHint: '1000BASE-T Host NIC',
          speedMbps: 1000,
        },
      ],
      interfaces: {
        eth0: {
          ip: '192.168.1.10',
          subnetMask: '255.255.255.0',
          gateway: '192.168.1.1',
          dns: '192.168.1.50',
          mac: '02:DE:71:00:01:0A',
          dhcp: false,
        },
      },
    },
    'sw-01': {
      id: 'sw-01',
      code: 'SW-01',
      name: 'Core Managed Switch',
      role: 'switch',
      ports: Array.from({ length: 8 }, (_, idx) => ({
        id: `lan${idx + 1}`,
        label: `lan${idx + 1}`,
        kind: 'ethernet' as const,
        roleHint:
          idx === 0
            ? 'Suggested: PC-01 (eth0)'
            : idx === 1
              ? 'Patched: SRV-RACK-A'
              : idx === 2
                ? 'Suggested: RTR-01 (lan0)'
                : 'VLAN 1 Access Port',
        speedMbps: 1000,
      })),
      interfaces: {},
    },
    'rtr-01': {
      id: 'rtr-01',
      code: 'RTR-01',
      name: 'ISP Edge Router',
      role: 'router',
      ports: [
        {
          id: 'lan0',
          label: 'lan0',
          kind: 'ethernet',
          roleHint: 'LAN Gateway (192.168.1.1/24)',
          speedMbps: 1000,
        },
        {
          id: 'wan0',
          label: 'wan0',
          kind: 'wan',
          roleHint: 'ISP Fiber Uplink -> WJ-01',
          speedMbps: 1000,
        },
      ],
      interfaces: {
        lan0: {
          ip: '192.168.1.1',
          subnetMask: '255.255.255.0',
          gateway: '',
          dns: '8.8.8.8',
          mac: '02:DE:71:00:00:01',
          dhcp: false,
        },
        wan0: {
          ip: '203.0.113.14',
          subnetMask: '255.255.255.252',
          gateway: '203.0.113.13',
          dns: '8.8.8.8',
          mac: '02:DE:71:00:00:02',
          dhcp: false,
        },
      },
    },
    'wj-01': {
      id: 'wj-01',
      code: 'WJ-01',
      name: 'Cat6A Wall Patch Drop',
      role: 'wan_demarc',
      ports: [
        {
          id: 'drop0',
          label: 'drop0',
          kind: 'uplink',
          roleHint: 'ISP Fiber Demarcation',
          speedMbps: 1000,
        },
      ],
      interfaces: {},
    },
    'srv-01': {
      id: 'srv-01',
      code: 'SRV-RACK-A',
      name: 'Production Server Cabinets',
      role: 'server',
      ports: [
        {
          id: 'eth0',
          label: 'eth0',
          kind: 'ethernet',
          roleHint: 'DNS / Intranet Host NIC',
          speedMbps: 1000,
        },
      ],
      interfaces: {
        eth0: {
          ip: '192.168.1.50',
          subnetMask: '255.255.255.0',
          gateway: '192.168.1.1',
          dns: '192.168.1.1',
          mac: '02:DE:71:00:00:50',
          dhcp: false,
        },
      },
    },
  };
}

/**
 * Starts with only SRV-RACK-A pre-patched to SW-01 (lan2) so players see a live
 * emerald link immediately and wire PC-01, RTR-01, and WJ-01 themselves.
 */
export function createInitialLinks(): CableLink[] {
  return [
    {
      id: 'link-srv01-sw01-lan2',
      fromDevice: 'srv-01',
      fromPort: 'eth0',
      toDevice: 'sw-01',
      toPort: 'lan2',
      cableType: 'cat6a',
      status: 'up',
    },
  ];
}

export interface PacketTraceEvent {
  id: number;
  hops: NetworkDeviceId[];
  success: boolean;
  targetIp: string;
  timestamp: number;
}

export interface NetworkStoreState {
  devices: Record<NetworkDeviceId, NetworkDevice>;
  links: CableLink[];
  carryingCable: boolean;
  pendingPatch: PendingPatchEndpoint | null;
  pingLogs: PingLogEntry[];
  lastPacketTrace: PacketTraceEvent | null;
  activeLabId: string | null;
  completedLabIds: string[];
  configVersion: number;

  pickupCable: () => void;
  dropCable: () => void;
  beginPatch: (deviceId: NetworkDeviceId, portId: string) => boolean;
  completePatch: (
    deviceId: NetworkDeviceId,
    portId: string,
  ) => { ok: boolean; message: string };
  unplugPort: (deviceId: NetworkDeviceId, portId: string) => boolean;
  updateInterfaceConfig: (
    deviceId: NetworkDeviceId,
    portId: string,
    patch: Partial<InterfaceConfig>,
  ) => void;
  runPing: (sourceId: NetworkDeviceId, targetIp: string) => PingResult;
  clearPingLogs: () => void;
  loadLabTicket: (id: string) => void;
  resetToSandbox: () => void;
  evaluateActiveLab: () => NetworkLevelValidationResult | null;
  markLabComplete: (id: string) => void;
  hydrateLabProgress: () => void;
  resetNetwork: () => void;
}

let nextTraceId = 1;
let nextLinkSeq = 1;

function applyDhcpIfReachable(
  devices: Record<NetworkDeviceId, NetworkDevice>,
  links: CableLink[],
): Record<NetworkDeviceId, NetworkDevice> {
  const pc = devices['pc-01'];
  const eth0 = pc?.interfaces.eth0;
  if (!pc || !eth0 || !eth0.dhcp) {
    return devices;
  }

  const canReachRouter = Boolean(
    findLayer2Path({ devices, links }, 'pc-01', 'rtr-01'),
  );
  if (canReachRouter) {
    return {
      ...devices,
      'pc-01': {
        ...pc,
        interfaces: {
          ...pc.interfaces,
          eth0: {
            ...eth0,
            ip: '192.168.1.100',
            subnetMask: '255.255.255.0',
            gateway: '192.168.1.1',
            dns: '192.168.1.50',
          },
        },
      },
    };
  }

  return devices;
}

export const useNetworkStore = create<NetworkStoreState>((set, get) => ({
  devices: createInitialNetworkDevices(),
  links: createInitialLinks(),
  carryingCable: false,
  pendingPatch: null,
  pingLogs: [],
  lastPacketTrace: null,
  activeLabId: null,
  completedLabIds: [],
  configVersion: 1,

  pickupCable: () =>
    set({
      carryingCable: true,
    }),

  dropCable: () =>
    set({
      carryingCable: false,
      pendingPatch: null,
    }),

  beginPatch: (deviceId, portId) => {
    const state = get();
    const device = state.devices[deviceId];
    if (!device || !device.ports.some((p) => p.id === portId)) {
      return false;
    }

    // Do not start a new patch on an already-occupied port
    const existing = getLinksForDevice(state.links, deviceId, portId);
    if (existing.length > 0) {
      return false;
    }

    set({
      carryingCable: true,
      pendingPatch: { deviceId, portId },
    });
    return true;
  },

  completePatch: (deviceId, portId) => {
    const state = get();
    const pending = state.pendingPatch;

    if (!pending) {
      const started = get().beginPatch(deviceId, portId);
      return started
        ? {
            ok: true,
            message: `Cable seated in ${state.devices[deviceId].code} (${portId}). Walk to another device to plug the other end.`,
          }
        : {
            ok: false,
            message: 'Port is already occupied. Unplug it first.',
          };
    }

    if (pending.deviceId === deviceId && pending.portId === portId) {
      // Clicking the same pending port cancels the half-plugged end
      set({ pendingPatch: null });
      return { ok: true, message: 'Unplugged cable end.' };
    }

    if (pending.deviceId === deviceId) {
      return {
        ok: false,
        message: 'Cannot patch a device directly into itself (loopback fault).',
      };
    }

    const occupied = getLinksForDevice(state.links, deviceId, portId);
    if (occupied.length > 0) {
      return {
        ok: false,
        message: `Port ${portId} on ${state.devices[deviceId].code} is already connected.`,
      };
    }

    const newLink: CableLink = {
      id: `link-${pending.deviceId}-${pending.portId}-${deviceId}-${portId}-${nextLinkSeq++}`,
      fromDevice: pending.deviceId,
      fromPort: pending.portId,
      toDevice: deviceId,
      toPort: portId,
      cableType: 'cat6a',
      status: 'up',
    };

    const nextLinks = [...state.links, newLink];
    const nextDevices = applyDhcpIfReachable(state.devices, nextLinks);

    set({
      devices: nextDevices,
      links: nextLinks,
      pendingPatch: null,
      carryingCable: false,
    });

    return {
      ok: true,
      message: `Link UP: ${state.devices[pending.deviceId].code} (${pending.portId}) <-> ${state.devices[deviceId].code} (${portId})`,
    };
  },

  unplugPort: (deviceId, portId) => {
    const state = get();
    if (
      state.pendingPatch &&
      state.pendingPatch.deviceId === deviceId &&
      state.pendingPatch.portId === portId
    ) {
      set({ pendingPatch: null });
      return true;
    }

    const nextLinks = state.links.filter(
      (link) =>
        !(
          (link.fromDevice === deviceId && link.fromPort === portId) ||
          (link.toDevice === deviceId && link.toPort === portId)
        ),
    );

    if (nextLinks.length === state.links.length) {
      return false;
    }

    set({ links: nextLinks });
    return true;
  },

  updateInterfaceConfig: (deviceId, portId, patch) => {
    set((state) => {
      const device = state.devices[deviceId];
      const existingIface = device?.interfaces[portId];
      if (!device || !existingIface) {
        return state;
      }

      const updatedIface: InterfaceConfig = {
        ...existingIface,
        ...patch,
      };

      // If toggling DHCP ON for pc-01, lease immediately if router is L2 reachable,
      // otherwise clear stale static IP until patched to RTR-01.
      let nextDevices: Record<NetworkDeviceId, NetworkDevice> = {
        ...state.devices,
        [deviceId]: {
          ...device,
          interfaces: {
            ...device.interfaces,
            [portId]: updatedIface,
          },
        },
      };

      if (deviceId === 'pc-01' && patch.dhcp === true) {
        const canReachRouter = Boolean(
          findLayer2Path(
            { devices: nextDevices, links: state.links },
            'pc-01',
            'rtr-01',
          ),
        );
        nextDevices = {
          ...nextDevices,
          'pc-01': {
            ...nextDevices['pc-01'],
            interfaces: {
              ...nextDevices['pc-01'].interfaces,
              eth0: canReachRouter
                ? {
                    ...updatedIface,
                    ip: '192.168.1.100',
                    subnetMask: '255.255.255.0',
                    gateway: '192.168.1.1',
                    dns: '192.168.1.50',
                  }
                : {
                    ...updatedIface,
                    ip: '',
                    gateway: '',
                  },
            },
          },
        };
      }

      return { devices: nextDevices };
    });
  },

  runPing: (sourceId, targetIp) => {
    const state = get();
    const { installedParts } = useGameStore.getState();
    const pcHardwareReady = validateBuild(installedParts).isBootable;

    const result = simulatePing(
      {
        devices: state.devices,
        links: state.links,
        pcHardwareReady,
      },
      sourceId,
      targetIp,
    );

    const now = new Date();
    const timestamp = now.toTimeString().slice(0, 8);
    const entry: PingLogEntry = {
      id: `ping-${nextTraceId}`,
      timestamp,
      command: `ping -c 1 ${targetIp.trim()}`,
      result,
    };

    const traceEvent: PacketTraceEvent = {
      id: nextTraceId++,
      hops: result.hops,
      success: result.success,
      targetIp: result.targetIp,
      timestamp: Date.now(),
    };

    set((prev) => ({
      pingLogs: [...prev.pingLogs.slice(-19), entry],
      lastPacketTrace: traceEvent,
    }));

    return result;
  },

  clearPingLogs: () => set({ pingLogs: [], lastPacketTrace: null }),

  loadLabTicket: (id) => {
    const level = VALIDATED_NETWORK_LEVELS.find((l) => l.id === id);
    if (!level) return;
    const { devices, links } = buildTopologyForNetworkLevel(level);
    set((state) => ({
      devices,
      links,
      carryingCable: false,
      pendingPatch: null,
      pingLogs: [],
      lastPacketTrace: null,
      activeLabId: level.id,
      configVersion: state.configVersion + 1,
    }));
  },

  resetToSandbox: () =>
    set((state) => ({
      devices: createInitialNetworkDevices(),
      links: createInitialLinks(),
      carryingCable: false,
      pendingPatch: null,
      pingLogs: [],
      lastPacketTrace: null,
      activeLabId: null,
      configVersion: state.configVersion + 1,
    })),

  evaluateActiveLab: () => {
    const state = get();
    if (!state.activeLabId) return null;
    const level = VALIDATED_NETWORK_LEVELS.find(
      (l) => l.id === state.activeLabId,
    );
    if (!level) return null;

    const { installedParts } = useGameStore.getState();
    const pcHardwareReady = validateBuild(installedParts).isBootable;

    const result = validateNetworkLevel(level, {
      devices: state.devices,
      links: state.links,
      pcHardwareReady,
    });

    if (result.isComplete && !state.completedLabIds.includes(level.id)) {
      const next = [...state.completedLabIds, level.id];
      writeStoredCompletedNetworkLevels(next);
      set({ completedLabIds: next });
    }

    return result;
  },

  markLabComplete: (id) =>
    set((state) => {
      if (state.completedLabIds.includes(id)) {
        return state;
      }
      const next = [...state.completedLabIds, id];
      writeStoredCompletedNetworkLevels(next);
      return { completedLabIds: next };
    }),

  hydrateLabProgress: () => {
    const validIds = new Set(VALIDATED_NETWORK_LEVELS.map((l) => l.id));
    const stored = readStoredCompletedNetworkLevels().filter((id) =>
      validIds.has(id),
    );
    if (stored.length > 0) {
      set({ completedLabIds: stored });
    }
  },

  resetNetwork: () => {
    const activeId = get().activeLabId;
    if (activeId) {
      const level = VALIDATED_NETWORK_LEVELS.find((l) => l.id === activeId);
      if (level) {
        const { devices, links } = buildTopologyForNetworkLevel(level);
        set((state) => ({
          devices,
          links,
          carryingCable: false,
          pendingPatch: null,
          pingLogs: [],
          lastPacketTrace: null,
          configVersion: state.configVersion + 1,
        }));
        return;
      }
    }

    set((state) => ({
      devices: createInitialNetworkDevices(),
      links: createInitialLinks(),
      carryingCable: false,
      pendingPatch: null,
      pingLogs: [],
      lastPacketTrace: null,
      configVersion: state.configVersion + 1,
    }));
  },
}));
