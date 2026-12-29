'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from 'react';
import { BiosScreen } from '@/components/BiosScreen';
import { DevRigOS } from '@/components/DevRigOS';
import { MissionBanner } from '@/components/MissionBanner';
import {
  DetailedPartThumbnail,
  DetailedRigCanvas,
} from '@/components/RigGraphics';
import {
  calculateRecommendedPsuWattage,
  calculateTotalWattage,
  PSU_HEADROOM_MULTIPLIER,
  validateBuild,
} from '@/lib/compatibility';
import { validateLevel } from '@/lib/levelValidator';
import {
  playInstallSound,
  playPowerOnSound,
  playRemoveSound,
} from '@/lib/sound';
import { useGameStore } from '@/store/useGameStore';
import type {
  CompatibilityResult,
  HardwarePart,
  PartCategory,
} from '@/types/hardware';
import type { LevelValidationResult } from '@/types/level';

interface WorkbenchProps {
  onOpenShop: () => void;
  onOpenMissions: () => void;
}

const CATEGORY_META: Record<
  PartCategory,
  { label: string; shortLabel: string; slotHint: string }
> = {
  case: {
    label: 'PC Case',
    shortLabel: 'Case',
    slotHint: 'Mid-tower / compact chassis & fans',
  },
  motherboard: {
    label: 'Motherboard',
    shortLabel: 'Board',
    slotHint: 'Main PCB, socket & expansion bus',
  },
  cpu: {
    label: 'Processor',
    shortLabel: 'CPU',
    slotHint: 'Seat processor into motherboard socket',
  },
  cooler: {
    label: 'CPU Cooler',
    shortLabel: 'Cooler',
    slotHint: 'Mount tower heatsink or AIO block',
  },
  ram: {
    label: 'Memory',
    shortLabel: 'RAM',
    slotHint: 'Dual-channel DDR modules',
  },
  gpu: {
    label: 'Graphics Card',
    shortLabel: 'GPU',
    slotHint: 'Primary PCIe x16 graphics adapter',
  },
  storage: {
    label: 'Storage Drive',
    shortLabel: 'Storage',
    slotHint: 'NVMe M.2 or 2.5" SATA SSD',
  },
  psu: {
    label: 'Power Supply',
    shortLabel: 'PSU',
    slotHint: 'ATX power unit & braided cables',
  },
};

const ALL_CATEGORIES: PartCategory[] = [
  'case',
  'motherboard',
  'cpu',
  'cooler',
  'ram',
  'gpu',
  'storage',
  'psu',
];

const ESSENTIAL_NON_GPU: PartCategory[] = [
  'case',
  'psu',
  'motherboard',
  'cpu',
  'cooler',
  'ram',
  'storage',
];

function formatPrice(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

function formatHoverSpecSummary(part: HardwarePart): string {
  switch (part.category) {
    case 'cpu':
      return `${part.name} (${part.socket ?? 'CPU'}${
        part.cores ? ` · ${part.cores}C` : ''
      } · ${part.tdp}W${part.hasIntegratedGraphics ? ' · iGPU' : ''})`;
    case 'cooler':
      return `${part.name} (${part.coolerType ?? 'Cooler'} · Rated <= ${
        part.maxTdpSupport ?? '?'
      }W TDP)`;
    case 'motherboard':
      return `${part.name} (${part.socket ?? ''} · ${part.ramType ?? ''} · ${
        part.formFactor ?? ''
      })`;
    case 'ram':
      return `${part.name} (${part.ramCapacityGB ?? '?'}GB ${
        part.ramType ?? ''
      }${part.ramSpeedMHz ? `-${part.ramSpeedMHz}` : ''})`;
    case 'gpu':
      return `${part.name} (${part.vramGB ?? '?'}GB VRAM · ${part.tdp}W TDP)`;
    case 'storage': {
      const gb = part.storageCapacityGB ?? 0;
      const cap = gb >= 1000 && gb % 1000 === 0 ? `${gb / 1000}TB` : `${gb}GB`;
      return `${part.name} (${cap} ${part.storageInterface ?? 'SSD'})`;
    }
    case 'psu':
      return `${part.name} (${part.wattage ?? 0}W · ${
        part.efficiencyRating ?? '80+'
      })`;
    case 'case':
      return `${part.name} (Fits ${(part.supportedFormFactors ?? []).join(
        ' / ',
      )})`;
  }
}

function getSlotBadges(part: HardwarePart): string[] {
  const badges: string[] = [];

  if (part.socket) badges.push(part.socket);
  if (part.ramType) badges.push(part.ramType);
  if (part.category === 'cpu') {
    badges.push(part.hasIntegratedGraphics ? 'iGPU' : 'Needs GPU');
  }
  if (part.category === 'cooler' && part.maxTdpSupport) {
    badges.push(`<= ${part.maxTdpSupport}W`);
  }
  if (part.category === 'motherboard' && part.formFactor) {
    badges.push(part.formFactor);
  }
  if (part.category === 'case' && part.supportedFormFactors?.length) {
    badges.push(part.supportedFormFactors.join('/'));
  }
  if (part.ramCapacityGB) badges.push(`${part.ramCapacityGB}GB`);
  if (part.vramGB) badges.push(`${part.vramGB}GB VRAM`);
  if (part.storageCapacityGB && part.storageInterface) {
    const cap =
      part.storageCapacityGB >= 1000 && part.storageCapacityGB % 1000 === 0
        ? `${part.storageCapacityGB / 1000}TB`
        : `${part.storageCapacityGB}GB`;
    badges.push(`${cap} ${part.storageInterface}`);
  }
  if (part.category === 'psu' && part.wattage) {
    badges.push(`${part.wattage}W`);
    if (part.efficiencyRating) badges.push(part.efficiencyRating);
  } else if (part.tdp > 0) {
    badges.push(`${part.tdp}W TDP`);
  }

  return badges;
}

export function Workbench({ onOpenShop, onOpenMissions }: WorkbenchProps) {
  const activeLevel = useGameStore((s) => s.activeMission);
  const startingBudget = useGameStore((s) => s.startingBudget);
  const budget = useGameStore((s) => s.budget);
  const inventory = useGameStore((s) => s.inventory);
  const installedParts = useGameStore((s) => s.installedParts);
  const installPart = useGameStore((s) => s.installPart);
  const uninstallPart = useGameStore((s) => s.uninstallPart);
  const sellPart = useGameStore((s) => s.sellPart);
  const markLevelCompleted = useGameStore((s) => s.completeMission);

  const [selectedCategory, setSelectedCategory] = useState<
    PartCategory | 'all'
  >('all');
  const [hoveredSlot, setHoveredSlot] = useState<PartCategory | null>(null);
  const [draggingPart, setDraggingPart] = useState<HardwarePart | null>(null);
  const [snapTokens, setSnapTokens] = useState<Record<PartCategory, number>>({
    case: 0,
    motherboard: 0,
    cpu: 0,
    cooler: 0,
    ram: 0,
    gpu: 0,
    storage: 0,
    psu: 0,
  });

  const [isRigPowered, setIsRigPowered] = useState(false);
  const [isBootingPost, setIsBootingPost] = useState(false);
  const [biosResult, setBiosResult] = useState<CompatibilityResult | null>(
    null,
  );
  const [levelResult, setLevelResult] =
    useState<LevelValidationResult | null>(null);
  const [isOsBooted, setIsOsBooted] = useState(false);

  const bootTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (bootTimerRef.current !== null) {
        window.clearTimeout(bootTimerRef.current);
      }
    };
  }, []);

  // Pure compatibility & wattage calculations from src/lib/compatibility.ts
  const totalWattage = useMemo(
    () => calculateTotalWattage(installedParts),
    [installedParts],
  );
  const recommendedPsuWattage = useMemo(
    () => calculateRecommendedPsuWattage(totalWattage),
    [totalWattage],
  );
  const psuWattage = installedParts.psu?.wattage ?? 0;

  const liveValidation = useMemo(
    () => validateBuild(installedParts),
    [installedParts],
  );

  const installedCount = useMemo(
    () => Object.values(installedParts).filter(Boolean).length,
    [installedParts],
  );

  const rigStatus = useMemo((): {
    label: 'READY TO BOOT' | 'INCOMPLETE BUILD' | 'CHECK COMPATIBILITY';
    tone: 'emerald' | 'amber' | 'crimson';
  } => {
    if (liveValidation.isBootable) {
      return { label: 'READY TO BOOT', tone: 'emerald' };
    }
    const missingAnyEssential = ESSENTIAL_NON_GPU.some(
      (cat) => !installedParts[cat],
    );
    const missingRequiredGpu =
      Boolean(installedParts.cpu) &&
      !installedParts.cpu?.hasIntegratedGraphics &&
      !installedParts.gpu;

    if (missingAnyEssential || missingRequiredGpu) {
      const hasMismatchAlready = liveValidation.errors.some(
        (err) =>
          !err.code.startsWith('MISSING_') && err.code !== 'NO_VIDEO_OUTPUT',
      );
      if (hasMismatchAlready) {
        return { label: 'CHECK COMPATIBILITY', tone: 'crimson' };
      }
      return { label: 'INCOMPLETE BUILD', tone: 'amber' };
    }
    return { label: 'CHECK COMPATIBILITY', tone: 'crimson' };
  }, [installedParts, liveValidation]);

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
      cooler: 0,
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

  const isPsuUnderpowered =
    psuWattage > 0 && psuWattage < recommendedPsuWattage;
  const powerBarPercent =
    psuWattage > 0
      ? Math.min(100, Math.round((totalWattage / psuWattage) * 100))
      : totalWattage > 0
        ? 100
        : 0;
  const safeThresholdPercent = Math.round((1 / PSU_HEADROOM_MULTIPLIER) * 100);

  const handleInstallWithEffects = (part: HardwarePart) => {
    setIsRigPowered(false);
    installPart(part);
    playInstallSound();
    setSnapTokens((prev) => ({
      ...prev,
      [part.category]: prev[part.category] + 1,
    }));
  };

  const handleRemoveWithEffects = (category: PartCategory) => {
    setIsRigPowered(false);
    uninstallPart(category);
    playRemoveSound();
  };

  const handleSellWithEffects = (partId: string) => {
    setIsRigPowered(false);
    sellPart(partId);
    playRemoveSound();
  };

  const handleSelectSlot = (category: PartCategory) => {
    setSelectedCategory((prev) => (prev === category ? 'all' : category));
  };

  const handleDragStart = (
    event: DragEvent<HTMLElement>,
    part: HardwarePart,
  ) => {
    event.dataTransfer.setData('text/plain', part.id);
    event.dataTransfer.effectAllowed = 'copyMove';
    setDraggingPart(part);
  };

  const handleDragEnd = () => {
    setDraggingPart(null);
  };

  const handleDropOnSlot = (
    event: DragEvent<Element>,
    targetSlot?: PartCategory,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const partId = event.dataTransfer.getData('text/plain');
    const found =
      draggingPart ?? inventory.find((item) => item.id === partId) ?? null;
    setDraggingPart(null);

    if (!found) return;
    if (targetSlot && found.category !== targetSlot) {
      return;
    }
    handleInstallWithEffects(found);
    setSelectedCategory(found.category);
  };

  const handlePowerOn = () => {
    if (isBootingPost) return;

    const result = validateBuild(installedParts);
    const missionCheck = activeLevel
      ? validateLevel(activeLevel, installedParts)
      : null;

    playPowerOnSound();
    setIsOsBooted(false);
    setIsRigPowered(true);
    setIsBootingPost(true);

    if (bootTimerRef.current !== null) {
      window.clearTimeout(bootTimerRef.current);
    }

    bootTimerRef.current = window.setTimeout(() => {
      setIsBootingPost(false);
      setBiosResult(result);
      setLevelResult(missionCheck);
    }, 460);
  };

  const hasBootError = isRigPowered && !liveValidation.isBootable;
  const hasRamError =
    hasBootError &&
    liveValidation.errors.some((e) => e.categories.includes('ram'));

  const activeInspectCategory: PartCategory | null =
    hoveredSlot ?? (selectedCategory !== 'all' ? selectedCategory : null);
  const activeInspectPart = activeInspectCategory
    ? installedParts[activeInspectCategory]
    : null;

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      <MissionBanner onOpenMissions={onOpenMissions} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_390px] xl:grid-cols-[1fr_420px]">
        {/* LEFT / CENTER: Realistic 2D PC Case Interior Stage */}
        <div className="space-y-4">
          <div className="studio-panel rounded-2xl p-4 sm:p-6">
            {/* Stage Header */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
              <div className="flex items-center gap-3">
                <span
                  className={`h-2.5 w-2.5 rounded-full transition-colors ${
                    isRigPowered
                      ? liveValidation.isBootable
                        ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                        : 'animate-pulse bg-rose-500 shadow-[0_0_10px_#f43f5e]'
                      : 'bg-slate-600'
                  }`}
                />
                <div>
                  <h1 className="text-base font-semibold tracking-tight text-slate-100 sm:text-lg">
                    2D Hardware Assembly Workbench
                  </h1>
                  <p className="text-xs text-slate-400">
                    Click or drag owned components directly into the chassis
                    interior
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isRigPowered ? (
                  <button
                    type="button"
                    onClick={() => setIsRigPowered(false)}
                    className="cursor-pointer rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:border-rose-400 hover:bg-rose-500/20"
                  >
                    Power Down Bench
                  </button>
                ) : (
                  installedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        playPowerOnSound();
                        setIsRigPowered(true);
                      }}
                      className="cursor-pointer rounded-lg border border-slate-700/80 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-emerald-500/50 hover:text-emerald-200"
                    >
                      Preview Fans &amp; LEDs
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Live Hover / Active Component Telemetry Pill */}
            <div className="studio-inset mb-4 flex min-h-10 flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs">
              {activeInspectCategory ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                      {CATEGORY_META[activeInspectCategory].label}
                    </span>
                    {activeInspectPart ? (
                      <span className="font-mono text-xs text-slate-200">
                        {formatHoverSpecSummary(activeInspectPart)}
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        Not installed —{' '}
                        {CATEGORY_META[activeInspectCategory].slotHint}
                      </span>
                    )}
                  </div>

                  {activeInspectPart && (
                    <button
                      type="button"
                      onClick={() =>
                        handleRemoveWithEffects(activeInspectCategory)
                      }
                      className="cursor-pointer rounded-md border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 transition-colors hover:border-rose-400 hover:bg-rose-500/20 hover:text-rose-100"
                    >
                      Remove Part
                    </button>
                  )}
                </>
              ) : (
                <span className="text-xs text-slate-400">
                  {draggingPart
                    ? `Drop ${draggingPart.name} onto the highlighted ${
                        CATEGORY_META[draggingPart.category].label
                      } bay...`
                    : 'Hover any installed component to inspect specs, or click a blueprint slot to filter matching parts.'}
                </span>
              )}
            </div>

            {/* HIGH-FIDELITY 2D PC INTERIOR STAGE */}
            <div
              className="studio-inset relative overflow-hidden rounded-xl p-2 sm:p-3"
              style={{
                backgroundImage:
                  'radial-gradient(rgba(148, 163, 184, 0.08) 1px, transparent 1px)',
                backgroundSize: '22px 22px',
              }}
            >
              <DetailedRigCanvas
                installedParts={installedParts}
                ownedCountByCategory={ownedCountByCategory}
                selectedCategory={selectedCategory}
                hoveredSlot={hoveredSlot}
                draggingCategory={draggingPart?.category ?? null}
                snapTokens={snapTokens}
                isPowered={isRigPowered}
                hasBootError={hasBootError}
                hasRamError={hasRamError}
                onSelectSlot={handleSelectSlot}
                onHoverSlot={setHoveredSlot}
                onDropOnSlot={handleDropOnSlot}
              />
            </div>

            {/* 8-Slot Installed Hardware Matrix */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {ALL_CATEGORIES.map((category) => {
                const part = installedParts[category];
                const isSelected = selectedCategory === category;
                const readyCount = ownedCountByCategory[category];
                const isDropTarget = draggingPart?.category === category;

                return (
                  <div
                    key={category}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectSlot(category)}
                    onMouseEnter={() => setHoveredSlot(category)}
                    onMouseLeave={() => setHoveredSlot(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectSlot(category);
                      }
                    }}
                    onDragOver={(e) => {
                      if (isDropTarget) e.preventDefault();
                    }}
                    onDrop={(e) => handleDropOnSlot(e, category)}
                    className={`cursor-pointer rounded-xl border p-2.5 transition-all ${
                      isDropTarget
                        ? 'border-amber-400/80 bg-amber-500/10'
                        : isSelected
                          ? 'border-emerald-400/70 bg-emerald-500/[0.08]'
                          : part
                            ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                            : 'border-dashed border-slate-800/80 bg-slate-950/40 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            part ? 'bg-emerald-400' : 'bg-slate-700'
                          }`}
                        />
                        <span className="text-[11px] font-semibold text-slate-300">
                          {CATEGORY_META[category].shortLabel}
                        </span>
                      </div>

                      {part ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveWithEffects(category);
                          }}
                          className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300"
                        >
                          Remove
                        </button>
                      ) : (
                        <span className="font-mono text-[10px] text-slate-500">
                          {readyCount > 0 ? `${readyCount} owned` : 'Empty'}
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-1 truncate text-xs ${
                        part ? 'font-medium text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      {part ? part.name : 'Not installed'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: Clean Dark Glassmorphic Control Panel */}
        <aside className="studio-panel flex flex-col justify-between rounded-2xl p-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]">
          {/* HUD Telemetry: BUDGET · SYSTEM LOAD · STATUS */}
          <div className="space-y-3 border-b border-slate-800/80 pb-4">
            {/* BUDGET & STATUS */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div className="studio-inset rounded-xl px-3.5 py-2.5">
                <span className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  {activeLevel?.mode === 'troubleshoot'
                    ? 'REPAIR CASH'
                    : 'BUDGET'}
                </span>
                <span className="mt-1 block font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                  {formatPrice(budget)}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    / {formatPrice(startingBudget)}
                  </span>
                </span>
              </div>

              <div className="studio-inset rounded-xl px-3.5 py-2.5">
                <span className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  STATUS
                </span>
                <span
                  className={`mt-1 inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${
                    rigStatus.tone === 'emerald'
                      ? 'text-emerald-400'
                      : rigStatus.tone === 'amber'
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      rigStatus.tone === 'emerald'
                        ? 'bg-emerald-400'
                        : rigStatus.tone === 'amber'
                          ? 'bg-amber-400'
                          : 'animate-pulse bg-rose-500'
                    }`}
                  />
                  {rigStatus.label}
                </span>
              </div>
            </div>

            {/* SYSTEM LOAD PROGRESS BAR */}
            <div className="studio-inset rounded-xl p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  SYSTEM LOAD
                </span>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isPsuUnderpowered
                      ? 'text-rose-400'
                      : psuWattage > 0
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                  }`}
                >
                  {totalWattage}W / {psuWattage > 0 ? `${psuWattage}W` : '0W'}
                </span>
              </div>

              <div className="relative mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-slate-800 ring-inset">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isPsuUnderpowered
                      ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                      : psuWattage === 0
                        ? 'bg-amber-500/80'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-400'
                  }`}
                  style={{ width: `${powerBarPercent}%` }}
                />
                {psuWattage > 0 && (
                  <div
                    title={`20% headroom limit (requires >= ${recommendedPsuWattage}W PSU)`}
                    className="absolute inset-y-0 w-0.5 bg-amber-300/90"
                    style={{ left: `${safeThresholdPercent}%` }}
                  />
                )}
              </div>

              <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-400">
                <span>Min PSU (+20%): {recommendedPsuWattage}W</span>
                <span>{installedCount} / 8 Installed</span>
              </div>
            </div>
          </div>

          {/* Owned Inventory Section */}
          <div className="my-3.5 flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-100">
                Owned Inventory{' '}
                <span className="font-mono text-xs font-normal text-slate-400">
                  ({inventory.length})
                </span>
              </h2>
              {selectedCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className="cursor-pointer rounded-md border border-slate-700/80 bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 transition-colors hover:border-emerald-500/50 hover:text-emerald-200"
                >
                  Show All
                </button>
              )}
            </div>

            {/* Category Filter Strip */}
            <div className="mt-2.5 flex flex-wrap gap-1.5 pb-3">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                  selectedCategory === 'all'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                All
              </button>
              {ALL_CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat;
                const count = ownedCountByCategory[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                      isActive
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                        : count > 0
                          ? 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                          : 'border-slate-800/50 bg-slate-950/40 text-slate-600 hover:text-slate-400'
                    }`}
                  >
                    {CATEGORY_META[cat].shortLabel}
                    {count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>

            {/* Scrollable Inventory Cards */}
            <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
              {inventory.length === 0 ? (
                <div className="studio-inset rounded-xl p-6 text-center">
                  <p className="text-sm font-medium text-slate-200">
                    No components in inventory
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Visit the Parts Shop to purchase hardware for your build.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenShop}
                    className="mt-4 cursor-pointer rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25"
                  >
                    Browse Parts Shop &rarr;
                  </button>
                </div>
              ) : visibleInventory.length === 0 ? (
                <div className="studio-inset rounded-xl p-5 text-center">
                  <p className="text-sm font-medium text-slate-200">
                    No{' '}
                    {selectedCategory !== 'all'
                      ? CATEGORY_META[selectedCategory].label
                      : 'parts'}{' '}
                    owned
                  </p>
                  <button
                    type="button"
                    onClick={onOpenShop}
                    className="mt-3 cursor-pointer rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25"
                  >
                    Purchase in Shop &rarr;
                  </button>
                </div>
              ) : (
                visibleInventory.map(({ part, count }) => {
                  const currentInSlot = installedParts[part.category];
                  const isInstalled = currentInSlot?.id === part.id;
                  const willSwap = Boolean(currentInSlot) && !isInstalled;
                  const badges = getSlotBadges(part);

                  return (
                    <div
                      key={part.id}
                      draggable={!isInstalled}
                      onDragStart={(e) => handleDragStart(e, part)}
                      onDragEnd={handleDragEnd}
                      className={`rounded-xl border p-3 transition-all ${
                        isInstalled
                          ? 'border-emerald-500/45 bg-emerald-500/[0.06]'
                          : 'cursor-grab border-slate-800/90 bg-slate-900/65 hover:border-slate-700 active:cursor-grabbing'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="studio-inset flex h-10 w-10 shrink-0 items-center justify-center rounded-lg p-1">
                            <DetailedPartThumbnail
                              category={part.category}
                              className="h-8 w-8"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-medium text-slate-400">
                                {CATEGORY_META[part.category].label}
                              </span>
                              {count > 1 && (
                                <span className="font-mono text-[11px] text-amber-300">
                                  ×{count}
                                </span>
                              )}
                              {isInstalled && (
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                  Installed
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs font-semibold text-slate-100 sm:text-sm">
                              {part.name}
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 font-mono text-xs font-semibold text-slate-300 tabular-nums">
                          {formatPrice(part.price)}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {badges.map((badge) => (
                          <span
                            key={badge}
                            className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-0.5 font-mono text-[10px] text-slate-300"
                          >
                            {badge}
                          </span>
                        ))}
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                        <button
                          type="button"
                          onClick={() => handleSellWithEffects(part.id)}
                          className="cursor-pointer rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-400 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                        >
                          Refund +{formatPrice(part.price)}
                        </button>

                        {isInstalled ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveWithEffects(part.category)
                            }
                            className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-semibold text-slate-200 transition-colors hover:border-rose-500/45 hover:bg-rose-500/15 hover:text-rose-200"
                          >
                            REMOVE
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleInstallWithEffects(part)}
                            className="cursor-pointer rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/25 hover:text-white"
                          >
                            {willSwap ? 'SWAP' : 'INSTALL'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Bottom: Glowing Modern Tactile POWER ON [RUN POST] Button */}
          <div className="border-t border-slate-800/80 pt-4">
            <button
              type="button"
              disabled={isBootingPost}
              onClick={handlePowerOn}
              className="animate-power-cta group flex w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-emerald-400/70 bg-gradient-to-r from-emerald-600/30 via-emerald-500/25 to-teal-500/30 px-5 py-3.5 text-sm font-semibold tracking-wide text-emerald-100 transition-all hover:border-emerald-300 hover:from-emerald-500/40 hover:to-teal-500/40 hover:text-white active:scale-[0.99] disabled:opacity-60"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-5 w-5 text-emerald-300 transition-transform group-hover:scale-110"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2v10" />
                <path d="M18.4 6.6a9 9 0 1 1-12.77.04" />
              </svg>
              <span>
                {isBootingPost ? 'INITIALIZING POST...' : 'POWER ON'}
              </span>
              {!isBootingPost && (
                <span className="rounded-md border border-emerald-400/40 bg-emerald-950/70 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                  RUN POST
                </span>
              )}
            </button>
          </div>
        </aside>
      </div>

      {/* BIOS POST CRT Modal */}
      {biosResult && (
        <BiosScreen
          result={biosResult}
          installedParts={installedParts}
          activeLevel={activeLevel}
          levelResult={levelResult}
          onMissionComplete={markLevelCompleted}
          onClose={() => {
            if (!biosResult.isBootable) {
              setIsRigPowered(false);
            }
            setBiosResult(null);
            setLevelResult(null);
          }}
          onBootOS={() => {
            setBiosResult(null);
            setLevelResult(null);
            setIsOsBooted(true);
          }}
          onOpenShop={onOpenShop}
          onOpenMissions={onOpenMissions}
        />
      )}

      {/* DevRig OS Interactive Linux Terminal */}
      {isOsBooted && <DevRigOS onShutdown={() => setIsOsBooted(false)} />}
    </section>
  );
}
