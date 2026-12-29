'use client';

import { DetailedPartThumbnail } from '@/components/RigGraphics';
import { playInstallSound } from '@/lib/sound';
import { VALIDATED_LEVELS } from '@/schemas/levelSchema';
import { useGameStore } from '@/store/useGameStore';

const TOTAL_MISSIONS = VALIDATED_LEVELS.length;

export type ActiveTab = 'missions' | 'shop' | 'workbench' | 'network_lab';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

export function Header({ activeTab, onTabChange }: HeaderProps) {
  const activeMission = useGameStore((s) => s.activeMission);
  const startingBudget = useGameStore((s) => s.startingBudget);
  const budget = useGameStore((s) => s.budget);
  const inventory = useGameStore((s) => s.inventory);
  const installedParts = useGameStore((s) => s.installedParts);
  const completedMissions = useGameStore((s) => s.completedMissions);
  const sfxEnabled = useGameStore((s) => s.sfxEnabled);
  const toggleSfx = useGameStore((s) => s.toggleSfx);
  const resetGame = useGameStore((s) => s.resetGame);

  const installedCount = Object.values(installedParts).filter(Boolean).length;

  const budgetToneClass =
    budget === 0
      ? 'text-rose-400'
      : budget < Math.min(150, startingBudget * 0.25)
        ? 'text-amber-300'
        : 'text-emerald-400';

  const canReset = inventory.length > 0 || budget !== startingBudget;

  const handleToggleSound = () => {
    const enabledNow = toggleSfx();
    if (enabledNow) {
      playInstallSound();
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080B10]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <div className="flex items-center gap-3">
          <div className="studio-inset flex h-10 w-10 items-center justify-center rounded-xl p-1.5">
            <DetailedPartThumbnail category="cpu" className="h-7 w-7" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-semibold tracking-tight text-slate-100">
              DevRig
            </span>
            <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
              Studio
            </span>
          </div>
        </div>

        {/* Navigation Tab Switcher */}
        <nav
          aria-label="Primary sections"
          className="order-3 flex w-full items-center gap-1 rounded-xl border border-slate-800/90 bg-slate-900/75 p-1 sm:order-2 sm:w-auto"
        >
          <button
            type="button"
            onClick={() => onTabChange('missions')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all sm:flex-initial ${
              activeTab === 'missions'
                ? 'bg-slate-800 text-slate-100 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Missions</span>
            <span className="rounded-md bg-slate-950/80 px-1.5 py-0.5 font-mono text-[11px] text-emerald-400">
              {completedMissions.length}/{TOTAL_MISSIONS}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('shop')}
            className={`flex-1 cursor-pointer rounded-lg px-4 py-1.5 text-sm font-medium transition-all sm:flex-initial ${
              activeTab === 'shop'
                ? 'bg-slate-800 text-slate-100 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Shop
          </button>

          <button
            type="button"
            onClick={() => onTabChange('workbench')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all sm:flex-initial ${
              activeTab === 'workbench'
                ? 'bg-slate-800 text-slate-100 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Workbench</span>
            <span className="rounded-md bg-slate-950/80 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
              {installedCount}/8
            </span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('network_lab')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all sm:flex-initial ${
              activeTab === 'network_lab'
                ? 'bg-slate-800 text-slate-100 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Network Lab</span>
            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
              2D
            </span>
          </button>
        </nav>

        {/* HUD Telemetry & Sound Toggle */}
        <div className="order-2 flex items-center gap-2 sm:order-3">
          <div
            className="studio-inset flex items-center gap-2 rounded-xl px-3 py-1.5"
            title={
              activeMission?.mode === 'troubleshoot'
                ? `Repair cash available (started with ${formatCurrency(startingBudget)})`
                : `Remaining budget out of ${formatCurrency(startingBudget)}`
            }
          >
            <span className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">
              {activeMission?.mode === 'troubleshoot' ? 'Cash' : 'Budget'}
            </span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${budgetToneClass}`}
            >
              {formatCurrency(budget)}
            </span>
          </div>

          <div className="studio-inset hidden items-center gap-2 rounded-xl px-3 py-1.5 sm:flex">
            <span className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">
              Inventory
            </span>
            <span className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {inventory.length}
            </span>
          </div>

          {/* SFX Mute / Unmute Toggle */}
          <button
            type="button"
            onClick={handleToggleSound}
            aria-pressed={sfxEnabled}
            title={
              sfxEnabled
                ? 'Mute hardware sound effects'
                : 'Unmute hardware sound effects'
            }
            className={`studio-inset flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors ${
              !sfxEnabled
                ? 'text-slate-500 hover:text-slate-300'
                : 'text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {!sfxEnabled ? (
                <>
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </>
              ) : (
                <>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </>
              )}
            </svg>
            <span className="hidden font-mono text-[11px] md:inline">
              {sfxEnabled ? 'SFX' : 'Muted'}
            </span>
          </button>

          {canReset && (
            <button
              type="button"
              onClick={resetGame}
              title={
                activeMission
                  ? `Restart mission: ${activeMission.title}`
                  : 'Reset budget and clear all parts'
              }
              className="studio-inset cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:border-rose-500/40 hover:text-rose-300"
            >
              Reset
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
