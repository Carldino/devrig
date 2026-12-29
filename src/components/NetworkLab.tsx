'use client';

import dynamic from 'next/dynamic';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { z } from 'zod';
import { NetworkTopology } from '@/components/NetworkTopology';
import { DetailedPartThumbnail } from '@/components/RigGraphics';
import type { ExternalTerminalCommand } from '@/components/terminal/XTermConsole';
import {
  cidrFromMask,
  isValidIp,
  isValidSubnetMask,
} from '@/engine/network/ipv4';
import { validateNetworkLevel } from '@/engine/network/levelValidator';
import type {
  CableLink,
  InterfaceConfig,
  NetworkDevice,
  NetworkDeviceId,
} from '@/engine/network/types';
import { createNetworkLabGame } from '@/game/config';
import type { LabScene } from '@/game/scenes/LabScene';
import { LAB_DEVICES, type LabDeviceInfo } from '@/game/types';
import { validateBuild } from '@/lib/compatibility';
import {
  playBiosBeep,
  playInstallSound,
  playRemoveSound,
} from '@/lib/sound';
import {
  executeTerminalCommand,
  getBootMotd,
  type TerminalCommandResult,
  type TerminalNetworkContext,
} from '@/lib/terminalCommands';
import {
  VALIDATED_NETWORK_LEVELS,
  type NetworkLevelDifficulty,
  type OsiLayerFocus,
} from '@/schemas/networkLevelSchema';
import { useGameStore, type InstalledParts } from '@/store/useGameStore';
import {
  LAB_TO_NETWORK_ID,
  useNetworkStore,
} from '@/store/useNetworkStore';
import type { PartCategory } from '@/types/hardware';

const XTermConsole = dynamic(
  () =>
    import('@/components/terminal/XTermConsole').then((m) => m.XTermConsole),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[340px] w-full items-center justify-center rounded-xl border border-slate-800 bg-[#0b1117] font-mono text-xs text-slate-400 sm:h-[380px]">
        Starting XTerm.js shell on PC-01...
      </div>
    ),
  },
);

export interface NetworkLabProps {
  onOpenWorkbench?: () => void;
}

type LabViewMode = 'world' | 'topology';
type WorkstationModalTab = 'config' | 'terminal';

const WORKSTATION_SLOTS: Array<{ category: PartCategory; label: string }> = [
  { category: 'cpu', label: 'Processor' },
  { category: 'cooler', label: 'CPU Cooler' },
  { category: 'motherboard', label: 'Motherboard' },
  { category: 'ram', label: 'Memory' },
  { category: 'gpu', label: 'Graphics' },
  { category: 'storage', label: 'Storage' },
  { category: 'psu', label: 'Power Supply' },
  { category: 'case', label: 'Chassis' },
];

const ACCENT_BADGE_CLASSES: Record<LabDeviceInfo['accentTone'], string> = {
  emerald: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300',
  sky: 'border-sky-500/40 bg-sky-500/12 text-sky-300',
  amber: 'border-amber-500/40 bg-amber-500/12 text-amber-300',
};

const TICKET_DIFFICULTY_CLASSES: Record<NetworkLevelDifficulty, string> = {
  beginner: 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300',
  intermediate: 'border-sky-500/40 bg-sky-500/12 text-sky-300',
  advanced: 'border-amber-500/40 bg-amber-500/12 text-amber-300',
};

const OSI_LAYER_BADGE_CLASSES: Record<OsiLayerFocus, string> = {
  1: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
  2: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300',
  3: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
  7: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
};

const InterfaceFormSchema = z.object({
  ip: z
    .string()
    .trim()
    .refine((v) => v === '' || isValidIp(v), 'Enter a valid IPv4 address'),
  subnetMask: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || isValidSubnetMask(v),
      'Enter a valid contiguous subnet mask (e.g., 255.255.255.0)',
    ),
  gateway: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || isValidIp(v),
      'Enter a valid IPv4 gateway or leave blank',
    ),
  dns: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || isValidIp(v),
      'Enter a valid IPv4 DNS server or leave blank',
    ),
});

function hasDirectLink(
  links: readonly CableLink[],
  a: NetworkDeviceId,
  b: NetworkDeviceId,
): boolean {
  return links.some(
    (l) =>
      l.status === 'up' &&
      ((l.fromDevice === a && l.toDevice === b) ||
        (l.fromDevice === b && l.toDevice === a)),
  );
}

/**
 * Reusable interactive RJ45 port patch bay rendered inside device inspection modals.
 */
function InteractivePortMatrix({
  device,
  onStatusFeedback,
}: {
  device: NetworkDevice;
  onStatusFeedback: (msg: string, tone: 'emerald' | 'amber' | 'rose') => void;
}) {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const carryingCable = useNetworkStore((s) => s.carryingCable);
  const pendingPatch = useNetworkStore((s) => s.pendingPatch);
  const beginPatch = useNetworkStore((s) => s.beginPatch);
  const completePatch = useNetworkStore((s) => s.completePatch);
  const unplugPort = useNetworkStore((s) => s.unplugPort);

  const findLinkOnPort = (portId: string): CableLink | undefined =>
    links.find(
      (l) =>
        (l.fromDevice === device.id && l.fromPort === portId) ||
        (l.toDevice === device.id && l.toPort === portId),
    );

  const connectedCount = device.ports.filter((p) =>
    Boolean(findLinkOnPort(p.id)),
  ).length;

  const handlePortAction = (portId: string) => {
    const existing = findLinkOnPort(portId);
    if (existing) {
      unplugPort(device.id, portId);
      playRemoveSound();
      onStatusFeedback(`Unplugged ${device.code} (${portId}).`, 'amber');
      return;
    }

    if (pendingPatch) {
      const outcome = completePatch(device.id, portId);
      if (outcome.ok) {
        playInstallSound();
        onStatusFeedback(outcome.message, 'emerald');
      } else {
        playRemoveSound();
        onStatusFeedback(outcome.message, 'rose');
      }
      return;
    }

    const started = beginPatch(device.id, portId);
    if (started) {
      playInstallSound();
      onStatusFeedback(
        `Plugged Cat6A end into ${device.code} (${portId}). Now open another device to plug the other end.`,
        'emerald',
      );
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
          Physical RJ45 Ports ({connectedCount}/{device.ports.length} Linked)
        </span>
        {pendingPatch ? (
          <span className="rounded-md border border-sky-500/40 bg-sky-500/12 px-2 py-0.5 font-mono text-[11px] text-sky-300">
            Active Patch From: {devices[pendingPatch.deviceId]?.code} (
            {pendingPatch.portId})
          </span>
        ) : carryingCable ? (
          <span className="rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
            Holding Cat6A Cable — Click any open port
          </span>
        ) : (
          <span className="font-mono text-[11px] text-slate-500">
            Click a port to patch or unplug
          </span>
        )}
      </div>

      <div
        className={`grid gap-2.5 ${
          device.ports.length >= 4
            ? 'grid-cols-2 sm:grid-cols-4'
            : device.ports.length === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1'
        }`}
      >
        {device.ports.map((port) => {
          const link = findLinkOnPort(port.id);
          const isPendingThis =
            pendingPatch?.deviceId === device.id &&
            pendingPatch.portId === port.id;
          const canCompleteHere =
            Boolean(pendingPatch) &&
            pendingPatch?.deviceId !== device.id &&
            !link;

          const peerLabel = link
            ? link.fromDevice === device.id
              ? `${devices[link.toDevice]?.code} (${link.toPort})`
              : `${devices[link.fromDevice]?.code} (${link.fromPort})`
            : null;

          return (
            <div
              key={port.id}
              className={`studio-inset flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                link
                  ? 'border-emerald-500/45 bg-emerald-500/[0.06]'
                  : isPendingThis
                    ? 'border-amber-400/70 bg-amber-500/[0.08]'
                    : canCompleteHere
                      ? 'border-sky-400/60 bg-sky-500/[0.08]'
                      : 'border-slate-800/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-slate-100">
                  {port.label}
                </span>
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    link
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : isPendingThis
                        ? 'animate-pulse bg-amber-400'
                        : 'bg-slate-700'
                  }`}
                  title={link ? 'Link Up' : 'No Carrier'}
                />
              </div>

              <div className="my-2 flex items-center justify-between gap-2">
                <svg
                  viewBox="0 0 36 24"
                  className="h-6 w-9 shrink-0"
                  aria-hidden="true"
                >
                  <rect
                    x="2"
                    y="2"
                    width="32"
                    height="20"
                    rx="3"
                    fill="#06090f"
                    stroke={link ? '#10b981' : isPendingThis ? '#f59e0b' : '#283548'}
                    strokeWidth="1.5"
                  />
                  <rect x="13" y="3" width="10" height="4" rx="1" fill="#111827" />
                  {Array.from({ length: 8 }).map((_, pin) => (
                    <rect
                      key={pin}
                      x={8 + pin * 2.7}
                      y="15"
                      width="1.4"
                      height="5"
                      fill={link ? '#34d399' : '#b45309'}
                    />
                  ))}
                </svg>

                <div className="min-w-0 flex-1 text-right">
                  {peerLabel ? (
                    <span className="block truncate font-mono text-[10px] font-semibold text-emerald-300">
                      ↔ {peerLabel}
                    </span>
                  ) : isPendingThis ? (
                    <span className="block font-mono text-[10px] font-semibold text-amber-300">
                      HALF-PATCHED
                    </span>
                  ) : (
                    <span className="block font-mono text-[10px] text-slate-500">
                      OPEN · 1GbE
                    </span>
                  )}
                  <span className="block truncate text-[10px] text-slate-500">
                    {port.roleHint}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handlePortAction(port.id)}
                className={`mt-1 w-full cursor-pointer rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
                  link
                    ? 'border-rose-500/40 bg-rose-500/12 text-rose-200 hover:border-rose-400 hover:bg-rose-500/20'
                    : isPendingThis
                      ? 'border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                      : canCompleteHere
                        ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                        : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-400/60 hover:text-sky-200'
                }`}
              >
                {link
                  ? 'Unplug Cable'
                  : isPendingThis
                    ? 'Cancel Patch'
                    : canCompleteHere
                      ? 'Plug Cable Here'
                      : 'Plug Cat6A End'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Editable IPv4 Configuration Form for PC-01 and SRV-RACK-A with inline Zod validation.
 */
function InterfaceConfigEditor({
  deviceId,
  portId,
  allowDhcp,
  onSaved,
}: {
  deviceId: NetworkDeviceId;
  portId: string;
  allowDhcp: boolean;
  onSaved: (msg: string) => void;
}) {
  const iface = useNetworkStore((s) => s.devices[deviceId]?.interfaces[portId]);
  const updateInterfaceConfig = useNetworkStore((s) => s.updateInterfaceConfig);

  const [draft, setDraft] = useState({
    ip: iface?.ip ?? '',
    subnetMask: iface?.subnetMask ?? '',
    gateway: iface?.gateway ?? '',
    dns: iface?.dns ?? '',
  });
  const [errors, setErrors] = useState<
    Partial<Record<keyof InterfaceConfig, string>>
  >({});

  if (!iface) return null;

  // When DHCP is enabled, display live leased values from store directly;
  // when Static, display the editable draft fields.
  const displayedIp = iface.dhcp ? iface.ip : draft.ip;
  const displayedMask = iface.dhcp ? iface.subnetMask : draft.subnetMask;
  const displayedGateway = iface.dhcp ? iface.gateway : draft.gateway;
  const displayedDns = iface.dhcp ? iface.dns : draft.dns;

  const cidrPreview =
    isValidIp(displayedIp.trim()) && isValidSubnetMask(displayedMask.trim())
      ? `${displayedIp.trim()}/${cidrFromMask(displayedMask.trim())}`
      : null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = InterfaceFormSchema.safeParse(draft);

    if (!parsed.success) {
      const nextErrors: Partial<Record<keyof InterfaceConfig, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof InterfaceConfig | undefined;
        if (field) {
          nextErrors[field] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setDraft(parsed.data);
    updateInterfaceConfig(deviceId, portId, {
      ...parsed.data,
      dhcp: false,
    });
    playInstallSound();
    onSaved(
      `Saved ${portId} IPv4 config (${parsed.data.ip || 'unassigned'}).`,
    );
  };

  const handleToggleDhcp = () => {
    const nextDhcp = !iface.dhcp;
    if (!nextDhcp) {
      // Seed static draft from current leased or fallback interface values
      setDraft({
        ip: iface.ip || '192.168.1.10',
        subnetMask: iface.subnetMask || '255.255.255.0',
        gateway: iface.gateway || '192.168.1.1',
        dns: iface.dns || '192.168.1.50',
      });
    }
    setErrors({});
    updateInterfaceConfig(deviceId, portId, { dhcp: nextDhcp });
    playInstallSound();
    onSaved(
      nextDhcp
        ? 'DHCP enabled — leases automatically when patched to RTR-01.'
        : 'Switched interface to Static IPv4 configuration.',
    );
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="studio-inset space-y-3 rounded-xl p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold tracking-wider text-slate-200 uppercase">
            IPv4 Interface Configuration ({portId})
          </h3>
          <p className="font-mono text-[11px] text-slate-400">
            MAC: {iface.mac}
            {cidrPreview ? ` · Active CIDR: ${cidrPreview}` : ''}
          </p>
        </div>

        {allowDhcp && (
          <button
            type="button"
            onClick={handleToggleDhcp}
            className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors ${
              iface.dhcp
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
            }`}
          >
            Mode: {iface.dhcp ? 'DHCP (Auto)' : 'Static IP'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="block text-[11px] font-medium text-slate-400">
            IPv4 Address
          </span>
          <input
            type="text"
            value={displayedIp}
            disabled={iface.dhcp}
            onChange={(e) => setDraft((d) => ({ ...d, ip: e.target.value }))}
            placeholder="192.168.1.10"
            className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none disabled:opacity-60"
          />
          {errors.ip && (
            <span className="mt-1 block text-[11px] text-rose-400">
              {errors.ip}
            </span>
          )}
        </label>

        <label className="block">
          <span className="block text-[11px] font-medium text-slate-400">
            Subnet Mask
          </span>
          <input
            type="text"
            value={displayedMask}
            disabled={iface.dhcp}
            onChange={(e) =>
              setDraft((d) => ({ ...d, subnetMask: e.target.value }))
            }
            placeholder="255.255.255.0"
            className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none disabled:opacity-60"
          />
          {errors.subnetMask && (
            <span className="mt-1 block text-[11px] text-rose-400">
              {errors.subnetMask}
            </span>
          )}
        </label>

        <label className="block">
          <span className="block text-[11px] font-medium text-slate-400">
            Default Gateway
          </span>
          <input
            type="text"
            value={displayedGateway}
            disabled={iface.dhcp}
            onChange={(e) =>
              setDraft((d) => ({ ...d, gateway: e.target.value }))
            }
            placeholder="192.168.1.1"
            className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none disabled:opacity-60"
          />
          {errors.gateway && (
            <span className="mt-1 block text-[11px] text-rose-400">
              {errors.gateway}
            </span>
          )}
        </label>

        <label className="block">
          <span className="block text-[11px] font-medium text-slate-400">
            DNS Server
          </span>
          <input
            type="text"
            value={displayedDns}
            disabled={iface.dhcp}
            onChange={(e) => setDraft((d) => ({ ...d, dns: e.target.value }))}
            placeholder="192.168.1.50"
            className="mt-1 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-400 focus:outline-none disabled:opacity-60"
          />
          {errors.dns && (
            <span className="mt-1 block text-[11px] text-rose-400">
              {errors.dns}
            </span>
          )}
        </label>
      </div>

      {!iface.dhcp && (
        <div className="flex items-center justify-end">
          <button
            type="submit"
            className="cursor-pointer rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25 hover:text-white"
          >
            Apply IPv4 Settings
          </button>
        </div>
      )}
    </form>
  );
}

const LAB_TERMINAL_PRESETS = [
  { label: 'ip addr', cmd: 'ip addr' },
  { label: 'ip route', cmd: 'ip route' },
  { label: 'ping RTR-01', cmd: 'ping 192.168.1.1' },
  { label: 'ping SRV', cmd: 'ping 192.168.1.50' },
  { label: 'ping 8.8.8.8', cmd: 'ping 8.8.8.8' },
  { label: 'traceroute 8.8.8.8', cmd: 'traceroute 8.8.8.8' },
  { label: 'arp -a', cmd: 'arp -a' },
  { label: 'resolv.conf', cmd: 'cat /etc/resolv.conf' },
  { label: 'nslookup srv', cmd: 'nslookup srv.devrig.local' },
  { label: 'clear', cmd: 'clear' },
];

/**
 * Real XTerm.js CLI workstation console embedded inside the PC-01 Network Lab modal.
 */
function WorkstationTerminalPanel({
  installedParts,
  onCloseModal,
}: {
  installedParts: InstalledParts;
  onCloseModal: () => void;
}) {
  const eth0 = useNetworkStore((s) => s.devices['pc-01']?.interfaces.eth0);
  const links = useNetworkStore((s) => s.links);
  const [externalCommand, setExternalCommand] =
    useState<ExternalTerminalCommand | null>(null);
  const seqRef = useRef(1);

  const eth0Up = useMemo(
    () =>
      links.some(
        (l) =>
          l.status === 'up' &&
          ((l.fromDevice === 'pc-01' && l.fromPort === 'eth0') ||
            (l.toDevice === 'pc-01' && l.toPort === 'eth0')),
      ),
    [links],
  );

  const ipBadge = useMemo(() => {
    if (!eth0 || !isValidIp(eth0.ip)) {
      return eth0?.dhcp ? 'DHCP (awaiting lease)' : 'unassigned';
    }
    const cidr = isValidSubnetMask(eth0.subnetMask)
      ? `/${cidrFromMask(eth0.subnetMask)}`
      : '/?';
    return `${eth0.ip}${cidr}`;
  }, [eth0]);

  const buildNetworkContext = useCallback((): TerminalNetworkContext => {
    const net = useNetworkStore.getState();
    return {
      topology: {
        devices: net.devices,
        links: net.links,
        pcHardwareReady: validateBuild(installedParts).isBootable,
      },
      sourceDeviceId: 'pc-01',
      pingRunner: (sourceId, targetIp) =>
        useNetworkStore.getState().runPing(sourceId, targetIp),
    };
  }, [installedParts]);

  const welcomeLines = useMemo(
    () => getBootMotd(installedParts, buildNetworkContext()),
    // Generate initial login MOTD once when the terminal tab mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [installedParts],
  );

  const handleCommand = useCallback(
    (rawInput: string): TerminalCommandResult =>
      executeTerminalCommand(rawInput, installedParts, buildNetworkContext()),
    [installedParts, buildNetworkContext],
  );

  const handleCommandExecuted = useCallback(
    (_command: string, result: TerminalCommandResult) => {
      if (result.pingResult) {
        playBiosBeep(result.pingResult.success);
      }
    },
    [],
  );

  const runPreset = useCallback((cmd: string) => {
    setExternalCommand({
      id: seqRef.current++,
      text: cmd,
    });
  }, []);

  return (
    <div className="space-y-3">
      {/* Live NIC Telemetry Strip */}
      <div className="studio-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 font-mono text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-semibold ${
              eth0Up
                ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/12 text-amber-300'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                eth0Up ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            eth0 {eth0Up ? 'LINK UP' : 'NO CARRIER'}
          </span>
          <span className="text-slate-300">IPv4: {ipBadge}</span>
          {eth0?.gateway && (
            <span className="text-slate-400">GW: {eth0.gateway}</span>
          )}
        </div>
        <span className="text-slate-500">
          Pings animate packets in 2D Lab &amp; Topology
        </span>
      </div>

      {/* Quick Diagnostic Preset Chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
          Presets:
        </span>
        {LAB_TERMINAL_PRESETS.map((preset) => (
          <button
            key={preset.cmd}
            type="button"
            onClick={() => runPreset(preset.cmd)}
            className="cursor-pointer rounded-lg border border-slate-800 bg-slate-950/85 px-2.5 py-1 font-mono text-[11px] text-slate-200 transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/12 hover:text-emerald-200"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Embedded XTerm.js Shell */}
      <div className="overflow-hidden rounded-xl border border-slate-700/80 bg-[#0b1117] shadow-inner">
        <div className="flex items-center justify-between border-b border-slate-800/90 bg-[#0f1722] px-3 py-1.5 font-mono text-[11px] text-slate-400">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="font-semibold text-emerald-300">
              devrig@pc-01 — xterm-256color
            </span>
          </div>
          <span className="hidden sm:inline">
            ↑/↓ History · Tab Complete · Ctrl+L Clear
          </span>
        </div>

        <XTermConsole
          welcomeLines={welcomeLines}
          prompt="devrig@pc-01:~$ "
          onCommand={handleCommand}
          onCommandExecuted={handleCommandExecuted}
          onShutdown={onCloseModal}
          externalCommand={externalCommand}
          heightClass="h-[340px] sm:h-[380px]"
        />
      </div>
    </div>
  );
}

function WorkstationHardwareSummary({
  installedParts,
  onOpenWorkbench,
}: {
  installedParts: InstalledParts;
  onOpenWorkbench?: () => void;
}) {
  const compatibility = useMemo(
    () => validateBuild(installedParts),
    [installedParts],
  );
  const installedCount = Object.values(installedParts).filter(Boolean).length;

  return (
    <div className="space-y-3">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
          compatibility.isBootable
            ? 'border-emerald-500/40 bg-emerald-500/[0.07]'
            : 'border-amber-500/40 bg-amber-500/[0.07]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              compatibility.isBootable
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : 'bg-amber-400'
            }`}
          />
          <div>
            <p className="text-xs font-semibold text-slate-100">
              {compatibility.isBootable
                ? 'Custom DevRig Online · POST Passed'
                : `Workbench Build Incomplete (${installedCount}/8 Parts)`}
            </p>
            <p className="font-mono text-[11px] text-slate-400">
              {compatibility.isBootable
                ? `Load: ${compatibility.totalWattage}W / ${compatibility.psuWattage}W PSU`
                : 'Bench test NIC active so you can practice cabling & ping anytime'}
            </p>
          </div>
        </div>

        {onOpenWorkbench && (
          <button
            type="button"
            onClick={onOpenWorkbench}
            className="cursor-pointer rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25 hover:text-white"
          >
            {compatibility.isBootable ? 'Open Workbench' : 'Build Rig →'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {WORKSTATION_SLOTS.map(({ category, label }) => {
          const part = installedParts[category];
          return (
            <div
              key={category}
              className="studio-inset flex items-center gap-2 rounded-lg px-2.5 py-1.5"
            >
              <DetailedPartThumbnail
                category={category}
                className="h-5 w-5 shrink-0"
              />
              <div className="min-w-0">
                <span className="block text-[9px] font-medium text-slate-500 uppercase">
                  {label}
                </span>
                <span className="block truncate font-mono text-[10px] text-slate-200">
                  {part ? part.name : 'Empty'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CableBinInspectorSection({
  onFeedback,
}: {
  onFeedback: (msg: string, tone: 'emerald' | 'amber' | 'rose') => void;
}) {
  const carryingCable = useNetworkStore((s) => s.carryingCable);
  const pickupCable = useNetworkStore((s) => s.pickupCable);
  const dropCable = useNetworkStore((s) => s.dropCable);

  const spools = [
    {
      name: 'Cat6A UTP Patch Lead (Emerald)',
      use: 'PC-01, SRV-RACK-A, and SW-01 LAN links',
      dotClass: 'bg-emerald-400',
    },
    {
      name: 'Cat6A Shielded Uplink (Sky)',
      use: 'RTR-01 WAN0 <-> WJ-01 Fiber Drop',
      dotClass: 'bg-sky-400',
    },
    {
      name: 'RJ45 8P8C Connectors (Gold)',
      use: '1000BASE-T Full-Duplex Auto-MDIX',
      dotClass: 'bg-amber-400',
    },
  ];

  return (
    <div className="space-y-3">
      <div className="studio-inset flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
        <div>
          <p className="text-sm font-semibold text-slate-100">
            {carryingCable
              ? 'You are carrying a Cat6A RJ45 Patch Cable'
              : 'Grab a Cat6A Patch Cable for Lab Wiring'}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            Walk to any lab device (PC-01, SW-01, RTR-01, WJ-01, SRV-RACK-A) and
            click an open port to plug in both ends.
          </p>
        </div>
        {carryingCable ? (
          <button
            type="button"
            onClick={() => {
              dropCable();
              playRemoveSound();
              onFeedback('Returned Cat6A patch cable to bin.', 'amber');
            }}
            className="cursor-pointer rounded-xl border border-amber-500/45 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 transition-colors hover:border-amber-400 hover:bg-amber-500/25"
          >
            Return Cable
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              pickupCable();
              playInstallSound();
              onFeedback(
                'Picked up Cat6A patch cable! Walk to a device and press E to patch.',
                'emerald',
              );
            }}
            className="cursor-pointer rounded-xl border border-emerald-500/50 bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-100 transition-colors hover:border-emerald-400 hover:bg-emerald-500/30"
          >
            Pick Up Cat6A Cable
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {spools.map((spool) => (
          <div key={spool.name} className="studio-inset rounded-xl p-3">
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${spool.dotClass}`} />
              <span className="text-xs font-semibold text-slate-200">
                {spool.name}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">{spool.use}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function NetworkLab({ onOpenWorkbench }: NetworkLabProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LabScene | null>(null);

  const [viewMode, setViewMode] = useState<LabViewMode>('world');
  const [workstationTab, setWorkstationTab] =
    useState<WorkstationModalTab>('config');
  const [ticketsDrawerOpen, setTicketsDrawerOpen] = useState(false);
  const [showTicketHint, setShowTicketHint] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{
    text: string;
    tone: 'emerald' | 'amber';
  } | null>(null);
  const [nearbyDevice, setNearbyDevice] = useState<LabDeviceInfo | null>(null);
  const [inspectedDevice, setInspectedDevice] = useState<LabDeviceInfo | null>(
    null,
  );
  const [modalNotice, setModalNotice] = useState<{
    text: string;
    tone: 'emerald' | 'amber' | 'rose';
  } | null>(null);

  const installedParts = useGameStore((s) => s.installedParts);
  const rigBootable = useMemo(
    () => validateBuild(installedParts).isBootable,
    [installedParts],
  );

  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const carryingCable = useNetworkStore((s) => s.carryingCable);
  const pendingPatch = useNetworkStore((s) => s.pendingPatch);
  const activeLabId = useNetworkStore((s) => s.activeLabId);
  const completedLabIds = useNetworkStore((s) => s.completedLabIds);
  const configVersion = useNetworkStore((s) => s.configVersion);
  const dropCable = useNetworkStore((s) => s.dropCable);
  const loadLabTicket = useNetworkStore((s) => s.loadLabTicket);
  const resetToSandbox = useNetworkStore((s) => s.resetToSandbox);
  const evaluateActiveLab = useNetworkStore((s) => s.evaluateActiveLab);
  const markLabComplete = useNetworkStore((s) => s.markLabComplete);
  const hydrateLabProgress = useNetworkStore((s) => s.hydrateLabProgress);
  const resetNetwork = useNetworkStore((s) => s.resetNetwork);

  // SSR-safe localStorage hydration for completed Lab Tickets
  useEffect(() => {
    hydrateLabProgress();
  }, [hydrateLabProgress]);

  const activeNetworkLevel = useMemo(
    () =>
      activeLabId
        ? VALIDATED_NETWORK_LEVELS.find((lvl) => lvl.id === activeLabId) ?? null
        : null,
    [activeLabId],
  );

  const ticketValidation = useMemo(() => {
    if (!activeNetworkLevel) return null;
    return validateNetworkLevel(activeNetworkLevel, {
      devices,
      links,
      pcHardwareReady: rigBootable,
    });
  }, [activeNetworkLevel, devices, links, rigBootable]);

  const nextTicket = useMemo(() => {
    if (!activeNetworkLevel) return null;
    const idx = VALIDATED_NETWORK_LEVELS.findIndex(
      (lvl) => lvl.id === activeNetworkLevel.id,
    );
    if (idx === -1 || idx >= VALIDATED_NETWORK_LEVELS.length - 1) return null;
    return VALIDATED_NETWORK_LEVELS[idx + 1];
  }, [activeNetworkLevel]);

  // Auto-persist completion whenever all objectives on the active Lab Ticket pass
  useEffect(() => {
    if (
      activeNetworkLevel &&
      ticketValidation?.isComplete &&
      !completedLabIds.includes(activeNetworkLevel.id)
    ) {
      markLabComplete(activeNetworkLevel.id);
      playBiosBeep(true);
    }
  }, [
    activeNetworkLevel,
    ticketValidation?.isComplete,
    completedLabIds,
    markLabComplete,
  ]);

  const handleOpenDeviceModal = useCallback((device: LabDeviceInfo) => {
    playInstallSound();
    setModalNotice(null);
    if (device.id === 'workstation') {
      setWorkstationTab('config');
    }
    setInspectedDevice(device);
  }, []);

  const handleCloseModal = useCallback(() => {
    playRemoveSound();
    setModalNotice(null);
    setInspectedDevice(null);
  }, []);

  // Mount Phaser game instance once inside client container and destroy cleanly on unmount
  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    let isMounted = true;
    const { game, scene } = createNetworkLabGame(parent, {
      onNearbyDeviceChange: (device) => {
        if (isMounted) {
          setNearbyDevice(device);
        }
      },
      onInspectDevice: (device) => {
        if (isMounted) {
          handleOpenDeviceModal(device);
        }
      },
    });
    sceneRef.current = scene;

    return () => {
      isMounted = false;
      sceneRef.current = null;
      game.destroy(true);
    };
  }, [handleOpenDeviceModal]);

  // Pause Phaser character movement whenever a modal or tickets drawer is open, or Topology View is active
  useEffect(() => {
    sceneRef.current?.setInteractionLocked(
      Boolean(inspectedDevice) || ticketsDrawerOpen || viewMode !== 'world',
    );
  }, [inspectedDevice, ticketsDrawerOpen, viewMode]);

  // ESC closes active modal, collapses Lab Tickets drawer, OR drops carried cable when walking
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (inspectedDevice) {
        event.preventDefault();
        handleCloseModal();
      } else if (ticketsDrawerOpen) {
        event.preventDefault();
        setTicketsDrawerOpen(false);
      } else if (carryingCable || pendingPatch) {
        event.preventDefault();
        dropCable();
        playRemoveSound();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    inspectedDevice,
    ticketsDrawerOpen,
    carryingCable,
    pendingPatch,
    handleCloseModal,
    dropCable,
  ]);

  const stationBadges = useMemo(() => Object.values(LAB_DEVICES), []);

  // Live suggested lab cabling checklist
  const checklist = useMemo(
    () => [
      {
        id: 'pc-sw',
        label: 'PC-01 → SW-01',
        done: hasDirectLink(links, 'pc-01', 'sw-01'),
      },
      {
        id: 'srv-sw',
        label: 'SRV-RACK-A → SW-01',
        done: hasDirectLink(links, 'srv-01', 'sw-01'),
      },
      {
        id: 'sw-rtr',
        label: 'SW-01 → RTR-01',
        done: hasDirectLink(links, 'sw-01', 'rtr-01'),
      },
      {
        id: 'rtr-wj',
        label: 'RTR-01 → WJ-01 (WAN)',
        done: hasDirectLink(links, 'rtr-01', 'wj-01'),
      },
    ],
    [links],
  );

  const inspectedNetworkId = inspectedDevice
    ? LAB_TO_NETWORK_ID[inspectedDevice.id]
    : undefined;
  const inspectedNetworkDevice = inspectedNetworkId
    ? devices[inspectedNetworkId]
    : undefined;

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Lab Studio Frame */}
      <div className="studio-panel overflow-hidden rounded-2xl p-3 sm:p-5">
        {/* Top Overlay Bar: Status Pills + View Mode Switcher */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                NETWORK LAB // FLOOR 01
              </span>

              <span className="rounded-lg border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 font-mono text-[11px] text-slate-200">
                Cables Patched:{' '}
                <strong className="text-emerald-300">{links.length}</strong>
              </span>

              <span
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
                  rigBootable
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                }`}
              >
                {rigBootable ? 'PC-01 Rig Ready' : 'PC-01 Bench NIC'}
              </span>

              {(carryingCable || pendingPatch) && (
                <button
                  type="button"
                  onClick={() => {
                    dropCable();
                    playRemoveSound();
                  }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-sky-400/60 bg-sky-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-sky-200 transition-colors hover:border-rose-400 hover:bg-rose-500/15 hover:text-rose-200"
                  title="Press ESC or click to drop cable"
                >
                  <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />
                  {pendingPatch
                    ? `Patching ${devices[pendingPatch.deviceId]?.code} (${pendingPatch.portId}) → Click destination`
                    : 'Holding Cat6A Cable'}
                  <span className="text-[10px] opacity-80">[ESC Drop]</span>
                </button>
              )}
            </div>
          </div>

          {/* View Mode Toggle: Lab Tickets | 2D Lab World | Topology View */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setTicketsDrawerOpen((open) => !open);
              }}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                ticketsDrawerOpen || activeNetworkLevel
                  ? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
                  : 'border-slate-700/90 bg-slate-900/90 text-slate-200 hover:border-amber-400/45 hover:text-amber-200'
              }`}
            >
              <span>Lab Tickets</span>
              <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px]">
                {completedLabIds.length}/{VALIDATED_NETWORK_LEVELS.length}
              </span>
            </button>

            <div
              role="tablist"
              aria-label="Network Lab View Mode"
              className="flex items-center rounded-xl border border-slate-800 bg-slate-950/80 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'world'}
                onClick={() => setViewMode('world')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  viewMode === 'world'
                    ? 'bg-emerald-500/20 text-emerald-200 shadow-sm ring-1 ring-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                2D Lab World
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'topology'}
                onClick={() => setViewMode('topology')}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  viewMode === 'topology'
                    ? 'bg-sky-500/20 text-sky-200 shadow-sm ring-1 ring-sky-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Topology View
              </button>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                resetNetwork();
                setVerifyFeedback(null);
                playRemoveSound();
              }}
              className="studio-inset cursor-pointer rounded-xl px-3 py-1.5 font-mono text-[11px] text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-300"
              title={
                activeNetworkLevel
                  ? 'Reset this ticket to its initial broken state'
                  : 'Reset lab patch cables and ping logs'
              }
            >
              {activeNetworkLevel ? 'Reset Ticket' : 'Reset Cables'}
            </button>
          </div>
        </div>

        {/* Collapsible Lab Tickets Selector Drawer */}
        {ticketsDrawerOpen && (
          <div className="mb-3.5 rounded-xl border border-slate-700/80 bg-slate-950/90 p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold tracking-wider text-amber-300 uppercase">
                  Floor 01 Network Lab Tickets ({completedLabIds.length}/
                  {VALIDATED_NETWORK_LEVELS.length} Solved)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Select a ticket to seed real OSI Layer 1, 2, 3, or 7 (DNS)
                  faults, or switch back to Free Sandbox.
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTicketsDrawerOpen(false);
                }}
                className="cursor-pointer rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-400 hover:text-slate-200"
              >
                ESC · Close
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {/* Free Sandbox Option */}
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  resetToSandbox();
                  setShowTicketHint(false);
                  setVerifyFeedback(null);
                  setTicketsDrawerOpen(false);
                  playInstallSound();
                }}
                className={`cursor-pointer rounded-xl border p-2.5 text-left transition-all ${
                  !activeNetworkLevel
                    ? 'border-emerald-400/70 bg-emerald-500/12'
                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">
                    Free Sandbox Lab
                  </span>
                  <span className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                    SANDBOX
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Open cabling &amp; CLI playground with no fixed ticket
                  constraints.
                </p>
              </button>

              {/* 8 Floor 01 Data-Driven Tickets from networkLevels.json */}
              {VALIDATED_NETWORK_LEVELS.map((level) => {
                const isActive = activeNetworkLevel?.id === level.id;
                const isSolved = completedLabIds.includes(level.id);

                return (
                  <button
                    key={level.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      loadLabTicket(level.id);
                      setShowTicketHint(false);
                      setVerifyFeedback(null);
                      setTicketsDrawerOpen(false);
                      playInstallSound();
                    }}
                    className={`cursor-pointer rounded-xl border p-2.5 text-left transition-all ${
                      isActive
                        ? 'border-amber-400/70 bg-amber-500/12'
                        : isSolved
                          ? 'border-emerald-500/35 bg-emerald-500/[0.05] hover:border-emerald-400/60'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-100">
                        #{level.order} {level.title}
                      </span>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] capitalize ${
                          isSolved
                            ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                            : TICKET_DIFFICULTY_CLASSES[level.difficulty]
                        }`}
                      >
                        {isSolved ? '✓ PASS' : level.difficulty}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-400">
                      <span className="truncate">{level.ticketFrom}</span>
                      <span>·</span>
                      {level.osiLayerFocus.map((layer) => (
                        <span
                          key={layer}
                          className={`rounded border px-1 py-0.2 ${OSI_LAYER_BADGE_CLASSES[layer]}`}
                        >
                          L{layer}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Ticket Banner OR Free Sandbox Patch Checklist */}
        {activeNetworkLevel && ticketValidation ? (
          <div
            className={`mb-3.5 space-y-2.5 rounded-xl border px-3.5 py-3 ${
              ticketValidation.isComplete
                ? 'border-emerald-500/55 bg-emerald-500/[0.08]'
                : 'border-amber-500/35 bg-slate-950/75'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-amber-200 uppercase">
                    Ticket #{activeNetworkLevel.order}/
                    {VALIDATED_NETWORK_LEVELS.length}
                  </span>
                  <h2 className="text-sm font-semibold text-slate-100">
                    {activeNetworkLevel.title}
                  </h2>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] capitalize ${
                      TICKET_DIFFICULTY_CLASSES[activeNetworkLevel.difficulty]
                    }`}
                  >
                    {activeNetworkLevel.difficulty}
                  </span>
                  {activeNetworkLevel.osiLayerFocus.map((layer) => (
                    <span
                      key={layer}
                      className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] ${OSI_LAYER_BADGE_CLASSES[layer]}`}
                    >
                      OSI L{layer}
                    </span>
                  ))}
                  <span className="font-mono text-[11px] text-slate-400">
                    From: {activeNetworkLevel.ticketFrom}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {activeNetworkLevel.briefing}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {ticketValidation.isComplete ? (
                  <span className="rounded-lg border border-emerald-400/65 bg-emerald-500/20 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-200">
                    ★ Verified &amp; Complete
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      const res = evaluateActiveLab();
                      if (!res) return;
                      if (res.isComplete) {
                        playBiosBeep(true);
                        setVerifyFeedback({
                          text: 'All objectives verified! Ticket marked complete.',
                          tone: 'emerald',
                        });
                      } else {
                        playRemoveSound();
                        const firstPending = res.checks.find((c) => !c.passed);
                        setVerifyFeedback({
                          text: firstPending
                            ? `Pending: ${firstPending.label} — ${firstPending.detail}`
                            : 'Some objectives are still pending.',
                          tone: 'amber',
                        });
                      }
                    }}
                    className="cursor-pointer rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25"
                  >
                    Verify Ticket
                  </button>
                )}
                {ticketValidation.isComplete && nextTicket && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      loadLabTicket(nextTicket.id);
                      setShowTicketHint(false);
                      setVerifyFeedback(null);
                      playInstallSound();
                    }}
                    className="cursor-pointer rounded-lg border border-sky-400/55 bg-sky-500/20 px-2.5 py-1 font-mono text-[11px] font-semibold text-sky-100 transition-colors hover:bg-sky-500/30"
                  >
                    Next Ticket →
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowTicketHint((prev) => !prev);
                  }}
                  className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-amber-300 transition-colors hover:border-amber-400/50"
                >
                  {showTicketHint ? 'Hide Hint' : 'Show Hint'}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    resetToSandbox();
                    setShowTicketHint(false);
                    setVerifyFeedback(null);
                    playRemoveSound();
                  }}
                  className="cursor-pointer rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200"
                >
                  Sandbox
                </button>
              </div>
            </div>

            {verifyFeedback && !ticketValidation.isComplete && (
              <div
                className={`rounded-lg border px-3 py-1.5 font-mono text-[11px] ${
                  verifyFeedback.tone === 'emerald'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-500/35 bg-amber-500/[0.08] text-amber-200'
                }`}
              >
                {verifyFeedback.text}
              </div>
            )}

            {showTicketHint && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/[0.08] px-3 py-2 text-xs text-amber-200">
                <strong className="font-mono uppercase">Engineer Hint: </strong>
                {activeNetworkLevel.hint}
              </div>
            )}

            {/* Live Objective Checklist (PASS / PENDING) */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Objectives ({ticketValidation.completedCount}/
                {ticketValidation.totalCount}):
              </span>
              {ticketValidation.checks.map((check) => (
                <span
                  key={check.id}
                  title={check.detail}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-mono text-[11px] ${
                    check.passed
                      ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800 bg-slate-900/80 text-slate-300'
                  }`}
                >
                  <span
                    className={`rounded px-1 py-0.2 text-[9px] font-bold tracking-wider uppercase ${
                      check.passed
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {check.passed ? 'PASS' : 'PENDING'}
                  </span>
                  <span>{check.label}</span>
                </span>
              ))}
            </div>
          </div>
        ) : (
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/55 px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Sandbox Checklist:
              </span>
              {checklist.map((item) => (
                <span
                  key={item.id}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                    item.done
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                      : 'border-slate-800 bg-slate-900/70 text-slate-400'
                  }`}
                >
                  <span>{item.done ? '✓' : '○'}</span>
                  <span>{item.label}</span>
                </span>
              ))}
            </div>

            {viewMode === 'world' && (
              <div className="hidden items-center gap-2 font-mono text-[11px] text-slate-400 md:flex">
                <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-slate-200">
                  WASD
                </kbd>
                <span>Move</span>
                <span className="text-slate-700">·</span>
                <kbd className="rounded border border-emerald-500/40 bg-emerald-950/60 px-1.5 py-0.5 text-emerald-300">
                  E
                </kbd>
                <span>Inspect / Patch</span>
              </div>
            )}
          </div>
        )}

        {/* Main Viewport: Phaser 2D World & React Flow Live Topology */}
        <div className="studio-inset relative mx-auto aspect-[3/2] w-full max-w-[1020px] overflow-hidden rounded-xl bg-[#090d14]">
          {/* Keep Phaser container mounted so player position persists across view toggles */}
          <div
            className={
              viewMode === 'world' ? 'relative h-full w-full' : 'hidden'
            }
          >
            <div ref={containerRef} className="h-full w-full" />

            {/* Floating Bottom-Center Contextual Interaction Prompt Pill */}
            {nearbyDevice && !inspectedDevice && (
              <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center px-4">
                <button
                  type="button"
                  onClick={() => handleOpenDeviceModal(nearbyDevice)}
                  className="pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-full border border-emerald-400/50 bg-[#080d14]/92 px-4 py-2 text-xs font-medium text-slate-100 shadow-[0_10px_30px_rgba(0,0,0,0.75),0_0_20px_rgba(16,185,129,0.2)] backdrop-blur-md transition-transform hover:scale-[1.02] hover:border-emerald-300"
                >
                  <span className="rounded-md border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                    E
                  </span>
                  <span>
                    {pendingPatch && nearbyDevice.id !== 'cable_box'
                      ? 'Press E to complete cable patch at '
                      : nearbyDevice.id === 'cable_box'
                        ? 'Press E to open '
                        : 'Press E to inspect & patch '}
                    <strong className="font-semibold text-white">
                      {nearbyDevice.name}
                    </strong>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    ({nearbyDevice.code})
                  </span>
                </button>
              </div>
            )}
          </div>

          {viewMode === 'topology' && (
            <NetworkTopology onInspectDevice={handleOpenDeviceModal} />
          )}
        </div>

        {/* Quick Lab Station Directory Strip */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 px-1 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {stationBadges.map((station) => {
              const isNearby =
                viewMode === 'world' && nearbyDevice?.id === station.id;
              return (
                <button
                  key={station.id}
                  type="button"
                  onClick={() => handleOpenDeviceModal(station)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    isNearby
                      ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800/90 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                  title={`Inspect & patch ${station.name}`}
                >
                  {station.code} · {station.name}
                </button>
              );
            })}
          </div>

          <span className="font-mono text-[11px] text-slate-500">
            Click any station pill to open inspector
          </span>
        </div>
      </div>

      {/* Sleek Glassmorphic Device Inspection & Patching Modal */}
      {inspectedDevice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lab-device-modal-title"
          onClick={handleCloseModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`studio-panel relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-700/70 shadow-2xl ${
              inspectedDevice.id === 'workstation' ? 'max-w-4xl' : 'max-w-3xl'
            }`}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-800/90 px-5 py-4 sm:px-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-slate-200">
                    {inspectedDevice.code}
                  </span>
                  <span
                    className={`rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                      ACCENT_BADGE_CLASSES[inspectedDevice.accentTone]
                    }`}
                  >
                    {inspectedDevice.osiLayer}
                  </span>
                </div>
                <h2
                  id="lab-device-modal-title"
                  className="mt-2 text-lg font-semibold tracking-tight text-slate-100 sm:text-xl"
                >
                  {inspectedDevice.name}
                </h2>
                <p className="font-mono text-xs text-slate-400">
                  {inspectedDevice.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                className="studio-inset cursor-pointer rounded-xl px-3 py-1.5 font-mono text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
              >
                ESC · Close
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
              {/* Live Action Feedback Toast inside Modal */}
              {modalNotice && (
                <div
                  className={`rounded-xl border px-3.5 py-2 font-mono text-xs ${
                    modalNotice.tone === 'emerald'
                      ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-200'
                      : modalNotice.tone === 'amber'
                        ? 'border-amber-500/45 bg-amber-500/12 text-amber-200'
                        : 'border-rose-500/45 bg-rose-500/12 text-rose-200'
                  }`}
                >
                  {modalNotice.text}
                </div>
              )}

              {/* Workstation Tab Switcher (Ports & IPv4 Config | Terminal XTerm) */}
              {inspectedDevice.id === 'workstation' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-950/70 p-1.5">
                  <div
                    role="tablist"
                    aria-label="PC-01 Workstation Panels"
                    className="flex items-center gap-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={workstationTab === 'config'}
                      onClick={() => setWorkstationTab('config')}
                      className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                        workstationTab === 'config'
                          ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Ports &amp; IPv4 Config
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={workstationTab === 'terminal'}
                      onClick={() => setWorkstationTab('terminal')}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-all ${
                        workstationTab === 'terminal'
                          ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Terminal (XTerm)
                    </button>
                  </div>

                  <span className="hidden pr-2 font-mono text-[11px] text-slate-500 sm:inline">
                    {workstationTab === 'terminal'
                      ? 'Phaser movement paused while typing'
                      : 'Configure NIC or jump to XTerm CLI'}
                  </span>
                </div>
              )}

              {/* Interactive RJ45 Port Patch Matrix for all networkable devices (hidden on PC-01 Terminal tab) */}
              {inspectedNetworkDevice &&
                (inspectedDevice.id !== 'workstation' ||
                  workstationTab === 'config') && (
                  <InteractivePortMatrix
                    device={inspectedNetworkDevice}
                    onStatusFeedback={(text, tone) =>
                      setModalNotice({ text, tone })
                    }
                  />
                )}

              {/* Cable Bin Pickup Controls */}
              {inspectedDevice.id === 'cable_box' && (
                <CableBinInspectorSection
                  onFeedback={(text, tone) => setModalNotice({ text, tone })}
                />
              )}

              {/* Workstation Tabs: Ports & IPv4 Config vs. Embedded XTerm.js Shell */}
              {inspectedDevice.id === 'workstation' &&
                workstationTab === 'config' && (
                  <>
                    <InterfaceConfigEditor
                      key={`pc-01-${activeLabId ?? 'sandbox'}-${configVersion}`}
                      deviceId="pc-01"
                      portId="eth0"
                      allowDhcp
                      onSaved={(msg) =>
                        setModalNotice({ text: msg, tone: 'emerald' })
                      }
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/[0.06] px-4 py-2.5">
                      <p className="text-xs text-slate-300">
                        Ready to test{' '}
                        <code className="font-mono text-emerald-300">
                          ip addr
                        </code>
                        ,{' '}
                        <code className="font-mono text-emerald-300">
                          ping 8.8.8.8
                        </code>
                        , or{' '}
                        <code className="font-mono text-emerald-300">
                          traceroute
                        </code>
                        ?
                      </p>
                      <button
                        type="button"
                        onClick={() => setWorkstationTab('terminal')}
                        className="cursor-pointer rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1 font-mono text-xs font-semibold text-sky-200 transition-colors hover:border-sky-300 hover:bg-sky-500/25 hover:text-white"
                      >
                        Open Terminal (XTerm) →
                      </button>
                    </div>
                    <WorkstationHardwareSummary
                      installedParts={installedParts}
                      onOpenWorkbench={
                        onOpenWorkbench
                          ? () => {
                              setInspectedDevice(null);
                              onOpenWorkbench();
                            }
                          : undefined
                      }
                    />
                  </>
                )}

              {inspectedDevice.id === 'workstation' &&
                workstationTab === 'terminal' && (
                  <WorkstationTerminalPanel
                    installedParts={installedParts}
                    onCloseModal={handleCloseModal}
                  />
                )}

              {/* Server Rack IPv4 Config Editor */}
              {inspectedDevice.id === 'server_rack' && (
                <InterfaceConfigEditor
                  key={`srv-01-${activeLabId ?? 'sandbox'}-${configVersion}`}
                  deviceId="srv-01"
                  portId="eth0"
                  allowDhcp={false}
                  onSaved={(msg) =>
                    setModalNotice({ text: msg, tone: 'emerald' })
                  }
                />
              )}

              {/* Router Gateway Reference Summary */}
              {inspectedDevice.id === 'router' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="studio-inset rounded-xl p-3.5 font-mono text-xs">
                    <span className="font-semibold text-amber-300">
                      LAN0 · Default Gateway
                    </span>
                    <p className="mt-1.5 text-slate-200">192.168.1.1 / 24</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      DHCP Pool: 192.168.1.100–199 · Patch to SW-01
                    </p>
                  </div>
                  <div className="studio-inset rounded-xl p-3.5 font-mono text-xs">
                    <span className="font-semibold text-sky-300">
                      WAN0 · ISP Fiber Uplink
                    </span>
                    <p className="mt-1.5 text-slate-200">203.0.113.14 / 30</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      PAT NAT44 · Patch wan0 → WJ-01 (drop0) for Internet
                    </p>
                  </div>
                </div>
              )}

              {/* Educational OSI Layer Architecture Note */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-4">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-emerald-400 uppercase">
                  OSI Architecture Note — {inspectedDevice.osiLayer}
                </span>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {inspectedDevice.osiExplanation}
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/90 bg-slate-950/50 px-5 py-3.5 sm:px-6">
              <span className="font-mono text-[11px] text-slate-500">
                {pendingPatch
                  ? `Active cable end in ${devices[pendingPatch.deviceId]?.code} (${pendingPatch.portId}) — close & open target device`
                  : 'Switch to Topology View anytime to inspect live graph edges'}
              </span>
              <button
                type="button"
                onClick={handleCloseModal}
                className="cursor-pointer rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25 hover:text-white"
              >
                {viewMode === 'world' ? 'Resume Lab Walk' : 'Done'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
