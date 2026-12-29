'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DetailedPartThumbnail } from '@/components/RigGraphics';
import { createNetworkLabGame } from '@/game/config';
import type { LabScene } from '@/game/scenes/LabScene';
import { LAB_DEVICES, type LabDeviceId, type LabDeviceInfo } from '@/game/types';
import { validateBuild } from '@/lib/compatibility';
import { playInstallSound, playRemoveSound } from '@/lib/sound';
import { useGameStore, type InstalledParts } from '@/store/useGameStore';
import type { PartCategory } from '@/types/hardware';

export interface NetworkLabProps {
  onOpenWorkbench?: () => void;
}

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

function WorkstationInspectorSection({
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
    <div className="space-y-4">
      {/* Live Rig Status Banner */}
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
                ? 'Custom DevRig Online · Ready for Network Patching'
                : installedCount === 0
                  ? 'No Rig Assembled on Workbench Yet'
                  : `Incomplete / Non-Bootable Rig (${installedCount}/8 Parts Installed)`}
            </p>
            <p className="font-mono text-[11px] text-slate-400">
              {compatibility.isBootable
                ? `System Load: ${compatibility.totalWattage}W / ${compatibility.psuWattage}W PSU · POST Nominal`
                : `${compatibility.errors.length} hardware check(s) remaining before host OS can transmit packets`}
            </p>
          </div>
        </div>

        {onOpenWorkbench && (
          <button
            type="button"
            onClick={onOpenWorkbench}
            className="cursor-pointer rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25 hover:text-white"
          >
            {compatibility.isBootable ? 'Modify in Workbench' : 'Go to Workbench →'}
          </button>
        )}
      </div>

      {/* Live Installed Hardware Readout from Zustand */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {WORKSTATION_SLOTS.map(({ category, label }) => {
          const part = installedParts[category];
          const isOptionalIgpu =
            category === 'gpu' &&
            !part &&
            Boolean(installedParts.cpu?.hasIntegratedGraphics);

          return (
            <div
              key={category}
              className="studio-inset flex items-center gap-2.5 rounded-xl px-3 py-2"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900/90 p-1">
                <DetailedPartThumbnail category={category} className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] font-medium tracking-wider text-slate-400 uppercase">
                  {label}
                </span>
                <span
                  className={`block truncate font-mono text-xs ${
                    part
                      ? 'font-medium text-slate-100'
                      : isOptionalIgpu
                        ? 'text-sky-300'
                        : 'text-slate-500'
                  }`}
                >
                  {part
                    ? part.name
                    : isOptionalIgpu
                      ? 'Integrated CPU Graphics Active'
                      : 'Empty Slot'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SwitchPortsInspectorSection() {
  const ports = Array.from({ length: 8 }, (_, idx) => ({
    portNumber: idx + 1,
    interfaceName: `Gi0/${idx + 1}`,
    roleHint:
      idx === 0
        ? 'Reserved Uplink (RTR-01)'
        : idx === 1
          ? 'Wall Patch Drop (WJ-01)'
          : idx === 2 || idx === 3
            ? 'Server Rack Hosts'
            : 'Access Port (VLAN 1)',
  }));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
          8-Port Gigabit RJ45 Switchport Matrix
        </span>
        <span className="font-mono text-[11px] text-slate-400">
          0 / 8 Link Lights Active (Step 3 Wiring)
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {ports.map((port) => (
          <div
            key={port.interfaceName}
            className="studio-inset flex flex-col justify-between rounded-xl p-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-slate-200">
                {port.interfaceName}
              </span>
              <span className="h-2 w-2 rounded-full bg-slate-700" title="Link Down" />
            </div>

            {/* Crisp Mini RJ45 Jack Illustration */}
            <div className="my-2 flex items-center justify-center">
              <svg
                viewBox="0 0 36 24"
                className="h-6 w-9 text-slate-600"
                aria-hidden="true"
              >
                <rect
                  x="2"
                  y="2"
                  width="32"
                  height="20"
                  rx="3"
                  fill="#06090f"
                  stroke="#283548"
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
                    fill="#b45309"
                  />
                ))}
              </svg>
            </div>

            <div>
              <span className="inline-block rounded border border-slate-800 bg-slate-950/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                DISCONNECTED
              </span>
              <p className="mt-1 truncate text-[10px] text-slate-500">
                {port.roleHint}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RouterGatewayInspectorSection() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="studio-inset rounded-xl p-3.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs font-semibold text-emerald-300">
            WAN0 · ISP Fiber ONT
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            LINK UP
          </span>
        </div>
        <dl className="mt-2.5 space-y-1 font-mono text-xs">
          <div className="flex justify-between">
            <dt className="text-slate-500">Public IPv4:</dt>
            <dd className="text-slate-200">203.0.113.14 / 30</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">ISP Next-Hop:</dt>
            <dd className="text-slate-200">203.0.113.13</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">NAT Overload:</dt>
            <dd className="text-emerald-300">PAT Enabled</dd>
          </div>
        </dl>
      </div>

      <div className="studio-inset rounded-xl p-3.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs font-semibold text-amber-300">
            LAN0 · Default Gateway
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            NO CARRIER
          </span>
        </div>
        <dl className="mt-2.5 space-y-1 font-mono text-xs">
          <div className="flex justify-between">
            <dt className="text-slate-500">Gateway IP:</dt>
            <dd className="font-semibold text-slate-100">192.168.1.1 / 24</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">DHCP Pool:</dt>
            <dd className="text-slate-200">.100 – .199</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Patch Target:</dt>
            <dd className="text-amber-300">SW-01 (Gi0/1)</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

function PhysicalLayerExtraSection({ deviceId }: { deviceId: LabDeviceId }) {
  if (deviceId === 'cable_box') {
    const spools = [
      {
        name: 'Cat6 UTP Patch Lead (Emerald)',
        use: 'Workstation & Server Access Links',
        dotClass: 'bg-emerald-400',
      },
      {
        name: 'Cat6A Shielded Uplink (Sky)',
        use: 'Switch-to-Router Trunk / Wall Drop',
        dotClass: 'bg-sky-400',
      },
      {
        name: 'Rollover Console Lead (Amber)',
        use: 'Out-of-Band CLI Serial Management',
        dotClass: 'bg-amber-400',
      },
    ];
    return (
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
    );
  }

  if (deviceId === 'wall_jack') {
    const pins = [
      { pin: '1', pair: 'White/Orange', signal: 'BI_DA+' },
      { pin: '2', pair: 'Orange', signal: 'BI_DA-' },
      { pin: '3', pair: 'White/Green', signal: 'BI_DB+' },
      { pin: '4', pair: 'Blue', signal: 'BI_DC+' },
      { pin: '5', pair: 'White/Blue', signal: 'BI_DC-' },
      { pin: '6', pair: 'Green', signal: 'BI_DB-' },
      { pin: '7', pair: 'White/Brown', signal: 'BI_DD+' },
      { pin: '8', pair: 'Brown', signal: 'BI_DD-' },
    ];
    return (
      <div className="studio-inset rounded-xl p-3">
        <p className="mb-2 text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
          TIA/EIA-568B 1000BASE-T Pinout Reference
        </p>
        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] sm:grid-cols-4">
          {pins.map((item) => (
            <div
              key={item.pin}
              className="rounded-lg border border-slate-800/90 bg-slate-950/70 px-2 py-1"
            >
              <span className="text-sky-400">P{item.pin}</span>{' '}
              <span className="text-slate-300">{item.pair}</span>
              <span className="block text-[10px] text-slate-500">
                {item.signal}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}

export default function NetworkLab({ onOpenWorkbench }: NetworkLabProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LabScene | null>(null);

  const [nearbyDevice, setNearbyDevice] = useState<LabDeviceInfo | null>(null);
  const [inspectedDevice, setInspectedDevice] = useState<LabDeviceInfo | null>(
    null,
  );

  const installedParts = useGameStore((s) => s.installedParts);
  const rigBootable = useMemo(
    () => validateBuild(installedParts).isBootable,
    [installedParts],
  );

  const handleOpenDeviceModal = useCallback((device: LabDeviceInfo) => {
    playInstallSound();
    setInspectedDevice(device);
  }, []);

  const handleCloseModal = useCallback(() => {
    playRemoveSound();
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

  // Pause character movement whenever an inspection modal is open
  useEffect(() => {
    sceneRef.current?.setInteractionLocked(Boolean(inspectedDevice));
  }, [inspectedDevice]);

  // Close active inspection modal with Escape key
  useEffect(() => {
    if (!inspectedDevice) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleCloseModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedDevice, handleCloseModal]);

  const stationBadges = useMemo(() => Object.values(LAB_DEVICES), []);

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Lab Studio Frame */}
      <div className="studio-panel overflow-hidden rounded-2xl p-3 sm:p-5">
        {/* Top Context Strip */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 px-1">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                NETWORK LAB // FLOOR 01
              </span>
              <span
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
                  rigBootable
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                }`}
              >
                {rigBootable ? 'PC-01 Rig Ready' : 'PC-01 Rig Unbuilt'}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-400 sm:text-sm">
              Walk up to workstations, switches, routers, and patch drops to
              inspect physical ports and OSI layer architecture.
            </p>
          </div>

          {/* Controls Chip */}
          <div className="studio-inset flex flex-wrap items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-300">
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                WASD
              </kbd>
              <span className="text-slate-500">/</span>
              <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                Arrows
              </kbd>
              <span className="text-slate-400">Move</span>
            </span>
            <span className="h-3.5 w-px bg-slate-800" />
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-emerald-500/40 bg-emerald-950/60 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300">
                E
              </kbd>
              <span className="text-slate-400">Inspect</span>
            </span>
          </div>
        </div>

        {/* Phaser 3/4 WebGL Viewport Wrapper */}
        <div className="studio-inset relative mx-auto aspect-[3/2] w-full max-w-[1020px] overflow-hidden rounded-xl bg-[#090d14]">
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
                  Press <strong className="text-emerald-300">E</strong> to
                  inspect{' '}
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

        {/* Quick Lab Station Directory Strip */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 px-1 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {stationBadges.map((station) => {
              const isNearby = nearbyDevice?.id === station.id;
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
                  title={`Inspect ${station.name}`}
                >
                  {station.code} · {station.name}
                </button>
              );
            })}
          </div>

          <span className="font-mono text-[11px] text-slate-500">
            6 Interactive Lab Stations
          </span>
        </div>
      </div>

      {/* Sleek Glassmorphic Device Inspection Modal */}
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
            className="studio-panel relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-700/70 shadow-2xl"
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
              <p className="text-sm leading-relaxed text-slate-300">
                {inspectedDevice.summary}
              </p>

              {/* Station-Specific Interactive Telemetry */}
              {inspectedDevice.id === 'workstation' && (
                <WorkstationInspectorSection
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
              )}

              {inspectedDevice.id === 'switch' && (
                <SwitchPortsInspectorSection />
              )}

              {inspectedDevice.id === 'router' && (
                <RouterGatewayInspectorSection />
              )}

              {(inspectedDevice.id === 'cable_box' ||
                inspectedDevice.id === 'wall_jack') && (
                <PhysicalLayerExtraSection deviceId={inspectedDevice.id} />
              )}

              {/* Key Hardware / Interface Specs */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {inspectedDevice.specs.map((spec) => (
                  <div
                    key={spec.label}
                    className="studio-inset rounded-xl px-3.5 py-2.5"
                  >
                    <span className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                      {spec.label}
                    </span>
                    <span className="mt-1 block font-mono text-xs font-medium text-slate-200">
                      {spec.value}
                    </span>
                  </div>
                ))}
              </div>

              {/* Educational OSI Layer Architecture Card */}
              <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold tracking-wider text-emerald-400 uppercase">
                    OSI Architecture Note — {inspectedDevice.osiLayer}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {inspectedDevice.osiExplanation}
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-slate-800/90 bg-slate-950/50 px-5 py-3.5 sm:px-6">
              <span className="font-mono text-[11px] text-slate-500">
                Step 3 Preview: Interactive RJ45 Cabling &amp; Packet Tracer
              </span>
              <button
                type="button"
                onClick={handleCloseModal}
                className="cursor-pointer rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25 hover:text-white"
              >
                Resume Lab Walk
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
