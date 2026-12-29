'use client';

import '@xyflow/react/dist/style.css';

import { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { cidrFromMask, isValidIp, isValidSubnetMask } from '@/engine/network/ipv4';
import type {
  CableLink,
  NetworkDevice,
  NetworkDeviceId,
} from '@/engine/network/types';
import { LAB_DEVICES, type LabDeviceInfo } from '@/game/types';
import {
  NETWORK_TO_LAB_ID,
  useNetworkStore,
} from '@/store/useNetworkStore';

interface StudioNodeData extends Record<string, unknown> {
  device: NetworkDevice;
  connectedPorts: string[];
  osiTag: string;
  accent: 'emerald' | 'sky' | 'amber';
  isTraced: boolean;
  traceSuccess: boolean;
  onSelect: (deviceId: NetworkDeviceId) => void;
}

type StudioNodeType = Node<StudioNodeData, 'studioDevice'>;

function formatDeviceIpSummary(device: NetworkDevice): string {
  if (device.role === 'switch') {
    return 'Layer 2 Switching · VLAN 1';
  }
  if (device.role === 'wan_demarc') {
    return 'ISP Fiber Demarcation';
  }
  const primary = device.interfaces.eth0 ?? device.interfaces.lan0;
  if (!primary) return 'No IPv4 Interface';
  if (!isValidIp(primary.ip)) {
    return primary.dhcp ? 'DHCP (Awaiting Lease)' : 'IP Unassigned';
  }
  const cidr = isValidSubnetMask(primary.subnetMask)
    ? `/${cidrFromMask(primary.subnetMask)}`
    : '/?';
  return `${primary.ip}${cidr}`;
}

function StudioDeviceNode({ data }: NodeProps<StudioNodeType>) {
  const { device, connectedPorts, osiTag, accent, isTraced, traceSuccess, onSelect } =
    data;
  const isLinked = connectedPorts.length > 0;
  const ipSummary = formatDeviceIpSummary(device);

  const borderClass = isTraced
    ? traceSuccess
      ? 'border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.32)]'
      : 'border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.3)]'
    : isLinked
      ? 'border-slate-700/90 hover:border-emerald-500/60'
      : 'border-slate-800/90 hover:border-slate-600';

  const badgeTone =
    accent === 'emerald'
      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
      : accent === 'sky'
        ? 'border-sky-500/40 bg-sky-500/12 text-sky-300'
        : 'border-amber-500/40 bg-amber-500/12 text-amber-300';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(device.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(device.id);
        }
      }}
      className={`w-[228px] cursor-pointer rounded-2xl border bg-[#0d131d]/95 p-3.5 text-left backdrop-blur-md transition-all ${borderClass}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-950 !bg-emerald-400"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-950 !bg-sky-400"
      />
      <Handle
        type="target"
        id="top"
        position={Position.Top}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-950 !bg-emerald-400"
      />
      <Handle
        type="source"
        id="bottom"
        position={Position.Bottom}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-950 !bg-sky-400"
      />

      {/* Node Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isTraced
                ? traceSuccess
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : 'bg-rose-400 shadow-[0_0_8px_#f43f5e]'
                : isLinked
                  ? 'bg-emerald-400'
                  : 'bg-slate-600'
            }`}
          />
          <span className="font-mono text-xs font-bold text-slate-100">
            {device.code}
          </span>
        </div>
        <span
          className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${badgeTone}`}
        >
          {osiTag}
        </span>
      </div>

      {/* Device Name & IP Readout */}
      <p className="mt-2 truncate text-xs font-semibold text-slate-200">
        {device.name}
      </p>
      <p className="mt-0.5 font-mono text-[11px] text-emerald-300/90">
        {ipSummary}
      </p>

      {/* Active Port Pills */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1 border-t border-slate-800/80 pt-2">
        {connectedPorts.length > 0 ? (
          connectedPorts.map((portId) => (
            <span
              key={portId}
              className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300"
            >
              {portId}: UP
            </span>
          ))
        ) : (
          <span className="font-mono text-[10px] text-slate-500">
            0 / {device.ports.length} ports patched
          </span>
        )}
      </div>
    </div>
  );
}

const NODE_TYPES = {
  studioDevice: StudioDeviceNode,
};

const NODE_POSITIONS: Record<NetworkDeviceId, { x: number; y: number }> = {
  'pc-01': { x: 40, y: 245 },
  'srv-01': { x: 40, y: 55 },
  'sw-01': { x: 350, y: 150 },
  'rtr-01': { x: 660, y: 150 },
  'wj-01': { x: 660, y: 345 },
};

const DEVICE_OSI_SHORT: Record<NetworkDeviceId, string> = {
  'pc-01': 'L1–L7',
  'srv-01': 'L1–L7',
  'sw-01': 'L2 Switch',
  'rtr-01': 'L3 Router',
  'wj-01': 'L1 WAN',
};

function isEdgeTraversedByHops(
  link: CableLink,
  hops: readonly NetworkDeviceId[],
): boolean {
  for (let i = 0; i < hops.length - 1; i++) {
    const a = hops[i];
    const b = hops[i + 1];
    if (
      (link.fromDevice === a && link.toDevice === b) ||
      (link.fromDevice === b && link.toDevice === a)
    ) {
      return true;
    }
  }
  return false;
}

function isWanUplink(link: CableLink): boolean {
  const hasRouterWan =
    (link.fromDevice === 'rtr-01' && link.fromPort === 'wan0') ||
    (link.toDevice === 'rtr-01' && link.toPort === 'wan0');
  const hasWallDrop =
    (link.fromDevice === 'wj-01' && link.fromPort === 'drop0') ||
    (link.toDevice === 'wj-01' && link.toPort === 'drop0');
  return hasRouterWan && hasWallDrop;
}

function orientLinkForGraph(link: CableLink): {
  source: NetworkDeviceId;
  target: NetworkDeviceId;
  sourcePort: string;
  targetPort: string;
  isVerticalWan: boolean;
} {
  const isVerticalWan =
    (link.fromDevice === 'rtr-01' && link.toDevice === 'wj-01') ||
    (link.fromDevice === 'wj-01' && link.toDevice === 'rtr-01');

  if (isVerticalWan) {
    if (link.fromDevice === 'rtr-01') {
      return {
        source: 'rtr-01',
        target: 'wj-01',
        sourcePort: link.fromPort,
        targetPort: link.toPort,
        isVerticalWan: true,
      };
    }
    return {
      source: 'rtr-01',
      target: 'wj-01',
      sourcePort: link.toPort,
      targetPort: link.fromPort,
      isVerticalWan: true,
    };
  }

  // Orient horizontal LAN edges left-to-right so handles never loop backwards
  const fromX = NODE_POSITIONS[link.fromDevice].x;
  const toX = NODE_POSITIONS[link.toDevice].x;
  if (fromX <= toX) {
    return {
      source: link.fromDevice,
      target: link.toDevice,
      sourcePort: link.fromPort,
      targetPort: link.toPort,
      isVerticalWan: false,
    };
  }
  return {
    source: link.toDevice,
    target: link.fromDevice,
    sourcePort: link.toPort,
    targetPort: link.fromPort,
    isVerticalWan: false,
  };
}

export interface NetworkTopologyProps {
  onInspectDevice: (device: LabDeviceInfo) => void;
}

export function NetworkTopology({ onInspectDevice }: NetworkTopologyProps) {
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const lastPacketTrace = useNetworkStore((s) => s.lastPacketTrace);

  const nodes = useMemo<StudioNodeType[]>(() => {
    const tracedSet = new Set(lastPacketTrace?.hops ?? []);
    const traceSuccess = Boolean(lastPacketTrace?.success);

    return (Object.values(devices) as NetworkDevice[]).map((device) => {
      const labId = NETWORK_TO_LAB_ID[device.id];
      const labMeta = LAB_DEVICES[labId];
      const connectedPorts = links
        .filter((l) => l.status === 'up')
        .flatMap((l) => {
          const out: string[] = [];
          if (l.fromDevice === device.id) out.push(l.fromPort);
          if (l.toDevice === device.id) out.push(l.toPort);
          return out;
        });

      return {
        id: device.id,
        type: 'studioDevice',
        position: NODE_POSITIONS[device.id],
        data: {
          device,
          connectedPorts,
          osiTag: DEVICE_OSI_SHORT[device.id],
          accent: labMeta.accentTone,
          isTraced: tracedSet.has(device.id),
          traceSuccess,
          onSelect: (deviceId: NetworkDeviceId) => {
            onInspectDevice(LAB_DEVICES[NETWORK_TO_LAB_ID[deviceId]]);
          },
        },
      };
    });
  }, [devices, links, lastPacketTrace, onInspectDevice]);

  const edges = useMemo<Edge[]>(() => {
    const hops = lastPacketTrace?.hops ?? [];
    const traceSuccess = Boolean(lastPacketTrace?.success);

    return links.map((link) => {
      const isTraversed = isEdgeTraversedByHops(link, hops);
      const isWan = isWanUplink(link);
      const oriented = orientLinkForGraph(link);

      // Keep LAN Cat6A strictly emerald (including SW-01 <-> RTR-01 lan0)
      // and WAN Uplink strictly cyan/sky (RTR-01 wan0 <-> WJ-01 drop0)
      const stroke = isTraversed
        ? traceSuccess
          ? isWan
            ? '#7dd3fc'
            : '#34d399'
          : '#f43f5e'
        : isWan
          ? '#38bdf8'
          : '#10b981';

      return {
        id: link.id,
        source: oriented.source,
        target: oriented.target,
        sourceHandle: oriented.isVerticalWan ? 'bottom' : undefined,
        targetHandle: oriented.isVerticalWan ? 'top' : undefined,
        type: 'smoothstep',
        animated: isTraversed,
        label: `${oriented.sourcePort} ↔ ${oriented.targetPort}`,
        labelStyle: {
          fill: isWan ? '#bae6fd' : '#d1fae5',
          fontFamily: 'var(--font-jetbrains-mono), monospace',
          fontSize: 10,
          fontWeight: 600,
        },
        labelBgStyle: {
          fill: '#080c12',
          fillOpacity: 0.92,
          stroke: isWan ? '#0284c7' : '#059669',
        },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 4,
        style: {
          stroke,
          strokeWidth: isTraversed ? 3 : 2.2,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 14,
          height: 14,
        },
      };
    });
  }, [links, lastPacketTrace]);

  return (
    <div className="relative h-full w-full bg-[#070b11]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        minZoom={0.55}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1.2}
          color="#1f2b3e"
        />
        <Controls className="devrig-flow-controls" showInteractive={false} />
      </ReactFlow>

      {/* Topology Legend Overlay */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/90 bg-[#080c12]/90 px-3 py-1.5 font-mono text-[11px] text-slate-300 backdrop-blur-md">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          LAN Cat6A (PC / SRV / SW / RTR lan0)
        </span>
        <span className="text-slate-700">·</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-sky-400" />
          WAN Uplink (RTR wan0 ↔ WJ-01)
        </span>
        <span className="text-slate-700">·</span>
        <span className="text-slate-400">Click any node to patch / configure</span>
      </div>

      {lastPacketTrace && (
        <div
          className={`pointer-events-none absolute right-3 bottom-3 z-10 rounded-xl border px-3 py-1.5 font-mono text-[11px] backdrop-blur-md ${
            lastPacketTrace.success
              ? 'border-emerald-500/45 bg-emerald-950/75 text-emerald-200'
              : 'border-rose-500/45 bg-rose-950/75 text-rose-200'
          }`}
        >
          Last Trace ({lastPacketTrace.targetIp}):{' '}
          {lastPacketTrace.hops.map((h) => devices[h]?.code ?? h).join(' → ')}
        </div>
      )}
    </div>
  );
}
