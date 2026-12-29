'use client';

import { useMemo, useState } from 'react';
import { VALIDATED_LEVELS } from '@/schemas/levelSchema';
import { INITIAL_BUDGET, useGameStore } from '@/store/useGameStore';
import type { Level, LevelDifficulty, LevelMode } from '@/types/level';

const LEVELS_CATALOG: readonly Level[] = VALIDATED_LEVELS;

interface MissionsProps {
  onSelectShop: () => void;
  onSelectWorkbench: () => void;
}

type ModeFilter = 'all' | LevelMode;

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

function formatStorageGb(gb: number): string {
  if (gb >= 1000 && gb % 1000 === 0) {
    return `${gb / 1000}TB`;
  }
  return `${gb}GB`;
}

const DIFFICULTY_STYLES: Record<LevelDifficulty, string> = {
  Beginner: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
  Intermediate: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
  Advanced: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
};

function getRequirementChips(level: Level): string[] {
  const chips: string[] = [];
  const { requirements } = level;

  chips.push(
    level.mode === 'build'
      ? `Max ${formatCurrency(requirements.maxBudget)}`
      : `${formatCurrency(requirements.maxBudget)} Repair Budget`,
  );

  if (requirements.minCpuCores) {
    chips.push(`>= ${requirements.minCpuCores} CPU Cores`);
  }
  if (requirements.minRamGb) {
    chips.push(
      requirements.requiredRamType
        ? `>= ${requirements.minRamGb}GB ${requirements.requiredRamType}`
        : `>= ${requirements.minRamGb}GB RAM`,
    );
  } else if (requirements.requiredRamType) {
    chips.push(requirements.requiredRamType);
  }
  if (requirements.requiresDedicatedGpu) {
    chips.push(
      requirements.minGpuVramGb
        ? `GPU >= ${requirements.minGpuVramGb}GB VRAM`
        : 'Dedicated GPU',
    );
  }
  if (requirements.minStorageGb) {
    const cap = formatStorageGb(requirements.minStorageGb);
    chips.push(
      requirements.requiredStorageInterface
        ? `>= ${cap} ${requirements.requiredStorageInterface}`
        : `>= ${cap} Storage`,
    );
  }

  return chips;
}

export function Missions({
  onSelectShop,
  onSelectWorkbench,
}: MissionsProps) {
  const activeLevel = useGameStore((s) => s.activeMission);
  const completedLevelIds = useGameStore((s) => s.completedMissions);
  const startLevel = useGameStore((s) => s.loadMission);
  const startFreeBuild = useGameStore((s) => s.startFreeBuild);
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');

  const completedSet = useMemo(
    () => new Set(completedLevelIds),
    [completedLevelIds],
  );

  const filteredLevels = useMemo(() => {
    if (modeFilter === 'all') {
      return LEVELS_CATALOG;
    }
    return LEVELS_CATALOG.filter((level) => level.mode === modeFilter);
  }, [modeFilter]);

  const completedCount = LEVELS_CATALOG.filter((level) =>
    completedSet.has(level.id),
  ).length;
  const progressPercent = Math.round(
    (completedCount / Math.max(1, LEVELS_CATALOG.length)) * 100,
  );

  const handleAcceptLevel = (level: Level) => {
    startLevel(level);
    if (level.mode === 'troubleshoot') {
      onSelectWorkbench();
    } else {
      onSelectShop();
    }
  };

  const handleResumeActive = (level: Level) => {
    if (level.mode === 'troubleshoot') {
      onSelectWorkbench();
    } else {
      onSelectShop();
    }
  };

  const handleFreeBuild = () => {
    startFreeBuild();
    onSelectShop();
  };

  const buildCount = LEVELS_CATALOG.filter((l) => l.mode === 'build').length;
  const troubleshootCount = LEVELS_CATALOG.filter(
    (l) => l.mode === 'troubleshoot',
  ).length;

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
      {/* Missions Header & Completion Progress */}
      <div className="studio-panel mb-6 flex flex-col justify-between gap-4 rounded-2xl p-5 lg:flex-row lg:items-center">
        <div>
          <p className="font-mono text-xs tracking-widest text-emerald-400 uppercase">
            Client Orders &amp; Repair Tickets
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">
            Missions
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Build custom systems to client specifications or diagnose broken
            hardware on the 2D workbench using BIOS POST diagnostics.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:min-w-72">
          <div className="flex items-center justify-between font-mono text-xs">
            <span className="text-slate-400">Mission Progress</span>
            <span className="font-semibold text-emerald-400">
              {completedCount} / {LEVELS_CATALOG.length} Completed
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-slate-800 ring-inset">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <p className="font-mono text-[11px] text-slate-400">
            Active Mode:{' '}
            <span className="font-medium text-slate-200">
              {activeLevel ? activeLevel.title : 'Free Build ($1,000 Sandbox)'}
            </span>
          </p>
        </div>
      </div>

      {/* Free Build Sandbox Card */}
      <div
        className={`studio-panel mb-6 flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center ${
          activeLevel === null
            ? 'border-emerald-500/45'
            : ''
        }`}
      >
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
              Sandbox Mode
            </span>
            {activeLevel === null && (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Active
              </span>
            )}
          </div>
          <h2 className="mt-2 text-lg font-semibold text-slate-100">
            Free Build Mode ({formatCurrency(INITIAL_BUDGET)} Budget)
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Experiment freely with all 8 hardware slots, test compatibility
            rules, run benchmarks, and boot into DevRig OS.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {activeLevel === null ? (
            <button
              type="button"
              onClick={onSelectShop}
              className="cursor-pointer rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-200 transition-all hover:border-emerald-400 hover:bg-emerald-500/25 hover:text-white"
            >
              Continue Free Build &rarr;
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFreeBuild}
              className="cursor-pointer rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-200"
            >
              Switch to Free Build
            </button>
          )}
        </div>
      </div>

      {/* Mode Filter Tabs */}
      <div
        role="tablist"
        aria-label="Mission mode filters"
        className="mb-6 flex items-center gap-2 overflow-x-auto pb-1"
      >
        {(
          [
            { id: 'all', label: 'All Missions', count: LEVELS_CATALOG.length },
            { id: 'build', label: 'Build Orders', count: buildCount },
            {
              id: 'troubleshoot',
              label: 'Troubleshooting',
              count: troubleshootCount,
            },
          ] as const
        ).map((tab) => {
          const isActive = modeFilter === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => setModeFilter(tab.id)}
              className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-all ${
                isActive
                  ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-200'
                  : 'border-slate-800/90 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] ${
                  isActive
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'bg-slate-950/80 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Missions Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredLevels.map((level) => {
          const isCompleted = completedSet.has(level.id);
          const isActive = activeLevel?.id === level.id;
          const chips = getRequirementChips(level);
          const presetCount = level.presetParts
            ? Object.values(level.presetParts).filter(Boolean).length
            : 0;

          return (
            <article
              key={level.id}
              className={`studio-panel flex flex-col justify-between rounded-2xl p-5 transition-all hover:border-slate-700/80 ${
                isActive
                  ? 'border-emerald-500/60'
                  : isCompleted
                    ? 'border-emerald-500/25'
                    : ''
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                        level.mode === 'troubleshoot'
                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                          : 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                      }`}
                    >
                      {level.mode === 'troubleshoot'
                        ? 'Troubleshoot'
                        : 'Build Order'}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${DIFFICULTY_STYLES[level.difficulty]}`}
                    >
                      {level.difficulty}
                    </span>
                  </div>

                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                      ✓ Completed
                    </span>
                  ) : isActive ? (
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-emerald-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Active
                    </span>
                  ) : null}
                </div>

                <h2 className="mt-3 text-lg font-semibold leading-snug text-slate-100">
                  {level.title}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-400">
                  Client: {level.client}
                </p>

                <p className="mt-3 text-sm leading-relaxed text-slate-400">
                  {level.description}
                </p>

                <div className="studio-inset mt-3 rounded-xl px-3 py-2 text-xs text-slate-300">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                    Target:{' '}
                  </span>
                  {level.requirements.targetUseCase}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {chips.map((chip) => (
                    <span
                      key={chip}
                      className="rounded-md border border-slate-800 bg-slate-950/75 px-2 py-0.5 font-mono text-[11px] text-slate-300"
                    >
                      {chip}
                    </span>
                  ))}
                  {level.mode === 'troubleshoot' && presetCount > 0 && (
                    <span className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                      {presetCount} Pre-installed Parts
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-4">
                <div className="font-mono text-xs text-slate-400">
                  {level.mode === 'troubleshoot'
                    ? `Repair Budget: ${formatCurrency(level.startingBudget)}`
                    : `Budget: ${formatCurrency(level.startingBudget)}`}
                </div>

                {isActive ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAcceptLevel(level)}
                      className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100"
                    >
                      Restart
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResumeActive(level)}
                      className="cursor-pointer rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:border-emerald-400 hover:bg-emerald-500/30"
                    >
                      Resume &rarr;
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleAcceptLevel(level)}
                    className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-semibold transition-all ${
                      level.mode === 'troubleshoot'
                        ? 'border-amber-500/45 bg-amber-500/15 text-amber-200 hover:border-amber-400 hover:bg-amber-500/25'
                        : 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200 hover:border-emerald-400 hover:bg-emerald-500/25'
                    }`}
                  >
                    {level.mode === 'troubleshoot'
                      ? isCompleted
                        ? 'Replay Repair →'
                        : 'Diagnose Rig →'
                      : isCompleted
                        ? 'Replay Order →'
                        : 'Accept Order →'}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
