'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  runBenchmark,
  type BottleneckSeverity,
  type PerformanceTier,
} from '@/lib/benchmark';
import type { PCBuild } from '@/types/hardware';

interface BenchmarkPanelProps {
  build: PCBuild;
  onClose?: () => void;
}

const TIER_STYLES: Record<PerformanceTier, string> = {
  S: 'border-emerald-300/70 bg-emerald-400/20 text-emerald-100',
  A: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
  B: 'border-sky-500/50 bg-sky-500/15 text-sky-300',
  C: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
  D: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
};

const SEVERITY_STYLES: Record<BottleneckSeverity, string> = {
  high: 'border-rose-500/50 bg-rose-950/35 text-rose-300',
  moderate: 'border-amber-500/45 bg-amber-950/30 text-amber-300',
  info: 'border-sky-500/40 bg-sky-950/25 text-sky-300',
};

const PROGRESS_LABELS = [
  'Testing CPU IPC & compile throughput...',
  'Stress-testing GPU shaders & VRAM...',
  'Measuring RAM bandwidth & storage I/O...',
  'Computing bottleneck profile...',
];

export function BenchmarkPanel({ build, onClose }: BenchmarkPanelProps) {
  const result = useMemo(() => runBenchmark(build), [build]);
  const [step, setStep] = useState(0);

  const isComplete = step >= PROGRESS_LABELS.length;

  useEffect(() => {
    if (isComplete) {
      return;
    }
    const timer = window.setTimeout(() => {
      setStep((prev) => Math.min(prev + 1, PROGRESS_LABELS.length));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [step, isComplete]);

  const progressPercent = Math.min(
    100,
    Math.round(((step + 1) / PROGRESS_LABELS.length) * 100),
  );

  const metrics = [
    {
      label: 'Gaming Score',
      subtitle: 'GPU/iGPU + CPU + RAM',
      score: result.gamingScore,
      tier: result.gamingTier,
      barClass:
        result.gamingScore >= 72
          ? 'bg-emerald-400'
          : result.gamingScore >= 50
            ? 'bg-sky-400'
            : 'bg-amber-400',
    },
    {
      label: 'Workstation / Compile',
      subtitle: 'CPU + RAM + Storage',
      score: result.workstationScore,
      tier: result.workstationTier,
      barClass:
        result.workstationScore >= 72
          ? 'bg-emerald-400'
          : result.workstationScore >= 50
            ? 'bg-sky-400'
            : 'bg-amber-400',
    },
    {
      label: 'Price-to-Performance',
      subtitle: `Value @ $${result.totalCost.toLocaleString('en-US')}`,
      score: result.valueScore,
      tier: result.valueTier,
      barClass: 'bg-emerald-400',
    },
  ];

  return (
    <div className="rounded-xl border border-emerald-500/45 bg-[#06110A] p-4 font-mono">
      <div className="flex items-center justify-between gap-2 border-b border-emerald-900/70 pb-2.5">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              isComplete
                ? 'bg-emerald-400'
                : 'animate-pulse bg-sky-400'
            }`}
          />
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            DevRig Benchmark &amp; Bottleneck Analyzer
          </span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded border border-emerald-900/80 px-2 py-0.5 text-[10px] text-emerald-500 transition-colors hover:border-emerald-600 hover:text-emerald-200"
          >
            Hide
          </button>
        )}
      </div>

      {!isComplete ? (
        <div className="py-4">
          <div className="flex items-center justify-between text-xs text-emerald-300">
            <span>{PROGRESS_LABELS[step] ?? 'Finalizing...'}</span>
            <span>{progressPercent}%</span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-emerald-950 ring-1 ring-inset ring-emerald-900">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-150"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="mt-3.5 space-y-4">
          {/* Primary Benchmark Scores */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-lg border border-emerald-900/70 bg-[#040B06] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-emerald-200">
                    {metric.label}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${TIER_STYLES[metric.tier]}`}
                  >
                    Tier {metric.tier}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-xl font-bold text-emerald-100">
                    {metric.score}
                    <span className="text-xs font-normal text-emerald-600">
                      /100
                    </span>
                  </span>
                  <span className="text-[10px] text-emerald-600">
                    {metric.subtitle}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-emerald-950">
                  <div
                    className={`h-full rounded-full ${metric.barClass}`}
                    style={{ width: `${metric.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Subsystem Breakdown */}
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-emerald-600">Subsystems:</span>
            {(
              [
                ['CPU', result.components.cpu],
                ['GPU/iGPU', result.components.gpu],
                ['RAM', result.components.ram],
                ['Storage', result.components.storage],
              ] as const
            ).map(([label, score]) => (
              <span
                key={label}
                className="rounded border border-emerald-900/80 bg-[#040B06] px-2 py-0.5 text-emerald-300"
              >
                {label}: <strong className="text-emerald-100">{score}</strong>
              </span>
            ))}
          </div>

          {/* Bottleneck Analysis */}
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Bottleneck Analysis
            </p>
            {result.bottlenecks.length === 0 ? (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-3">
                <p className="text-xs font-semibold text-emerald-200">
                  ✓ Balanced Configuration — No Major Bottlenecks Detected
                </p>
                <p className="mt-1 font-sans text-xs text-emerald-300/85">
                  Your CPU, GPU, RAM, and storage performance tiers are well
                  matched for both gaming and developer workloads.
                </p>
              </div>
            ) : (
              result.bottlenecks.map((finding) => (
                <div
                  key={finding.code}
                  className={`rounded-lg border p-3 ${SEVERITY_STYLES[finding.severity]}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans text-xs font-semibold text-zinc-100">
                      {finding.title}
                    </span>
                    <span className="shrink-0 rounded border border-current/40 px-1.5 py-0.5 text-[10px] font-bold uppercase">
                      {finding.severity}
                    </span>
                  </div>
                  <p className="mt-1 font-sans text-xs leading-relaxed text-zinc-300">
                    {finding.explanation}
                  </p>
                  <p className="mt-1.5 font-sans text-[11px] text-zinc-400">
                    <span className="font-mono font-semibold text-zinc-200">
                      TIP:{' '}
                    </span>
                    {finding.recommendation}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
