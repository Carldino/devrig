'use client';

import { useMemo, useState } from 'react';
import partsData from '@/data/parts.json';
import { INITIAL_BUDGET, useGame } from '@/context/GameContext';
import type { HardwarePart, PartCategory } from '@/types/hardware';

const PARTS_CATALOG: HardwarePart[] = partsData as HardwarePart[];

type CategoryFilter = 'all' | PartCategory;

const CATEGORY_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'cpu', label: 'CPU' },
  { id: 'motherboard', label: 'Motherboard' },
  { id: 'ram', label: 'RAM' },
  { id: 'gpu', label: 'GPU' },
  { id: 'storage', label: 'Storage' },
  { id: 'psu', label: 'PSU' },
  { id: 'case', label: 'Case' },
];

const CATEGORY_LABEL: Record<PartCategory, string> = {
  cpu: 'CPU',
  motherboard: 'Motherboard',
  ram: 'RAM',
  gpu: 'GPU',
  storage: 'Storage',
  psu: 'PSU',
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
  default: 'border-zinc-700/70 bg-zinc-900/90 text-zinc-300',
  accent: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  info: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  warn: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
};

export function Shop() {
  const { budget, inventory, buyPart, sellPart } = useGame();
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

  const totalSpent = INITIAL_BUDGET - budget;
  const budgetUsedPercent = Math.min(
    100,
    Math.round((totalSpent / INITIAL_BUDGET) * 100),
  );

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Studio Banner & Budget Meter */}
      <div className="mb-6 flex flex-col justify-between gap-4 rounded-xl border border-zinc-800/90 bg-[#12151B] p-5 lg:flex-row lg:items-center">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
            Component Supply · Hardware Catalog
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">
            PC Parts Shop
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Assemble a compatible rig within your {formatPrice(INITIAL_BUDGET)}{' '}
            budget. Parts refund at 100% value so you can experiment freely.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:min-w-72">
          <div className="flex items-center justify-between font-mono text-xs">
            <span className="text-zinc-400">
              Spent:{' '}
              <span className="text-zinc-200">{formatPrice(totalSpent)}</span>
            </span>
            <span className="text-zinc-400">
              Remaining:{' '}
              <span className="font-semibold text-emerald-400">
                {formatPrice(budget)}
              </span>
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-900 ring-1 ring-inset ring-zinc-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                budgetUsedPercent >= 95
                  ? 'bg-amber-400'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${budgetUsedPercent}%` }}
            />
          </div>
          {inventory.length > 0 && (
            <button
              type="button"
              onClick={() => setShowInventoryTray((prev) => !prev)}
              className="mt-1 flex cursor-pointer items-center justify-between rounded-lg border border-zinc-800 bg-[#0D1015] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100"
            >
              <span>
                Owned Parts Tray ({inventory.length}{' '}
                {inventory.length === 1 ? 'item' : 'items'})
              </span>
              <span className="font-mono text-zinc-500">
                {showInventoryTray ? 'Hide ▲' : 'Inspect / Sell ▼'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Owned Inventory Tray (Full Refund Support) */}
      {showInventoryTray && inventorySummary.length > 0 && (
        <div className="mb-6 rounded-xl border border-zinc-800 bg-[#101319] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Your Inventory — Full Refund Enabled
            </h2>
            <span className="font-mono text-xs text-zinc-500">
              Total Value: {formatPrice(totalSpent)}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {inventorySummary.map(({ part, count }) => (
              <div
                key={part.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800/90 bg-[#151921] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400">
                      {CATEGORY_LABEL[part.category]}
                    </span>
                    {count > 1 && (
                      <span className="font-mono text-[11px] font-medium text-emerald-400">
                        ×{count}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-zinc-200">
                    {part.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => sellPart(part.id)}
                  className="shrink-0 cursor-pointer rounded-md border border-zinc-700/80 bg-zinc-900 px-2.5 py-1 font-mono text-xs font-medium text-zinc-300 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                >
                  Sell +{formatPrice(part.price)}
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
              className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-all ${
                isActive
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300 shadow-sm'
                  : 'border-zinc-800 bg-[#12151B] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                  isActive
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'bg-zinc-900 text-zinc-500'
                }`}
              >
                {categoryCounts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Parts Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredParts.map((part) => {
          const canAfford = budget >= part.price;
          const shortfall = part.price - budget;
          const ownedCount = ownedCountById.get(part.id) ?? 0;
          const specBadges = getSpecBadges(part);

          return (
            <article
              key={part.id}
              className="group flex flex-col justify-between rounded-xl border border-zinc-800/90 bg-[#12151B] p-5 transition-colors hover:border-zinc-700/90 hover:bg-[#151921]"
            >
              <div>
                {/* Card Meta Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-zinc-700/80 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide text-zinc-300">
                      {CATEGORY_LABEL[part.category]}
                    </span>
                    <span className="font-mono text-xs text-zinc-500">
                      {part.brand}
                    </span>
                  </div>
                  <span className="font-mono text-lg font-semibold tabular-nums text-zinc-100">
                    {formatPrice(part.price)}
                  </span>
                </div>

                {/* Part Name */}
                <h2 className="mt-3 text-base font-semibold leading-snug text-zinc-100">
                  {part.name}
                </h2>

                {/* Key Spec Pills */}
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

                {/* Description */}
                <p className="mt-3.5 text-sm leading-relaxed text-zinc-400">
                  {part.description}
                </p>
              </div>

              {/* Action Footer */}
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-zinc-800/80 pt-4">
                <div className="flex items-center gap-2">
                  {ownedCount > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-xs font-medium text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        Owned{ownedCount > 1 ? ` ×${ownedCount}` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => sellPart(part.id)}
                        className="cursor-pointer rounded-md border border-zinc-800 bg-zinc-900/90 px-2 py-1 font-mono text-xs text-zinc-400 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
                        title={`Refund ${formatPrice(part.price)}`}
                      >
                        Sell
                      </button>
                    </>
                  ) : (
                    <span className="font-mono text-xs text-zinc-500">
                      In stock
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!canAfford}
                  onClick={() => buyPart(part)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                    canAfford
                      ? 'cursor-pointer border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:border-emerald-400/70 hover:bg-emerald-500/25 active:scale-[0.99]'
                      : 'cursor-not-allowed border border-zinc-800 bg-zinc-900/70 text-zinc-500'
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
