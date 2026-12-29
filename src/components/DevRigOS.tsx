'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ExternalTerminalCommand } from '@/components/terminal/XTermConsole';
import { validateBuild } from '@/lib/compatibility';
import { validateLevel } from '@/lib/levelValidator';
import { playBiosBeep } from '@/lib/sound';
import {
  executeTerminalCommand,
  getBootMotd,
  type TerminalCommandResult,
  type TerminalNetworkContext,
} from '@/lib/terminalCommands';
import { useGameStore } from '@/store/useGameStore';
import { useNetworkStore } from '@/store/useNetworkStore';

const XTermConsole = dynamic(
  () =>
    import('@/components/terminal/XTermConsole').then((m) => m.XTermConsole),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#0b1117] font-mono text-xs text-slate-400">
        Initializing XTerm.js PTY session...
      </div>
    ),
  },
);

interface DevRigOSProps {
  onShutdown: () => void;
}

const QUICK_COMMANDS = [
  'neofetch',
  'benchmark',
  'ip addr',
  'ip route',
  'ping 8.8.8.8',
  'traceroute 8.8.8.8',
  'arp -a',
  'lscpu',
  'help',
  'clear',
];

export function DevRigOS({ onShutdown }: DevRigOSProps) {
  const activeLevel = useGameStore((s) => s.activeMission);
  const installedParts = useGameStore((s) => s.installedParts);

  const levelValidation = useMemo(
    () => (activeLevel ? validateLevel(activeLevel, installedParts) : null),
    [activeLevel, installedParts],
  );
  const isMissionComplete = Boolean(levelValidation?.isComplete);

  const [externalCommand, setExternalCommand] =
    useState<ExternalTerminalCommand | null>(null);
  const [statusLabel, setStatusLabel] = useState('TTY1 ONLINE');
  const commandSeqRef = useRef(1);

  const buildNetworkContext = useCallback((): TerminalNetworkContext => {
    const net = useNetworkStore.getState();
    return {
      topology: {
        devices: net.devices,
        links: net.links,
        pcHardwareReady: validateBuild(installedParts).isBootable,
      },
      sourceDeviceId: 'pc-01',
      pingRunner: (sourceId, targetIp) =>
        useNetworkStore.getState().runPing(sourceId, targetIp),
    };
  }, [installedParts]);

  const welcomeLines = useMemo(
    () => getBootMotd(installedParts, buildNetworkContext()),
    // Compute initial login MOTD once for the current hardware build
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [installedParts],
  );

  const handleCommand = useCallback(
    (rawInput: string): TerminalCommandResult => {
      const result = executeTerminalCommand(
        rawInput,
        installedParts,
        buildNetworkContext(),
      );
      if (result.action === 'benchmark') {
        setStatusLabel('BENCHMARK RUNNING...');
      } else if (result.action === 'shutdown') {
        setStatusLabel('POWERING OFF...');
      }
      return result;
    },
    [installedParts, buildNetworkContext],
  );

  const handleCommandExecuted = useCallback(
    (_command: string, result: TerminalCommandResult) => {
      if (result.pingResult) {
        playBiosBeep(result.pingResult.success);
      }
      if (result.action !== 'shutdown') {
        setStatusLabel('TTY1 ONLINE');
      }
    },
    [],
  );

  const triggerQuickCommand = useCallback((cmd: string) => {
    setExternalCommand({
      id: commandSeqRef.current++,
      text: cmd,
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onShutdown();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onShutdown]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="DevRig OS Linux Terminal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-6"
    >
      {/* Matte Studio XTerm.js Terminal Window */}
      <div className="relative flex h-[88vh] max-h-[780px] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0b1117] shadow-[0_24px_80px_rgba(0,0,0,0.85),0_0_60px_rgba(16,185,129,0.14)]">
        {/* Top OS Chrome */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0f1722] px-4 py-2.5 font-mono text-xs">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span className="font-semibold tracking-wider text-emerald-300">
              DEVRIG OS v0.4
            </span>
            <span className="hidden text-slate-400 sm:inline">
              {'// xterm-256color — devrig@pc-01:~'}
            </span>
            {isMissionComplete && activeLevel && (
              <span className="rounded-md border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-emerald-200 uppercase">
                ★ Mission Complete!
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => triggerQuickCommand('shutdown')}
              className="cursor-pointer rounded-lg border border-rose-500/40 bg-rose-500/12 px-2.5 py-1 text-[11px] font-medium text-rose-300 transition-colors hover:border-rose-400/70 hover:bg-rose-500/20 hover:text-rose-100"
            >
              Power Off (exit)
            </button>
          </div>
        </div>

        {/* Quick Command Shortcut Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 bg-[#0d141d] px-4 py-2 font-mono text-[11px]">
          <span className="shrink-0 text-slate-500">Quick Run:</span>
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => triggerQuickCommand(cmd)}
              className="shrink-0 cursor-pointer rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-emerald-300 transition-colors hover:border-emerald-500/55 hover:bg-emerald-500/15 hover:text-emerald-100"
            >
              {cmd}
            </button>
          ))}
        </div>

        {/* Live XTerm.js PTY Viewport */}
        <div className="min-h-0 flex-1">
          <XTermConsole
            welcomeLines={welcomeLines}
            prompt="devrig@pc-01:~$ "
            onCommand={handleCommand}
            onCommandExecuted={handleCommandExecuted}
            onShutdown={onShutdown}
            externalCommand={externalCommand}
            heightClass="h-full"
          />
        </div>

        {/* Bottom Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 bg-[#0f1722] px-4 py-2 font-mono text-[11px] text-slate-400">
          <span>
            [ENTER] Run · [↑/↓] History · [TAB] Autocomplete · [Ctrl+C] Cancel ·
            [Ctrl+L] Clear · [ESC] Close
          </span>
          <span className="text-emerald-400/95">{statusLabel}</span>
        </div>
      </div>
    </div>
  );
}
