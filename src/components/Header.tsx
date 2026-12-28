'use client';

import { INITIAL_BUDGET, useGame } from '@/context/GameContext';

export type ActiveTab = 'shop' | 'workbench';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

export function Header({ activeTab, onTabChange }: HeaderProps) {
  const { budget, inventory, installedParts, resetGame } = useGame();

  const installedCount = Object.values(installedParts).filter(Boolean).length;
  const spent = INITIAL_BUDGET - budget;

  const budgetToneClass =
    budget === 0
      ? 'text-rose-400'
      : budget < 150
        ? 'text-amber-400'
        : 'text-emerald-400';

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-[#0B0D10]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand / Logo */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700/80 bg-[#14181F] shadow-inner">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5 text-emerald-400"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="6" y="6" width="12" height="12" rx="2" />
              <rect x="9.5" y="9.5" width="5" height="5" rx="0.75" />
              <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
            </svg>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-semibold tracking-tight text-zinc-100">
              DevRig
            </span>
            <span className="rounded border border-zinc-700/80 bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-medium text-emerald-400">
              v0.1
            </span>
          </div>
        </div>

        {/* Navigation Tab Switcher */}
        <nav
          aria-label="Primary sections"
          className="order-3 flex w-full items-center rounded-lg border border-zinc-800 bg-[#12151B] p-1 sm:order-2 sm:w-auto"
        >
          <button
            type="button"
            onClick={() => onTabChange('shop')}
            className={`flex-1 cursor-pointer rounded-md px-4 py-1.5 text-sm font-medium transition-colors sm:flex-initial ${
              activeTab === 'shop'
                ? 'bg-zinc-800 text-zinc-100 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => onTabChange('workbench')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors sm:flex-initial ${
              activeTab === 'workbench'
                ? 'bg-zinc-800 text-zinc-100 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <span>Workbench</span>
            <span className="rounded bg-zinc-900/90 px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
              {installedCount}/7
            </span>
          </button>
        </nav>

        {/* HUD Telemetry */}
        <div className="order-2 flex items-center gap-2.5 sm:order-3">
          {/* Remaining Budget */}
          <div
            className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-[#12151B] px-3 py-1.5"
            title={`Spent ${formatCurrency(spent)} of ${formatCurrency(INITIAL_BUDGET)}`}
          >
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Budget
            </span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${budgetToneClass}`}
            >
              {formatCurrency(budget)}
            </span>
          </div>

          {/* Inventory Count */}
          <div className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#12151B] px-3 py-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Inventory
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-zinc-100">
              {inventory.length}
            </span>
          </div>

          {/* Reset Run */}
          {inventory.length > 0 && (
            <button
              type="button"
              onClick={resetGame}
              title="Reset budget and clear all parts"
              className="cursor-pointer rounded-lg border border-zinc-800 bg-[#12151B] px-2.5 py-1.5 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:bg-zinc-800/80 hover:text-zinc-200"
            >
              Reset
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
