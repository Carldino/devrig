'use client';

import { useMemo, useState } from 'react';
import { MissionBanner } from '@/components/MissionBanner';
import { DetailedPartThumbnail } from '@/components/RigGraphics';
import { playInstallSound, playRemoveSound } from '@/lib/sound';
import { VALIDATED_PARTS } from '@/schemas/hardwareSchema';
import { useGameStore } from '@/store/useGameStore';
import type { HardwarePart, PartCategory } from '@/types/hardware';

const PARTS_CATALOG: readonly HardwarePart[] = VALIDATED_PARTS;

type CategoryFilter = 'all' | PartCategory;

const CATEGORY_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All Parts' },
  { id: 'cpu', label: 'CPU' },
  { id: 'cooler', label: 'Cooler' },
  { id: 'motherboard', label: 'Motherboard' },
  { id: 'ram', label: 'RAM' },
  { id: 'gpu', label: 'GPU' },
  { id: 'storage', label: 'Storage' },
  { id: 'psu', label: 'PSU' },
  { id: 'case', label: 'Case' },
];

const CATEGORY_LABEL: Record<PartCategory, string> = {
  cpu: 'CPU',
  cooler: 'CPU Cooler',
  motherboard: 'Motherboard',
  ram: 'RAM',
  gpu: 'Graphics Card',
  storage: 'Storage',
  psu: 'Power Supply',
  case: 'Case',
};

interface SpecBadge {
  label: string;
  tone: 'default' | 'accent' | 'info' | 'warn';
}

function formatPrice(price: number): string {
  return `$${price.toLocaleString('en-US')}`;
}

function formatStorageCapacity(gb: number): string {
  if (gb >= 1000 && gb % 1000 === 0) {
    return `${gb / 1000}TB`;
  }
  return `${gb}GB`;
}

function getSpecBadges(part: HardwarePart): SpecBadge[] {
  const badges: SpecBadge[] = [];

  if (part.socket) {
    badges.push({ label: `Socket ${part.socket}`, tone: 'accent' });
  }

  if (part.ramType) {
    badges.push({ label: part.ramType, tone: 'accent' });
  }

  if (part.category === 'cpu') {
    if (part.hasIntegratedGraphics) {
      badges.push({ label: 'iGPU Included', tone: 'info' });
    } else {
      badges.push({ label: 'No iGPU (Needs GPU)', tone: 'warn' });
    }
    if (part.cores && part.clockSpeedGHz) {
      badges.push({
        label: `${part.cores}C · ${part.clockSpeedGHz} GHz`,
        tone: 'default',
      });
    }
  }

  if (part.category === 'cooler') {
    if (part.maxTdpSupport) {
      badges.push({
        label: `Rated <= ${part.maxTdpSupport}W TDP`,
        tone: 'accent',
      });
    }
    if (part.coolerType) {
      badges.push({ label: part.coolerType, tone: 'info' });
    }
  }

  if (part.chipset) {
    badges.push({ label: `${part.chipset} Chipset`, tone: 'default' });
  }

  if (part.category === 'motherboard' && part.formFactor) {
    badges.push({ label: part.formFactor, tone: 'default' });
  }

  if (part.category === 'case' && part.supportedFormFactors?.length) {
    badges.push({
      label: `Fits ${part.supportedFormFactors.join(' / ')}`,
      tone: 'default',
    });
  }

  if (part.ramCapacityGB && part.ramSpeedMHz) {
    badges.push({
      label: `${part.ramCapacityGB}GB · ${part.ramSpeedMHz} MHz`,
      tone: 'default',
    });
  }

  if (part.vramGB) {
    badges.push({ label: `${part.vramGB}GB VRAM`, tone: 'default' });
  }

  if (part.storageCapacityGB && part.storageInterface) {
    badges.push({
      label: `${formatStorageCapacity(part.storageCapacityGB)} ${part.storageInterface}`,
      tone: 'default',
    });
  }

  if (part.category === 'psu' && part.wattage) {
    badges.push({ label: `${part.wattage}W Output`, tone: 'accent' });
    if (part.efficiencyRating) {
      badges.push({ label: part.efficiencyRating, tone: 'default' });
    }
  } else if (part.tdp > 0) {
    badges.push({
      label: `${part.tdp}W TDP`,
      tone: part.tdp >= 200 ? 'warn' : 'default',
    });
  }

  return badges;
}

const BADGE_STYLES: Record<SpecBadge['tone'], string> = {
  default: 'border-slate-800 bg-slate-950/75 text-slate-300',
  accent: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
  info: 'border-sky-500/35 bg-sky-500/10 text-sky-300',
  warn: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
};

interface ShopProps {
  onOpenMissions?: () => void;
}

export function Shop({ onOpenMissions }: ShopProps) {
  const activeLevel = useGameStore((s) => s.activeMission);
  const startingBudget = useGameStore((s) => s.startingBudget);
  const budget = useGameStore((s) => s.budget);
  const inventory = useGameStore((s) => s.inventory);
  const buyPart = useGameStore((s) => s.buyPart);
  const sellPart = useGameStore((s) => s.sellPart);
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>('all');
  const [showInventoryTray, setShowInventoryTray] = useState(false);

  const ownedCountById = useMemo(() => {
    const counts = new Map<string, number>();
    for (const part of inventory) {
      counts.set(part.id, (counts.get(part.id) ?? 0) + 1);
    }
    return counts;
  }, [inventory]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: PARTS_CATALOG.length,
      cpu: 0,
      cooler: 0,
      motherboard: 0,
      ram: 0,
      gpu: 0,
      storage: 0,
      psu: 0,
      case: 0,
    };
    for (const part of PARTS_CATALOG) {
      counts[part.category] += 1;
    }
    return counts;
  }, []);

  const filteredParts = useMemo(() => {
    if (selectedCategory === 'all') {
      return PARTS_CATALOG;
    }
    return PARTS_CATALOG.filter((part) => part.category === selectedCategory);
  }, [selectedCategory]);

  const inventorySummary = useMemo(() => {
    const grouped = new Map<string, { part: HardwarePart; count: number }>();
    for (const part of inventory) {
      const existing = grouped.get(part.id);
      if (existing) {
        existing.count += 1;
      } else {
        grouped.set(part.id, { part, count: 1 });
      }
    }
    return Array.from(grouped.values());
  }, [inventory]);

  const inventoryValue = useMemo(
    () => inventory.reduce((sum, part) => sum + part.price, 0),
    [inventory],
  );
  const totalSpent = Math.max(0, startingBudget - budget);
  const budgetUsedPercent =
    startingBudget > 0
      ? Math.min(100, Math.round((totalSpent / startingBudget) * 100))
      : 0;

  const handleBuy = (part: HardwarePart) => {
    buyPart(part);
    playInstallSound();
  };

  const handleSell = (partId: string) => {
    sellPart(partId);
    playRemoveSound();
  };

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      {onOpenMissions && <MissionBanner onOpenMissions={onOpenMissions} />}

      {/* Studio Banner & Budget Meter */}
      <div className="studio-panel mb-6 flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center">
        <div>
          <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase">
            Component Supply · Hardware Catalog
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">
            PC Parts Shop
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {activeLevel?.mode === 'troubleshoot'
              ? `Repair ticket active (${formatPrice(startingBudget)} starting repair cash). Refund faulty components at 100% value to purchase replacements.`
              : `Select compatible components within your ${formatPrice(startingBudget)} budget. Parts refund at 100% value so you can experiment freely.`}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:min-w-72">
          <div className="flex items-center justify-between font-mono text-xs">
            <span className="text-slate-400">
              {activeLevel?.mode === 'troubleshoot' ? 'Cash Used:' : 'Spent:'}{' '}
              <span className="text-slate-100">{formatPrice(totalSpent)}</span>
            </span>
            <span className="text-slate-400">
              Remaining:{' '}
              <span className="font-semibold text-emerald-400">
                {formatPrice(budget)}
              </span>
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-slate-800 ring-inset">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                budgetUsedPercent >= 95
                  ? 'bg-amber-400'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-400'
              }`}
              style={{ width: `${budgetUsedPercent}%` }}
            />
          </div>
          {inventory.length > 0 && (
            <button
              type="button"
              onClick={() => setShowInventoryTray((prev) => !prev)}
              className="studio-inset mt-1 flex cursor-pointer items-center justify-between rounded-xl px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100"
            >
              <span>
                Owned Parts Tray ({inventory.length}{' '}
                {inventory.length === 1 ? 'item' : 'items'})
              </span>
              <span className="font-mono text-emerald-400">
                {showInventoryTray ? 'Hide ▲' : 'Inspect / Refund ▼'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Owned Inventory Tray */}
      {showInventoryTray && inventorySummary.length > 0 && (
        <div className="studio-panel mb-6 rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              Your Owned Components — 100% Refund Enabled
            </h2>
            <span className="font-mono text-xs text-slate-400">
              Total Value: {formatPrice(inventoryValue)}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {inventorySummary.map(({ part, count }) => (
              <div
                key={part.id}
                className="studio-inset flex items-center justify-between gap-3 rounded-xl px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <DetailedPartThumbnail
                    category={part.category}
                    className="h-7 w-7 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-400">
                        {CATEGORY_LABEL[part.category]}
                      </span>
                      {count > 1 && (
                        <span className="font-mono text-[11px] font-semibold text-emerald-400">
                          ×{count}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-sm font-medium text-slate-100">
                      {part.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSell(part.id)}
                  className="shrink-0 cursor-pointer rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 font-mono text-xs font-medium text-slate-300 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                >
                  Refund +{formatPrice(part.price)}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Part categories"
        className="mb-6 flex items-center gap-2 overflow-x-auto pb-1"
      >
        {CATEGORY_TABS.map((tab) => {
          const isActive = selectedCategory === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => setSelectedCategory(tab.id)}
              className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-all ${
                isActive
                  ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-200 shadow-sm'
                  : 'border-slate-800/90 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              {tab.id !== 'all' && (
                <DetailedPartThumbnail category={tab.id} className="h-4 w-4" />
              )}
              <span>{tab.label}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] ${
                  isActive
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'bg-slate-950/80 text-slate-500'
                }`}
              >
                {categoryCounts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Hardware Cards Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredParts.map((part) => {
          const canAfford = budget >= part.price;
          const shortfall = part.price - budget;
          const ownedCount = ownedCountById.get(part.id) ?? 0;
          const specBadges = getSpecBadges(part);

          return (
            <article
              key={part.id}
              className="studio-panel flex flex-col justify-between rounded-2xl p-5 transition-all hover:border-slate-700/80"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="studio-inset flex h-11 w-11 shrink-0 items-center justify-center rounded-xl p-1.5">
                      <DetailedPartThumbnail
                        category={part.category}
                        className="h-8 w-8"
                      />
                    </div>
                    <div>
                      <span className="rounded-md border border-slate-800 bg-slate-950/80 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                        {CATEGORY_LABEL[part.category]}
                      </span>
                      <p className="mt-1 font-mono text-xs text-slate-500">
                        {part.brand}
                      </p>
                    </div>
                  </div>

                  <span className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
                    {formatPrice(part.price)}
                  </span>
                </div>

                <h2 className="mt-3.5 text-base font-semibold leading-snug text-slate-100">
                  {part.name}
                </h2>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {specBadges.map((badge) => (
                    <span
                      key={badge.label}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${BADGE_STYLES[badge.tone]}`}
                    >
                      {badge.label}
                    </span>
                  ))}
                </div>

                <p className="mt-3.5 text-sm leading-relaxed text-slate-400">
                  {part.description}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
                <div className="flex items-center gap-2">
                  {ownedCount > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs font-medium text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        Owned{ownedCount > 1 ? ` ×${ownedCount}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSell(part.id)}
                        className="cursor-pointer rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1 font-mono text-xs text-slate-400 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                      >
                        Refund
                      </button>
                    </>
                  ) : (
                    <span className="font-mono text-xs text-slate-500">
                      In stock
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => handleBuy(part)}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                    canAfford
                      ? 'cursor-pointer border border-emerald-500/45 bg-emerald-500/15 text-emerald-200 hover:border-emerald-400 hover:bg-emerald-500/25 hover:text-white active:scale-[0.99]'
                      : 'cursor-not-allowed border border-slate-800 bg-slate-900/60 text-slate-500'
                  }`}
                >
                  {canAfford
                    ? `Buy · ${formatPrice(part.price)}`
                    : `Need ${formatPrice(shortfall)} more`}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
