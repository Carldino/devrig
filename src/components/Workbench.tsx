'use client';

import { useMemo, useState } from 'react';
import { BiosScreen } from '@/components/BiosScreen';
import { useGame } from '@/context/GameContext';
import {
  calculateRecommendedPsuWattage,
  calculateTotalWattage,
  PSU_HEADROOM_MULTIPLIER,
  validateBuild,
} from '@/lib/compatibility';
import type {
  CompatibilityResult,
  HardwarePart,
  PartCategory,
} from '@/types/hardware';

interface WorkbenchProps {
  onOpenShop: () => void;
}

const CATEGORY_META: Record<
  PartCategory,
  { label: string; shortLabel: string; slotHint: string }
> = {
  case: {
    label: 'PC Case',
    shortLabel: 'CASE',
    slotHint: 'Chassis enclosure & airflow',
  },
  motherboard: {
    label: 'Motherboard',
    shortLabel: 'MOBO',
    slotHint: 'Main PCB, CPU socket & DIMM slots',
  },
  cpu: {
    label: 'Processor (CPU)',
    shortLabel: 'CPU',
    slotHint: 'Seat into motherboard socket',
  },
  ram: {
    label: 'Memory (RAM)',
    shortLabel: 'RAM',
    slotHint: 'Dual-channel DIMM bay',
  },
  gpu: {
    label: 'Graphics (GPU)',
    shortLabel: 'GPU',
    slotHint: 'PCIe x16 expansion slot',
  },
  storage: {
    label: 'Storage Drive',
    shortLabel: 'STORAGE',
    slotHint: 'NVMe M.2 / SATA boot bay',
  },
  psu: {
    label: 'Power Supply (PSU)',
    shortLabel: 'PSU',
    slotHint: 'Bottom power shroud',
  },
};

const ALL_CATEGORIES: PartCategory[] = [
  'case',
  'motherboard',
  'cpu',
  'ram',
  'gpu',
  'storage',
  'psu',
];

function formatPrice(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

function getSlotBadges(part: HardwarePart): string[] {
  const badges: string[] = [];

  if (part.socket) {
    badges.push(part.socket);
  }
  if (part.ramType) {
    badges.push(part.ramType);
  }
  if (part.category === 'cpu') {
    badges.push(part.hasIntegratedGraphics ? 'iGPU' : 'No iGPU');
  }
  if (part.category === 'motherboard' && part.formFactor) {
    badges.push(part.formFactor);
  }
  if (part.category === 'case' && part.supportedFormFactors?.length) {
    badges.push(part.supportedFormFactors.join('/'));
  }
  if (part.ramCapacityGB) {
    badges.push(`${part.ramCapacityGB}GB`);
  }
  if (part.vramGB) {
    badges.push(`${part.vramGB}GB VRAM`);
  }
  if (part.storageCapacityGB && part.storageInterface) {
    const cap =
      part.storageCapacityGB >= 1000 && part.storageCapacityGB % 1000 === 0
        ? `${part.storageCapacityGB / 1000}TB`
        : `${part.storageCapacityGB}GB`;
    badges.push(`${cap} ${part.storageInterface}`);
  }
  if (part.category === 'psu' && part.wattage) {
    badges.push(`${part.wattage}W`);
    if (part.efficiencyRating) {
      badges.push(part.efficiencyRating);
    }
  } else if (part.tdp > 0) {
    badges.push(`${part.tdp}W TDP`);
  }

  return badges;
}

interface SlotCardProps {
  category: PartCategory;
  part: HardwarePart | null;
  isSelected: boolean;
  ownedMatchingCount: number;
  optionalNote?: string;
  compact?: boolean;
  onSelect: (category: PartCategory) => void;
  onRemove: (category: PartCategory) => void;
}

function SchematicSlotCard({
  category,
  part,
  isSelected,
  ownedMatchingCount,
  optionalNote,
  compact = false,
  onSelect,
  onRemove,
}: SlotCardProps) {
  const meta = CATEGORY_META[category];
  const badges = part ? getSlotBadges(part) : [];

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(category)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(category);
        }
      }}
      className={`group relative flex flex-col justify-between rounded-xl border transition-all ${
        compact ? 'p-3.5' : 'p-4'
      } cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-emerald-500/60 ${
        part
          ? isSelected
            ? 'border-emerald-400/70 bg-[#151E1B] shadow-[0_0_0_1px_rgba(52,211,153,0.25)]'
            : 'border-zinc-700/90 bg-[#151921] hover:border-zinc-600'
          : isSelected
            ? 'border-emerald-500/70 bg-emerald-500/[0.06] shadow-[0_0_0_1px_rgba(16,185,129,0.25)]'
            : 'border-dashed border-zinc-700/80 bg-[#0D1015]/90 hover:border-zinc-500/80 hover:bg-[#11151C]'
      }`}
    >
      {/* Slot Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              part
                ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.65)]'
                : 'bg-zinc-700'
            }`}
          />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            {meta.label}
          </span>
        </div>

        {part ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onRemove(category);
            }}
            className="cursor-pointer rounded-md border border-zinc-700/80 bg-zinc-900/90 px-2 py-0.5 font-mono text-[11px] font-medium text-zinc-300 transition-colors hover:border-rose-500/50 hover:bg-rose-500/15 hover:text-rose-200"
          >
            Remove
          </button>
        ) : (
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
              ownedMatchingCount > 0
                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'bg-zinc-900 text-zinc-500'
            }`}
          >
            {ownedMatchingCount > 0
              ? `${ownedMatchingCount} ready`
              : 'Empty'}
          </span>
        )}
      </div>

      {/* Slot Body */}
      {part ? (
        <div className="mt-2.5">
          <p className="text-sm font-semibold leading-snug text-zinc-100">
            {part.name}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {badges.map((badge) => (
              <span
                key={badge}
                className="rounded border border-zinc-700/80 bg-zinc-900/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-300"
              >
                {badge}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-xs text-zinc-400">
            {ownedMatchingCount > 0
              ? 'Click to select & install from Owned Inventory'
              : meta.slotHint}
          </p>
          {optionalNote && (
            <p className="mt-1 font-mono text-[10px] text-sky-400/90">
              {optionalNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function Workbench({ onOpenShop }: WorkbenchProps) {
  const { inventory, installedParts, installPart, uninstallPart, sellPart } =
    useGame();

  const [selectedCategory, setSelectedCategory] = useState<
    PartCategory | 'all'
  >('all');
  const [biosResult, setBiosResult] = useState<CompatibilityResult | null>(
    null,
  );

  // Live Power Telemetry via pure functions in src/lib/compatibility.ts
  const totalWattage = useMemo(
    () => calculateTotalWattage(installedParts),
    [installedParts],
  );
  const recommendedPsuWattage = useMemo(
    () => calculateRecommendedPsuWattage(totalWattage),
    [totalWattage],
  );
  const psuWattage = installedParts.psu?.wattage ?? 0;

  const installedCount = useMemo(
    () => Object.values(installedParts).filter(Boolean).length,
    [installedParts],
  );

  const installedCost = useMemo(
    () =>
      Object.values(installedParts).reduce(
        (sum, part) => sum + (part ? part.price : 0),
        0,
      ),
    [installedParts],
  );

  // Group owned inventory items by part ID so duplicates stay clean
  const ownedGroups = useMemo(() => {
    const map = new Map<string, { part: HardwarePart; count: number }>();
    for (const part of inventory) {
      const existing = map.get(part.id);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(part.id, { part, count: 1 });
      }
    }
    return Array.from(map.values());
  }, [inventory]);

  const ownedCountByCategory = useMemo(() => {
    const counts: Record<PartCategory, number> = {
      cpu: 0,
      motherboard: 0,
      ram: 0,
      gpu: 0,
      storage: 0,
      psu: 0,
      case: 0,
    };
    for (const part of inventory) {
      counts[part.category] += 1;
    }
    return counts;
  }, [inventory]);

  const visibleInventory = useMemo(() => {
    if (selectedCategory === 'all') {
      return ownedGroups;
    }
    return ownedGroups.filter(
      ({ part }) => part.category === selectedCategory,
    );
  }, [ownedGroups, selectedCategory]);

  // Power Meter visual calculation
  const isPsuSufficient =
    psuWattage > 0 && psuWattage >= recommendedPsuWattage;
  const isPsuUnderpowered =
    psuWattage > 0 && psuWattage < recommendedPsuWattage;
  const maxSafeTdp =
    psuWattage > 0 ? Math.floor(psuWattage / PSU_HEADROOM_MULTIPLIER) : 0;
  const powerBarPercent =
    psuWattage > 0
      ? Math.min(100, Math.round((totalWattage / psuWattage) * 100))
      : totalWattage > 0
        ? 100
        : 0;
  // 20% headroom rule means safe load ends at 1 / 1.2 = 83.3% of PSU capacity
  const safeThresholdPercent = Math.round((1 / PSU_HEADROOM_MULTIPLIER) * 100);

  const handleSelectSlot = (category: PartCategory) => {
    setSelectedCategory((prev) => (prev === category ? 'all' : category));
  };

  const handlePowerOn = () => {
    const result = validateBuild(installedParts);
    setBiosResult(result);
  };

  const cpuHasIgpu = Boolean(installedParts.cpu?.hasIntegratedGraphics);

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Workbench Bar + Prominent POWER ON Button */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-xl border border-zinc-800/90 bg-[#12151B] p-5 lg:flex-row lg:items-center">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
            2D Assembly Bay · Hardware Integration
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">
            PC Workbench
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Click any chassis slot to filter matching parts, install your
            hardware, and press{' '}
            <span className="font-mono font-semibold text-zinc-200">
              POWER ON
            </span>{' '}
            to run BIOS POST.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-4 rounded-lg border border-zinc-800 bg-[#0D1015] px-4 py-2.5 font-mono text-xs">
            <div>
              <span className="block text-[10px] uppercase text-zinc-500">
                Installed
              </span>
              <span className="text-sm font-semibold text-zinc-100">
                {installedCount} / 7
              </span>
            </div>
            <div className="h-6 w-px bg-zinc-800" />
            <div>
              <span className="block text-[10px] uppercase text-zinc-500">
                Rig Value
              </span>
              <span className="text-sm font-semibold text-zinc-100">
                {formatPrice(installedCost)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePowerOn}
            className="group flex cursor-pointer items-center gap-2.5 rounded-xl border border-emerald-400/70 bg-emerald-500/20 px-6 py-3 font-mono text-sm font-bold tracking-wider text-emerald-200 shadow-[0_0_24px_rgba(16,185,129,0.2)] transition-all hover:border-emerald-300 hover:bg-emerald-500/30 hover:text-white hover:shadow-[0_0_32px_rgba(16,185,129,0.35)] active:scale-[0.98]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4 text-emerald-300 transition-transform group-hover:scale-110"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2v10" />
              <path d="M18.4 6.6a9 9 0 1 1-12.77.04" />
            </svg>
            <span>POWER ON</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Workbench Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_390px]">
        {/* Left/Center: Live Power Meter + 2D PC Chassis Schematic */}
        <div className="space-y-6">
          {/* Live Power Meter */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#12151B] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  Live Power Meter
                </span>
                <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                  +20% Headroom Rule
                </span>
              </div>
              <span
                className={`font-mono text-xs font-semibold ${
                  isPsuUnderpowered
                    ? 'text-rose-400'
                    : isPsuSufficient
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                }`}
              >
                {psuWattage === 0
                  ? 'No PSU Installed'
                  : isPsuUnderpowered
                    ? `Overload Risk — Need >= ${recommendedPsuWattage}W PSU`
                    : `Safe Margin (Max ${maxSafeTdp}W TDP)`}
              </span>
            </div>

            {/* Meter Bar */}
            <div className="relative mt-3.5 h-3.5 w-full overflow-hidden rounded-full bg-zinc-900 ring-1 ring-inset ring-zinc-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isPsuUnderpowered
                    ? 'bg-rose-500'
                    : psuWattage === 0
                      ? 'bg-amber-500/70'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${powerBarPercent}%` }}
              />
              {psuWattage > 0 && (
                <div
                  title={`20% headroom limit (${maxSafeTdp}W max TDP for ${psuWattage}W PSU)`}
                  className="absolute inset-y-0 w-0.5 bg-zinc-200/80"
                  style={{ left: `${safeThresholdPercent}%` }}
                />
              )}
            </div>

            {/* Wattage Readouts */}
            <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs">
              <div className="rounded-lg border border-zinc-800/80 bg-[#0D1015] px-3 py-2">
                <span className="block text-[10px] uppercase text-zinc-500">
                  Est. System TDP
                </span>
                <span className="text-sm font-semibold text-zinc-100">
                  {totalWattage}W
                </span>
              </div>
              <div className="rounded-lg border border-zinc-800/80 bg-[#0D1015] px-3 py-2">
                <span className="block text-[10px] uppercase text-zinc-500">
                  Min PSU (+20%)
                </span>
                <span className="text-sm font-semibold text-amber-300">
                  {recommendedPsuWattage}W
                </span>
              </div>
              <div className="rounded-lg border border-zinc-800/80 bg-[#0D1015] px-3 py-2">
                <span className="block text-[10px] uppercase text-zinc-500">
                  Installed PSU
                </span>
                <span
                  className={`text-sm font-semibold ${
                    isPsuUnderpowered
                      ? 'text-rose-400'
                      : psuWattage > 0
                        ? 'text-emerald-400'
                        : 'text-zinc-500'
                  }`}
                >
                  {psuWattage > 0 ? `${psuWattage}W` : '0W'}
                </span>
              </div>
            </div>
          </div>

          {/* 2D Visual PC Rig Schematic / Chassis Blueprint */}
          <div className="relative rounded-2xl border-2 border-zinc-800 bg-[#0E1117] p-4 shadow-inner sm:p-5">
            {/* Chassis Top Bezel Label */}
            <div className="mb-4 flex items-center justify-between border-b border-zinc-800/80 pb-3 font-mono text-[11px] text-zinc-500">
              <div className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full bg-zinc-700" />
                <span>CHASSIS SCHEMATIC // 2D INTERNAL LAYOUT</span>
              </div>
              <span>
                {installedParts.case
                  ? installedParts.case.formFactor ?? 'ATX'
                  : 'NO ENCLOSURE'}
              </span>
            </div>

            <div className="space-y-4">
              {/* Slot 1: Case Enclosure Header */}
              <SchematicSlotCard
                category="case"
                part={installedParts.case}
                isSelected={selectedCategory === 'case'}
                ownedMatchingCount={ownedCountByCategory.case}
                onSelect={handleSelectSlot}
                onRemove={uninstallPart}
                compact
              />

              {/* Main Interior Chamber: Motherboard PCB Frame */}
              <div className="rounded-xl border border-zinc-800 bg-[#0B0E13] p-4">
                <div className="mb-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  <span>Motherboard Tray · Standoff Zone</span>
                  <span>
                    {installedParts.motherboard?.socket
                      ? `${installedParts.motherboard.socket} · ${installedParts.motherboard.ramType ?? ''}`
                      : 'Board Unmounted'}
                  </span>
                </div>

                {/* Slot 2: Motherboard */}
                <SchematicSlotCard
                  category="motherboard"
                  part={installedParts.motherboard}
                  isSelected={selectedCategory === 'motherboard'}
                  ownedMatchingCount={ownedCountByCategory.motherboard}
                  onSelect={handleSelectSlot}
                  onRemove={uninstallPart}
                  compact
                />

                {/* On-Board Component Grid (CPU + RAM side-by-side, GPU + Storage below) */}
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Slot 3: CPU Socket */}
                  <SchematicSlotCard
                    category="cpu"
                    part={installedParts.cpu}
                    isSelected={selectedCategory === 'cpu'}
                    ownedMatchingCount={ownedCountByCategory.cpu}
                    onSelect={handleSelectSlot}
                    onRemove={uninstallPart}
                  />

                  {/* Slot 4: RAM DIMM Slots */}
                  <SchematicSlotCard
                    category="ram"
                    part={installedParts.ram}
                    isSelected={selectedCategory === 'ram'}
                    ownedMatchingCount={ownedCountByCategory.ram}
                    onSelect={handleSelectSlot}
                    onRemove={uninstallPart}
                  />
                </div>

                {/* Slot 5 & 6: PCIe GPU + Storage */}
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <SchematicSlotCard
                      category="gpu"
                      part={installedParts.gpu}
                      isSelected={selectedCategory === 'gpu'}
                      ownedMatchingCount={ownedCountByCategory.gpu}
                      optionalNote={
                        cpuHasIgpu
                          ? 'Optional — installed CPU includes iGPU'
                          : undefined
                      }
                      onSelect={handleSelectSlot}
                      onRemove={uninstallPart}
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <SchematicSlotCard
                      category="storage"
                      part={installedParts.storage}
                      isSelected={selectedCategory === 'storage'}
                      ownedMatchingCount={ownedCountByCategory.storage}
                      onSelect={handleSelectSlot}
                      onRemove={uninstallPart}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Compartment: PSU Shroud */}
              <div className="rounded-xl border border-zinc-800/90 bg-[#0B0E13] p-4">
                <div className="mb-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  <span>Lower PSU Shroud · Power Rails</span>
                  <span>AC INPUT 110V–240V</span>
                </div>
                <SchematicSlotCard
                  category="psu"
                  part={installedParts.psu}
                  isSelected={selectedCategory === 'psu'}
                  ownedMatchingCount={ownedCountByCategory.psu}
                  onSelect={handleSelectSlot}
                  onRemove={uninstallPart}
                  compact
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Side Panel: Owned Inventory */}
        <aside className="flex flex-col rounded-xl border border-zinc-800/90 bg-[#12151B] p-5 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)]">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800/80 pb-3.5">
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                Owned Inventory
              </h2>
              <p className="mt-0.5 font-mono text-xs text-zinc-500">
                {selectedCategory === 'all'
                  ? `Showing all ${inventory.length} owned ${
                      inventory.length === 1 ? 'part' : 'parts'
                    }`
                  : `Filtered by ${CATEGORY_META[selectedCategory].label}`}
              </p>
            </div>

            {selectedCategory !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className="cursor-pointer rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition-colors hover:border-zinc-600 hover:text-zinc-100"
              >
                Show All
              </button>
            )}
          </div>

          {/* Compact Category Filter Strip */}
          <div className="mt-3 flex flex-wrap gap-1.5 pb-3">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`cursor-pointer rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                selectedCategory === 'all'
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-zinc-800 bg-[#0D1015] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ALL
            </button>
            {ALL_CATEGORIES.map((cat) => {
              const isActive = selectedCategory === cat;
              const count = ownedCountByCategory[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`cursor-pointer rounded-md border px-2 py-1 font-mono text-[11px] transition-colors ${
                    isActive
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : count > 0
                        ? 'border-zinc-800 bg-[#0D1015] text-zinc-300 hover:border-zinc-700'
                        : 'border-zinc-800/60 bg-[#0D1015]/50 text-zinc-600 hover:text-zinc-400'
                  }`}
                >
                  {CATEGORY_META[cat].shortLabel}
                  {count > 0 ? ` (${count})` : ''}
                </button>
              );
            })}
          </div>

          {/* Inventory List */}
          <div className="flex-1 space-y-2.5 overflow-y-auto pr-0.5">
            {inventory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 bg-[#0D1015] p-6 text-center">
                <p className="text-sm font-medium text-zinc-300">
                  Your workbench tray is empty
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Head over to the Parts Shop to purchase components within your
                  $1,000 budget.
                </p>
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="mt-4 cursor-pointer rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-medium text-emerald-200 transition-colors hover:border-emerald-400/70 hover:bg-emerald-500/25"
                >
                  Browse Parts Shop
                </button>
              </div>
            ) : visibleInventory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 bg-[#0D1015] p-5 text-center">
                <p className="text-sm font-medium text-zinc-300">
                  No owned{' '}
                  {selectedCategory !== 'all'
                    ? CATEGORY_META[selectedCategory].label
                    : 'parts'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Purchase one in the Shop to install it into this slot.
                </p>
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="mt-3.5 cursor-pointer rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-medium text-emerald-200 transition-colors hover:border-emerald-400/70 hover:bg-emerald-500/25"
                >
                  Go to Parts Shop
                </button>
              </div>
            ) : (
              visibleInventory.map(({ part, count }) => {
                const currentlyInstalledInSlot = installedParts[part.category];
                const isInstalled = currentlyInstalledInSlot?.id === part.id;
                const willSwap =
                  Boolean(currentlyInstalledInSlot) && !isInstalled;
                const badges = getSlotBadges(part);

                return (
                  <div
                    key={part.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      isInstalled
                        ? 'border-emerald-500/40 bg-emerald-500/[0.06]'
                        : 'border-zinc-800/90 bg-[#0E1117] hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-zinc-300">
                          {CATEGORY_META[part.category].shortLabel}
                        </span>
                        {count > 1 && (
                          <span className="font-mono text-[11px] text-zinc-400">
                            ×{count}
                          </span>
                        )}
                        {isInstalled && (
                          <span className="rounded border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                            Installed
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-xs text-zinc-400">
                        {formatPrice(part.price)}
                      </span>
                    </div>

                    <p className="mt-2 text-sm font-semibold text-zinc-100">
                      {part.name}
                    </p>

                    <div className="mt-2 flex flex-wrap gap-1">
                      {badges.map((badge) => (
                        <span
                          key={badge}
                          className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400"
                        >
                          {badge}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
                      <button
                        type="button"
                        onClick={() => sellPart(part.id)}
                        className="cursor-pointer rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 font-mono text-[11px] text-zinc-400 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                        title={`Refund ${formatPrice(part.price)}`}
                      >
                        Sell +{formatPrice(part.price)}
                      </button>

                      {isInstalled ? (
                        <button
                          type="button"
                          onClick={() => uninstallPart(part.category)}
                          className="cursor-pointer rounded-md border border-zinc-700 bg-zinc-800/80 px-3 py-1 font-mono text-xs font-medium text-zinc-200 transition-colors hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-200"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => installPart(part)}
                          className="cursor-pointer rounded-md border border-emerald-500/50 bg-emerald-500/15 px-3 py-1 font-mono text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25"
                        >
                          {willSwap ? 'Swap In' : 'Install'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      {/* BIOS POST CRT Modal */}
      {biosResult && (
        <BiosScreen
          result={biosResult}
          installedParts={installedParts}
          onClose={() => setBiosResult(null)}
          onOpenShop={onOpenShop}
        />
      )}
    </section>
  );
}
