'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { BenchmarkPanel } from '@/components/BenchmarkPanel';
import { INITIAL_BUDGET, type InstalledParts } from '@/context/GameContext';
import { playBiosBeep } from '@/lib/sound';
import type { CompatibilityResult, PostCheckStatus } from '@/types/hardware';
import type { Level, LevelValidationResult } from '@/types/level';

interface BiosScreenProps {
  result: CompatibilityResult;
  installedParts: InstalledParts;
  activeLevel?: Level | null;
  levelResult?: LevelValidationResult | null;
  onMissionComplete?: (levelId: string) => void;
  onClose: () => void;
  onBootOS?: () => void;
  onOpenShop?: () => void;
  onOpenMissions?: () => void;
}

interface TerminalLine {
  id: string;
  prefix?: string;
  text: string;
  status?: PostCheckStatus | 'OK' | 'BOOT' | 'HALT';
  detail?: string;
}

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

const STEP_LABELS: Record<string, string> = {
  POWER_GOOD_RAIL: 'Checking Power Supply (+12V/+5V/+3.3V)...',
  CHASSIS_MAINBOARD: 'Checking Chassis & Mainboard...',
  CPU_INIT: 'Checking CPU...',
  CPU_THERMAL: 'Checking CPU Cooler & Thermals...',
  DRAM_TRAINING: 'Checking Memory (DRAM)...',
  VGA_DISPLAY_INIT: 'Checking Video / Display Adapter...',
  STORAGE_ENUM: 'Checking Storage & Boot Media...',
};

export function BiosScreen({
  result,
  installedParts,
  activeLevel,
  levelResult,
  onMissionComplete,
  onClose,
  onBootOS,
  onOpenShop,
  onOpenMissions,
}: BiosScreenProps) {
  const bootLines = useMemo<TerminalLine[]>(() => {
    const lines: TerminalLine[] = [
      {
        id: 'bios-header',
        text: 'DevRig BIOS v0.3 (Build 2026.12) — Open Hardware POST Engine',
      },
      {
        id: 'smc-init',
        prefix: '00',
        text: 'Initializing System Management Controller...',
        status: 'OK',
      },
    ];

    for (const step of result.postSequence) {
      lines.push({
        id: `post-${step.step}-${step.label}`,
        prefix: step.step,
        text: STEP_LABELS[step.label] ?? `Checking ${step.label}...`,
        status: step.status,
        detail: step.detail,
      });
    }

    lines.push(
      result.isBootable
        ? {
            id: 'post-verdict',
            text: 'POST PASSED — BOOTING DEVRIG OS...',
            status: 'BOOT',
          }
        : {
            id: 'post-verdict',
            text: `POST HALTED — ${result.errors.length} HARDWARE ${
              result.errors.length === 1 ? 'ERROR' : 'ERRORS'
            } DETECTED`,
            status: 'HALT',
          },
    );

    return lines;
  }, [result]);

  const [visibleCount, setVisibleCount] = useState(1);
  const [showBenchmark, setShowBenchmark] = useState(false);

  useEffect(() => {
    if (visibleCount >= bootLines.length) {
      return;
    }

    const delay = visibleCount === bootLines.length - 1 ? 320 : 230;
    const timer = window.setTimeout(() => {
      setVisibleCount((prev) => Math.min(prev + 1, bootLines.length));
    }, delay);

    return () => window.clearTimeout(timer);
  }, [visibleCount, bootLines.length]);

  const isSequenceDone = visibleCount >= bootLines.length;
  const hasBeepedRef = useRef(false);

  useEffect(() => {
    if (isSequenceDone && !hasBeepedRef.current) {
      hasBeepedRef.current = true;
      playBiosBeep(result.isBootable);
    }
  }, [isSequenceDone, result.isBootable]);

  useEffect(() => {
    if (isSequenceDone && activeLevel && levelResult?.isComplete && onMissionComplete) {
      onMissionComplete(activeLevel.id);
    }
  }, [isSequenceDone, activeLevel, levelResult, onMissionComplete]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (
        event.key === 'Enter' &&
        isSequenceDone &&
        result.isBootable &&
        onBootOS
      ) {
        event.preventDefault();
        onBootOS();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, onBootOS, isSequenceDone, result.isBootable]);

  const totalCost = useMemo(() => {
    return Object.values(installedParts).reduce(
      (sum, part) => sum + (part ? part.price : 0),
      0,
    );
  }, [installedParts]);

  const budgetTarget = activeLevel
    ? activeLevel.requirements.maxBudget
    : INITIAL_BUDGET;
  const budgetUsed =
    activeLevel?.mode === 'troubleshoot' && levelResult
      ? levelResult.netRepairCost
      : totalCost;
  const budgetRemaining = budgetTarget - budgetUsed;
  const loadPercent =
    result.psuWattage > 0
      ? Math.round((result.totalWattage / result.psuWattage) * 100)
      : 0;
  const headroomPercent =
    result.totalWattage > 0 && result.psuWattage > 0
      ? Math.round(
          ((result.psuWattage - result.totalWattage) / result.totalWattage) *
            100,
        )
      : 0;
  const psuEfficiency = installedParts.psu?.efficiencyRating ?? 'Standard';

  const statusBadgeClass = (status: TerminalLine['status']): string => {
    switch (status) {
      case 'PASS':
      case 'OK':
      case 'BOOT':
        return 'text-emerald-300';
      case 'WARN':
        return 'text-amber-300';
      case 'FAIL':
      case 'HALT':
        return 'text-rose-400';
      case 'SKIP':
      default:
        return 'text-emerald-600';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="DevRig BIOS POST Terminal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-6"
    >
      {/* CRT Monitor Bezel */}
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-emerald-500/35 bg-[#050907] shadow-[0_0_80px_rgba(16,185,129,0.2)]">
        {/* Subtle CRT Scanlines Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-[0.07]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(16,185,129,0.5) 0px, rgba(16,185,129,0.5) 1px, transparent 1px, transparent 3px)',
          }}
        />

        {/* Monitor Top Chrome */}
        <div className="relative z-20 flex items-center justify-between border-b border-emerald-900/70 bg-[#071009] px-4 py-2.5 font-mono text-xs">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                !isSequenceDone
                  ? 'animate-pulse bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : result.isBootable
                    ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                    : 'animate-pulse bg-rose-500 shadow-[0_0_8px_#f43f5e]'
              }`}
            />
            <span className="font-mono font-semibold tracking-wider text-emerald-400">
              DEVRIG-CRT // BIOS POST DIAGNOSTICS
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isSequenceDone && (
              <button
                type="button"
                onClick={() => setVisibleCount(bootLines.length)}
                className="cursor-pointer rounded border border-emerald-800/80 bg-emerald-950/60 px-2 py-0.5 text-[11px] text-emerald-300 transition-colors hover:border-emerald-500/70 hover:text-emerald-100"
              >
                Skip &gt;&gt;
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded border border-emerald-900/80 bg-emerald-950/40 px-2 py-0.5 text-[11px] text-emerald-400 transition-colors hover:border-emerald-600 hover:text-emerald-200"
              title="Power off terminal (Esc)"
            >
              [ESC] PWR OFF
            </button>
          </div>
        </div>

        {/* CRT Scrollable Terminal Body */}
        <div className="relative z-20 flex-1 overflow-y-auto p-5 font-mono text-xs leading-relaxed text-emerald-400 sm:p-6 sm:text-sm">
          {/* BIOS Brand Banner */}
          <div className="mb-4 border-b border-emerald-900/60 pb-3 text-[11px] text-emerald-500/90 sm:text-xs">
            <p className="font-semibold tracking-wide text-emerald-300">
              AMERICAN DEVRIG MEGATRENDS — UEFI/BIOS v0.1.0
            </p>
            <p>
              PRESS [ESC] TO POWER DOWN | TOTAL ESTIMATED LOAD:{' '}
              {result.totalWattage}W | PSU:{' '}
              {result.psuWattage > 0 ? `${result.psuWattage}W` : 'NONE'}
            </p>
          </div>

          {/* Line-by-line Boot Sequence */}
          <div className="space-y-2">
            {bootLines.slice(0, visibleCount).map((line) => (
              <div key={line.id} className="space-y-0.5">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2">
                    {line.prefix && (
                      <span className="text-emerald-700">[{line.prefix}]</span>
                    )}
                    <span
                      className={
                        line.status === 'HALT'
                          ? 'font-bold text-rose-400'
                          : line.status === 'BOOT'
                            ? 'font-bold text-emerald-300'
                            : 'text-emerald-300/95'
                      }
                    >
                      {line.text}
                    </span>
                  </div>
                  {line.status &&
                    line.status !== 'BOOT' &&
                    line.status !== 'HALT' && (
                      <span
                        className={`shrink-0 font-bold ${statusBadgeClass(line.status)}`}
                      >
                        [{line.status}]
                      </span>
                    )}
                </div>
                {line.detail && (
                  <p
                    className={`pl-7 text-[11px] sm:text-xs ${
                      line.status === 'FAIL'
                        ? 'text-rose-300/90'
                        : line.status === 'WARN'
                          ? 'text-amber-300/90'
                          : 'text-emerald-500/80'
                    }`}
                  >
                    &gt; {line.detail}
                  </p>
                )}
              </div>
            ))}

            {!isSequenceDone && (
              <p className="pt-1 text-emerald-400">
                <span className="inline-block h-4 w-2 animate-pulse bg-emerald-400 align-middle" />
              </p>
            )}
          </div>

          {/* FAIL STATE: Beep Codes & Error Breakdown */}
          {isSequenceDone && !result.isBootable && (
            <div className="mt-6 space-y-4 border-t border-rose-500/40 pt-5">
              {/* Simulated Piezo Beep Code Banner */}
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/25 p-3.5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
                  <span className="inline-block h-2 w-2 animate-ping rounded-full bg-rose-400" />
                  BIOS Speaker Beep Code Output
                </div>
                <ul className="mt-2 space-y-1 text-xs text-rose-200/95">
                  {Array.from(
                    new Set(result.errors.map((err) => err.beepCode)),
                  ).map((beep) => (
                    <li key={beep} className="flex items-start gap-2">
                      <span className="text-rose-400">&#9834;</span>
                      <span>{beep}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Detailed Hardware Errors */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                  Fatal Diagnostics ({result.errors.length})
                </p>
                {result.errors.map((err) => (
                  <div
                    key={`${err.code}-${err.biosMessage}`}
                    className="rounded-lg border border-rose-900/80 bg-[#120709] p-3.5"
                  >
                    <p className="text-[11px] font-semibold text-rose-400">
                      {err.biosMessage}
                    </p>
                    <p className="mt-1 font-sans text-sm font-semibold text-zinc-100">
                      {err.title}
                    </p>
                    <p className="mt-1 font-sans text-xs leading-relaxed text-zinc-300">
                      {err.message}
                    </p>
                    <p className="mt-2 text-[11px] text-amber-300/90">
                      BEEP CODE: {err.beepCode}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PASS STATE: Celebration & Telemetry Summary */}
          {isSequenceDone && result.isBootable && (
            <div className="mt-6 space-y-4 border-t border-emerald-500/40 pt-5">
              <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/25 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeLevel && levelResult?.isComplete ? (
                      <span className="rounded border border-emerald-300/80 bg-emerald-400/25 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-100 shadow-[0_0_12px_rgba(52,211,153,0.3)]">
                        ★ Mission Complete!
                      </span>
                    ) : (
                      <span className="rounded border border-emerald-400/60 bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-200">
                        Build Complete!
                      </span>
                    )}
                    <span className="text-xs text-emerald-400">
                      1 Short Beep — System Nominal
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-500">
                    DEVRIG_OS v0.2 READY
                  </span>
                </div>

                <p className="mt-3 font-sans text-sm leading-relaxed text-emerald-100/90">
                  {activeLevel && levelResult?.isComplete
                    ? `Client order "${activeLevel.title}" for ${activeLevel.client} passed BIOS POST and satisfied every specification!`
                    : 'All hardware compatibility checks passed BIOS POST. Your custom rig powered on cleanly and is ready to boot DevRig OS.'}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  {onBootOS && (
                    <button
                      type="button"
                      onClick={onBootOS}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-400/80 bg-emerald-500/25 px-4 py-2 font-mono text-xs font-bold tracking-wide text-emerald-100 shadow-[0_0_20px_rgba(16,185,129,0.25)] transition-all hover:border-emerald-300 hover:bg-emerald-500/35 hover:text-white"
                    >
                      <span>Boot into DevRig OS &rarr;</span>
                      <span className="rounded border border-emerald-400/40 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                        ENTER
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowBenchmark((prev) => !prev)}
                    className="cursor-pointer rounded-lg border border-sky-500/60 bg-sky-500/15 px-3.5 py-2 font-mono text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400 hover:bg-sky-500/25 hover:text-white"
                  >
                    {showBenchmark ? 'Hide Benchmark' : 'Run Benchmark'}
                  </button>
                  {onOpenMissions && activeLevel && levelResult?.isComplete && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenMissions();
                      }}
                      className="cursor-pointer rounded-lg border border-emerald-700/80 bg-emerald-950/50 px-3.5 py-2 font-mono text-xs font-medium text-emerald-300 transition-colors hover:border-emerald-500 hover:text-emerald-100"
                    >
                      Browse Next Mission &rarr;
                    </button>
                  )}
                </div>

                {/* Success Telemetry Metrics */}
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-emerald-800/70 bg-[#07120A] p-3">
                    <p className="text-[10px] uppercase tracking-wider text-emerald-500">
                      {activeLevel?.mode === 'troubleshoot'
                        ? 'Net Repair Cost'
                        : 'Total Build Cost'}
                    </p>
                    <p className="mt-1 text-lg font-bold text-emerald-200">
                      {formatCurrency(budgetUsed)}
                    </p>
                    <p className="text-[11px] text-emerald-500/90">
                      {budgetRemaining >= 0
                        ? `${formatCurrency(budgetRemaining)} under ${formatCurrency(budgetTarget)} cap`
                        : `${formatCurrency(Math.abs(budgetRemaining))} over cap`}
                    </p>
                  </div>

                  <div className="rounded-lg border border-emerald-800/70 bg-[#07120A] p-3">
                    <p className="text-[10px] uppercase tracking-wider text-emerald-500">
                      Total System TDP
                    </p>
                    <p className="mt-1 text-lg font-bold text-emerald-200">
                      {result.totalWattage}W
                    </p>
                    <p className="text-[11px] text-emerald-500/90">
                      PSU: {result.psuWattage}W ({loadPercent}% load)
                    </p>
                  </div>

                  <div className="rounded-lg border border-emerald-800/70 bg-[#07120A] p-3">
                    <p className="text-[10px] uppercase tracking-wider text-emerald-500">
                      PSU Efficiency
                    </p>
                    <p className="mt-1 text-lg font-bold text-emerald-200">
                      {psuEfficiency}
                    </p>
                    <p className="text-[11px] text-emerald-500/90">
                      +{headroomPercent}% power headroom
                    </p>
                  </div>
                </div>
              </div>

              {/* Interactive Benchmark & Bottleneck Analyzer Panel */}
              {showBenchmark && (
                <BenchmarkPanel
                  build={installedParts}
                  onClose={() => setShowBenchmark(false)}
                />
              )}

              {/* Client Mission Objectives Verification (if a mission is active) */}
              {activeLevel && levelResult && (
                <div
                  className={`rounded-lg border p-3.5 ${
                    levelResult.isComplete
                      ? 'border-emerald-500/40 bg-emerald-950/20'
                      : 'border-amber-500/45 bg-amber-950/20'
                  }`}
                >
                  <p
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      levelResult.isComplete
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                    }`}
                  >
                    {levelResult.isComplete
                      ? `Client Objectives Verified — ${activeLevel.title}`
                      : `BIOS Passed — Client Requirements Not Yet Met (${activeLevel.title})`}
                  </p>
                  <ul className="mt-2 space-y-1 text-xs">
                    {levelResult.objectives.map((objective) => (
                      <li
                        key={objective.id}
                        className={`flex items-baseline justify-between gap-2 ${
                          objective.passed
                            ? 'text-emerald-300/95'
                            : 'text-amber-200'
                        }`}
                      >
                        <span>
                          {objective.passed ? '[✓]' : '[✗]'} {objective.label}
                        </span>
                        <span className="shrink-0 text-[11px] opacity-80">
                          {objective.detail}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Advisory Non-Blocking Warnings (if any) */}
              {result.warnings.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                    BIOS Advisory Notices ({result.warnings.length})
                  </p>
                  {result.warnings.map((warn) => (
                    <div
                      key={warn.code}
                      className="rounded-lg border border-amber-500/35 bg-amber-950/20 p-3"
                    >
                      <p className="text-[11px] font-semibold text-amber-300">
                        {warn.biosMessage}
                      </p>
                      <p className="mt-1 font-sans text-xs text-amber-100/90">
                        {warn.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Monitor Bottom Action Bar */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-900/70 bg-[#071009] px-5 py-3.5">
          <span className="font-mono text-[11px] text-emerald-600">
            {isSequenceDone
              ? result.isBootable
                ? 'STATUS: OS_BOOT_COMPLETE'
                : 'STATUS: POST_ERROR_HALT'
              : 'STATUS: EXECUTING_POST...'}
          </span>

          <div className="flex items-center gap-2.5">
            {onOpenShop && isSequenceDone && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShop();
                }}
                className="cursor-pointer rounded-lg border border-emerald-800/80 bg-emerald-950/50 px-4 py-2 font-mono text-xs font-medium text-emerald-300 transition-colors hover:border-emerald-500/70 hover:text-emerald-100"
              >
                Open Parts Shop
              </button>
            )}
            {onBootOS && isSequenceDone && result.isBootable && (
              <button
                type="button"
                onClick={onBootOS}
                className="cursor-pointer rounded-lg border border-emerald-400/80 bg-emerald-500/25 px-4 py-2 font-mono text-xs font-bold text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.2)] transition-all hover:border-emerald-300 hover:bg-emerald-500/35 hover:text-white"
              >
                Boot into DevRig OS &rarr;
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`cursor-pointer rounded-lg px-4 py-2 font-mono text-xs font-semibold transition-all ${
                isSequenceDone && !result.isBootable
                  ? 'border border-rose-500/60 bg-rose-500/20 text-rose-200 hover:border-rose-400 hover:bg-rose-500/30'
                  : 'border border-emerald-800/80 bg-emerald-950/50 text-emerald-300 hover:border-emerald-500/70 hover:text-emerald-100'
              }`}
            >
              {isSequenceDone && !result.isBootable
                ? 'Power Off & Fix Rig'
                : isSequenceDone && result.isBootable
                  ? 'Back to Workbench'
                  : 'Abort & Power Off'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
