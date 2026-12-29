'use client';

import { useMemo, useState } from 'react';
import { validateLevel } from '@/lib/levelValidator';
import { useGameStore } from '@/store/useGameStore';

interface MissionBannerProps {
  onOpenMissions: () => void;
}

export function MissionBanner({ onOpenMissions }: MissionBannerProps) {
  const activeLevel = useGameStore((s) => s.activeMission);
  const installedParts = useGameStore((s) => s.installedParts);
  const completedLevelIds = useGameStore((s) => s.completedMissions);
  const startFreeBuild = useGameStore((s) => s.startFreeBuild);
  const [showHint, setShowHint] = useState(false);

  const validation = useMemo(() => {
    if (!activeLevel) {
      return null;
    }
    return validateLevel(activeLevel, installedParts);
  }, [activeLevel, installedParts]);

  if (!activeLevel || !validation) {
    return null;
  }

  const isCompletedBefore = completedLevelIds.includes(activeLevel.id);
  const passedCount = validation.objectives.filter((o) => o.passed).length;

  return (
    <div
      className={`studio-panel mb-6 rounded-2xl p-4 ${
        validation.isComplete
          ? 'border-emerald-500/50'
          : activeLevel.mode === 'troubleshoot'
            ? 'border-amber-500/40'
            : 'border-sky-500/40'
      }`}
    >
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                activeLevel.mode === 'troubleshoot'
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-sky-500/40 bg-sky-500/15 text-sky-300'
              }`}
            >
              {activeLevel.mode === 'troubleshoot'
                ? 'Troubleshoot Mission'
                : 'Client Build Order'}
            </span>
            <span className="font-mono text-xs text-slate-400">
              {activeLevel.client}
            </span>
            {(validation.isComplete || isCompletedBefore) && (
              <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                {validation.isComplete
                  ? 'Ready for BIOS POST!'
                  : 'Previously Completed'}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h2 className="text-base font-semibold text-slate-100">
              {activeLevel.title}
            </h2>
            <span className="text-xs text-slate-400">
              {activeLevel.requirements.targetUseCase}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="studio-inset rounded-lg px-2.5 py-1 font-mono text-xs text-emerald-300">
            {passedCount}/{validation.objectives.length} Objectives
          </span>
          {activeLevel.hint && (
            <button
              type="button"
              onClick={() => setShowHint((prev) => !prev)}
              className="cursor-pointer rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400 hover:bg-amber-500/20"
            >
              {showHint ? 'Hide Hint' : 'Hint'}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMissions}
            className="cursor-pointer rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100"
          >
            Missions
          </button>
          <button
            type="button"
            onClick={startFreeBuild}
            className="cursor-pointer rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs font-medium text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-200"
          >
            Free Build
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {validation.objectives.map((objective) => (
          <div
            key={objective.id}
            title={objective.detail}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] ${
              objective.passed
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-800 bg-slate-950/75 text-slate-400'
            }`}
          >
            <span className="font-bold">{objective.passed ? '✓' : '○'}</span>
            <span>{objective.label}</span>
            <span className="hidden text-slate-500 sm:inline">
              · {objective.detail}
            </span>
          </div>
        ))}
      </div>

      {showHint && activeLevel.hint && (
        <p className="studio-inset mt-3 rounded-xl px-3.5 py-2.5 text-xs leading-relaxed text-slate-300">
          <span className="font-mono font-semibold text-amber-300">
            TECH HINT:{' '}
          </span>
          {activeLevel.hint}
        </p>
      )}
    </div>
  );
}
