'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { validateLevel } from '@/lib/levelValidator';
import {
  autocompleteCommand,
  BENCHMARK_PROGRESS_STAGES,
  executeTerminalCommand,
  formatBenchmarkProgressLines,
  getBootMotd,
  type TerminalLineTone,
  type TerminalOutputLine,
} from '@/lib/terminalCommands';
import { useGameStore } from '@/store/useGameStore';

interface DevRigOSProps {
  onShutdown: () => void;
}

interface TerminalBlock {
  id: number;
  command?: string;
  lines: TerminalOutputLine[];
}

const QUICK_COMMANDS = [
  'neofetch',
  'benchmark',
  'lscpu',
  'free -h',
  'df -h',
  'lspci',
  'help',
  'clear',
];

const LINE_TONE_CLASS: Record<TerminalLineTone, string> = {
  default: 'text-emerald-200/90',
  accent: 'font-semibold text-emerald-300',
  ascii: 'text-emerald-400',
  muted: 'text-emerald-500/80',
  info: 'text-sky-300/95',
  warn: 'text-amber-300',
  error: 'text-rose-400',
};

export function DevRigOS({ onShutdown }: DevRigOSProps) {
  const activeLevel = useGameStore((s) => s.activeMission);
  const installedParts = useGameStore((s) => s.installedParts);

  const levelValidation = useMemo(
    () => (activeLevel ? validateLevel(activeLevel, installedParts) : null),
    [activeLevel, installedParts],
  );
  const isMissionComplete = Boolean(levelValidation?.isComplete);

  const [blocks, setBlocks] = useState<TerminalBlock[]>(() => [
    {
      id: 0,
      lines: getBootMotd(installedParts),
    },
  ]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [draftInput, setDraftInput] = useState('');
  const [isShuttingDown, setIsShuttingDown] = useState(false);
  const [isBenchmarking, setIsBenchmarking] = useState(false);

  const nextIdRef = useRef(1);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const shutdownTimerRef = useRef<number | null>(null);
  const benchmarkTimersRef = useRef<number[]>([]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [blocks]);

  useEffect(() => {
    return () => {
      if (shutdownTimerRef.current !== null) {
        window.clearTimeout(shutdownTimerRef.current);
      }
      for (const timer of benchmarkTimersRef.current) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  const runCommand = useCallback(
    (rawCommand: string) => {
      if (isShuttingDown || isBenchmarking) {
        return;
      }

      const trimmed = rawCommand.trim();
      const result = executeTerminalCommand(rawCommand, installedParts);

      if (trimmed) {
        setHistory((prev) => [...prev, trimmed]);
      }
      setHistoryIndex(-1);
      setDraftInput('');
      setInput('');

      if (result.action === 'clear') {
        setBlocks([]);
        return;
      }

      if (result.action === 'benchmark') {
        const blockId = nextIdRef.current++;
        setIsBenchmarking(true);

        // Start with Stage 0 progress bar immediately
        setBlocks((prev) => [
          ...prev,
          {
            id: blockId,
            command: rawCommand,
            lines: formatBenchmarkProgressLines(BENCHMARK_PROGRESS_STAGES[0]),
          },
        ]);

        benchmarkTimersRef.current = [];
        BENCHMARK_PROGRESS_STAGES.slice(1).forEach((stage, index) => {
          const timer = window.setTimeout(() => {
            setBlocks((prev) =>
              prev.map((block) =>
                block.id === blockId
                  ? { ...block, lines: formatBenchmarkProgressLines(stage) }
                  : block,
              ),
            );
          }, (index + 1) * 260);
          benchmarkTimersRef.current.push(timer);
        });

        const finalTimer = window.setTimeout(() => {
          setBlocks((prev) =>
            prev.map((block) =>
              block.id === blockId ? { ...block, lines: result.lines } : block,
            ),
          );
          setIsBenchmarking(false);
          inputRef.current?.focus();
        }, BENCHMARK_PROGRESS_STAGES.length * 260 + 140);
        benchmarkTimersRef.current.push(finalTimer);
        return;
      }

      const blockId = nextIdRef.current++;
      setBlocks((prev) => [
        ...prev,
        {
          id: blockId,
          command: rawCommand,
          lines: result.lines,
        },
      ]);

      if (result.action === 'shutdown') {
        setIsShuttingDown(true);
        shutdownTimerRef.current = window.setTimeout(() => {
          onShutdown();
        }, 380);
      }
    },
    [installedParts, isShuttingDown, isBenchmarking, onShutdown],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    runCommand(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (history.length === 0) {
        return;
      }
      if (historyIndex === -1) {
        setDraftInput(input);
        const lastIndex = history.length - 1;
        setHistoryIndex(lastIndex);
        setInput(history[lastIndex]);
      } else if (historyIndex > 0) {
        const nextIndex = historyIndex - 1;
        setHistoryIndex(nextIndex);
        setInput(history[nextIndex]);
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (historyIndex === -1) {
        return;
      }
      if (historyIndex < history.length - 1) {
        const nextIndex = historyIndex + 1;
        setHistoryIndex(nextIndex);
        setInput(history[nextIndex]);
      } else {
        setHistoryIndex(-1);
        setInput(draftInput);
      }
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      const completion = autocompleteCommand(input);
      if (completion) {
        setInput(completion);
      }
      return;
    }

    if (event.ctrlKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      setBlocks([]);
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      onShutdown();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="DevRig OS Linux Terminal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 backdrop-blur-sm sm:p-6"
    >
      {/* Retro Linux CRT Terminal Window */}
      <div className="relative flex h-[88vh] max-h-[780px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-700/90 bg-[#040805] shadow-[0_0_90px_rgba(16,185,129,0.2)]">
        {/* Subtle CRT Scanline Overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 opacity-[0.06]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(16,185,129,0.5) 0px, rgba(16,185,129,0.5) 1px, transparent 1px, transparent 3px)',
          }}
        />

        {/* Top OS Chrome */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/70 bg-[#07110A] px-4 py-2.5 font-mono text-xs">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span className="font-semibold tracking-wider text-emerald-300">
              DEVRIG OS v0.2
            </span>
            <span className="hidden text-emerald-600 sm:inline">
              {'// tty1 — devrig@rig-01:~'}
            </span>
            {isMissionComplete && activeLevel && (
              <span className="rounded border border-emerald-400/70 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                ★ Mission Complete!
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => runCommand('shutdown')}
              disabled={isShuttingDown}
              className="cursor-pointer rounded border border-rose-500/40 bg-rose-950/30 px-2.5 py-1 text-[11px] font-medium text-rose-300 transition-colors hover:border-rose-400/70 hover:bg-rose-950/60 hover:text-rose-100 disabled:opacity-50"
            >
              Power Off (exit)
            </button>
          </div>
        </div>

        {/* Quick Command Shortcut Strip */}
        <div className="relative z-20 flex items-center gap-1.5 overflow-x-auto border-b border-emerald-950/90 bg-[#050C07] px-4 py-2 font-mono text-[11px]">
          <span className="shrink-0 text-emerald-600">Commands:</span>
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              disabled={isShuttingDown || isBenchmarking}
              onClick={() => {
                runCommand(cmd);
                inputRef.current?.focus();
              }}
              className="shrink-0 cursor-pointer rounded border border-emerald-900/70 bg-emerald-950/35 px-2 py-0.5 text-emerald-300 transition-colors hover:border-emerald-500/60 hover:bg-emerald-900/40 hover:text-emerald-100 disabled:opacity-50"
            >
              {cmd}
            </button>
          ))}
        </div>

        {/* Interactive Terminal Output & Prompt */}
        <div
          ref={scrollContainerRef}
          onClick={() => inputRef.current?.focus()}
          className="relative z-20 flex-1 cursor-text overflow-y-auto p-4 font-mono text-xs leading-relaxed sm:p-5 sm:text-[13px]"
        >
          <div className="space-y-3">
            {blocks.map((block) => (
              <div key={block.id} className="space-y-0.5">
                {block.command !== undefined && (
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-semibold text-emerald-400">
                      devrig@rig-01:~$
                    </span>
                    <span className="text-zinc-100">{block.command}</span>
                  </div>
                )}
                {block.lines.length > 0 && (
                  <div className="overflow-x-auto">
                    {block.lines.map((line, index) => (
                      <div
                        key={`${block.id}-${index}`}
                        className={`whitespace-pre ${
                          LINE_TONE_CLASS[line.tone ?? 'default']
                        }`}
                      >
                        {line.text || '\u00A0'}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Active Input Prompt */}
          {!isShuttingDown && !isBenchmarking && (
            <form
              onSubmit={handleSubmit}
              className="mt-3 flex items-center gap-2"
            >
              <label
                htmlFor="devrig-os-input"
                className="shrink-0 font-semibold text-emerald-400"
              >
                devrig@rig-01:~$
              </label>
              <input
                ref={inputRef}
                id="devrig-os-input"
                type="text"
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  if (historyIndex !== -1) {
                    setHistoryIndex(-1);
                  }
                }}
                onKeyDown={handleKeyDown}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Type a command (e.g., neofetch, lscpu, help)..."
                className="w-full bg-transparent text-zinc-100 placeholder:text-emerald-800 focus:outline-none"
              />
            </form>
          )}
        </div>

        {/* Bottom Status Bar */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-900/70 bg-[#07110A] px-4 py-2 font-mono text-[11px] text-emerald-600">
          <span>
            [ENTER] Run · [↑/↓] History · [TAB] Autocomplete · [ESC] Return to
            Workbench
          </span>
          <span className="text-emerald-400/90">
            {isShuttingDown
              ? 'POWERING OFF...'
              : isBenchmarking
                ? 'BENCHMARK RUNNING...'
                : 'TTY1 ONLINE'}
          </span>
        </div>
      </div>
    </div>
  );
}
