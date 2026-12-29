'use client';

import '@xterm/xterm/css/xterm.css';

import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { useEffect, useRef } from 'react';
import {
  autocompleteCommand,
  BENCHMARK_PROGRESS_STAGES,
  formatBenchmarkProgressLines,
  formatLineToAnsi,
  type TerminalCommandResult,
  type TerminalOutputLine,
} from '@/lib/terminalCommands';

export interface ExternalTerminalCommand {
  id: number;
  text: string;
}

export interface XTermConsoleProps {
  /** Optional raw/ANSI lines printed before welcomeLines on initial mount. */
  initialBanner?: string[];
  /** Structured DevRig terminal lines printed on initial mount. */
  welcomeLines?: TerminalOutputLine[];
  /** Shell prompt string (e.g. "devrig@pc-01:~$ "). */
  prompt?: string;
  /** Pure command executor called whenever the user submits a line. */
  onCommand: (input: string) => TerminalCommandResult;
  /** Called when a command returns action === 'shutdown'. */
  onShutdown?: () => void;
  /** Optional hook called after each command finishes (e.g. for SFX). */
  onCommandExecuted?: (command: string, result: TerminalCommandResult) => void;
  /** Trigger an external command programmatically (e.g. quick preset chips). */
  externalCommand?: ExternalTerminalCommand | null;
  /** Tailwind height utility class for the terminal wrapper. */
  heightClass?: string;
  /** Auto-focus terminal on mount (defaults to true). */
  autoFocus?: boolean;
}

const ANSI_PROMPT_PREFIX = '\x1b[1;38;2;16;185;129m'; // Emerald #10b981 bold
const ANSI_RESET = '\x1b[0m';

/**
 * Word-wraps long terminal output lines to the fitted column width so words and
 * IPv4 addresses (e.g. 192.168.1.1) never split awkwardly across lines.
 */
function wrapLineForTerminal(
  line: TerminalOutputLine,
  maxCols: number,
): TerminalOutputLine[] {
  const text = line.text;
  if (!text || line.tone === 'ascii' || maxCols < 24 || text.length <= maxCols) {
    return [line];
  }

  // Preserve leading indentation (capped to keep narrow terminals readable)
  const leadingMatch = text.match(/^(\s+)/);
  const indent = leadingMatch ? leadingMatch[1].slice(0, 6) : '';
  const body = text.slice(indent.length);
  const words = body.split(/(\s+)/).filter((part) => part.length > 0);

  const wrapped: string[] = [];
  let current = indent;

  for (const token of words) {
    const isWhitespace = /^\s+$/.test(token);
    if (isWhitespace) {
      if (current.length > indent.length && current.length + token.length <= maxCols) {
        current += token;
      }
      continue;
    }

    if (current.length === indent.length) {
      current += token;
    } else if (current.length + token.length <= maxCols) {
      current += token;
    } else {
      wrapped.push(current.trimEnd());
      current = `${indent}${token}`;
    }
  }

  if (current.trimEnd().length > 0 || wrapped.length === 0) {
    wrapped.push(current.trimEnd());
  }

  return wrapped.map((chunk) => ({ text: chunk, tone: line.tone }));
}

interface ConsoleController {
  runExternal: (rawCmd: string) => void;
  focus: () => void;
}

export function XTermConsole({
  initialBanner,
  welcomeLines,
  prompt = 'devrig@pc-01:~$ ',
  onCommand,
  onShutdown,
  onCommandExecuted,
  externalCommand = null,
  heightClass = 'h-full',
  autoFocus = true,
}: XTermConsoleProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ConsoleController | null>(null);
  const lastExternalIdRef = useRef<number | null>(null);

  // Store latest callbacks/props in refs so Terminal does not remount on parent re-renders
  const onCommandRef = useRef(onCommand);
  const onShutdownRef = useRef(onShutdown);
  const onCommandExecutedRef = useRef(onCommandExecuted);
  const promptRef = useRef(prompt);
  const initialBannerRef = useRef(initialBanner);
  const welcomeLinesRef = useRef(welcomeLines);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    onShutdownRef.current = onShutdown;
  }, [onShutdown]);

  useEffect(() => {
    onCommandExecutedRef.current = onCommandExecuted;
  }, [onCommandExecuted]);

  useEffect(() => {
    promptRef.current = prompt;
  }, [prompt]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    const timers: number[] = [];

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      convertEol: true,
      scrollback: 1000,
      fontFamily:
        "var(--font-jetbrains-mono), 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      fontSize: 12.5,
      lineHeight: 1.35,
      letterSpacing: 0,
      theme: {
        background: '#0b1117',
        foreground: '#e2e8f0',
        cursor: '#10b981',
        cursorAccent: '#0b1117',
        selectionBackground: 'rgba(16, 185, 129, 0.28)',
        black: '#0f172a',
        red: '#ef4444',
        green: '#10b981',
        yellow: '#f59e0b',
        blue: '#38bdf8',
        magenta: '#a78bfa',
        cyan: '#22d3ee',
        white: '#e2e8f0',
        brightBlack: '#64748b',
        brightRed: '#f87171',
        brightGreen: '#34d399',
        brightYellow: '#fbbf24',
        brightBlue: '#7dd3fc',
        brightMagenta: '#c4b5fd',
        brightCyan: '#67e8f9',
        brightWhite: '#f8fafc',
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(container);

    const safeFit = () => {
      if (disposed) return;
      if (container.clientWidth === 0 || container.clientHeight === 0) return;
      try {
        fitAddon.fit();
      } catch {
        // Ignore fit attempts during layout transitions or teardown
      }
    };

    // Fit immediately, then again on next animation frame + short deferred tick
    // so font metrics and modal animations settle cleanly before/after banner output.
    safeFit();

    const rafId = window.requestAnimationFrame(() => {
      safeFit();
      if (autoFocus && !disposed) {
        try {
          term.focus();
        } catch {
          // Ignore focus failures if detached
        }
      }
    });
    const deferredFitTimer = window.setTimeout(() => {
      safeFit();
    }, 90);
    timers.push(deferredFitTimer);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        safeFit();
      });
      resizeObserver.observe(container);
    }

    // Shell state kept outside React to avoid re-renders on every keystroke
    let buffer = '';
    const history: string[] = [];
    let historyIndex = -1;
    let draft = '';
    let isBusy = false;
    let isShuttingDown = false;

    const writePrompt = () => {
      if (disposed) return;
      term.write(`${ANSI_PROMPT_PREFIX}${promptRef.current}${ANSI_RESET}`);
    };

    const replaceInputLine = (nextValue: string) => {
      if (disposed) return;
      buffer = nextValue;
      term.write(
        `\r\x1b[2K${ANSI_PROMPT_PREFIX}${promptRef.current}${ANSI_RESET}${buffer}`,
      );
    };

    const writeOutputLines = (lines: TerminalOutputLine[]) => {
      if (disposed) return;
      const maxCols = Math.max(40, (term.cols || 80) - 1);
      for (const line of lines) {
        const wrappedLines = wrapLineForTerminal(line, maxCols);
        for (const chunk of wrappedLines) {
          term.writeln(formatLineToAnsi(chunk));
        }
      }
    };

    const executeLine = (rawCommand: string) => {
      if (disposed || isBusy || isShuttingDown) return;

      const trimmed = rawCommand.trim();
      if (trimmed) {
        if (history[history.length - 1] !== trimmed) {
          history.push(trimmed);
        }
      }
      historyIndex = -1;
      draft = '';
      buffer = '';

      const result = onCommandRef.current(rawCommand);

      if (result.action === 'clear') {
        term.clear();
        onCommandExecutedRef.current?.(rawCommand, result);
        writePrompt();
        return;
      }

      if (result.action === 'benchmark') {
        isBusy = true;
        const firstStage = formatBenchmarkProgressLines(
          BENCHMARK_PROGRESS_STAGES[0],
        );
        term.write(`\r\x1b[2K${formatLineToAnsi(firstStage[1])}`);

        BENCHMARK_PROGRESS_STAGES.slice(1).forEach((stage, index) => {
          const timer = window.setTimeout(() => {
            if (disposed) return;
            const stageLines = formatBenchmarkProgressLines(stage);
            term.write(`\r\x1b[2K${formatLineToAnsi(stageLines[1])}`);
          }, (index + 1) * 240);
          timers.push(timer);
        });

        const finalTimer = window.setTimeout(() => {
          if (disposed) return;
          term.write('\r\x1b[2K');
          writeOutputLines(result.lines);
          isBusy = false;
          onCommandExecutedRef.current?.(rawCommand, result);
          writePrompt();
          term.scrollToBottom();
        }, BENCHMARK_PROGRESS_STAGES.length * 240 + 140);
        timers.push(finalTimer);
        return;
      }

      writeOutputLines(result.lines);
      onCommandExecutedRef.current?.(rawCommand, result);

      if (result.action === 'shutdown') {
        isShuttingDown = true;
        const shutdownTimer = window.setTimeout(() => {
          if (!disposed) {
            onShutdownRef.current?.();
          }
        }, 360);
        timers.push(shutdownTimer);
        return;
      }

      writePrompt();
      term.scrollToBottom();
    };

    // Initial banner & MOTD
    if (initialBannerRef.current?.length) {
      for (const line of initialBannerRef.current) {
        term.writeln(line);
      }
    }
    if (welcomeLinesRef.current?.length) {
      writeOutputLines(welcomeLinesRef.current);
    }
    writePrompt();

    const dataDisposable = term.onData((data) => {
      if (disposed || isBusy || isShuttingDown) return;

      // Up Arrow — previous command in history
      if (data === '\x1b[A') {
        if (history.length === 0) return;
        if (historyIndex === -1) {
          draft = buffer;
          historyIndex = history.length - 1;
        } else if (historyIndex > 0) {
          historyIndex -= 1;
        }
        replaceInputLine(history[historyIndex]);
        return;
      }

      // Down Arrow — next command in history or back to unsent draft
      if (data === '\x1b[B') {
        if (historyIndex === -1) return;
        if (historyIndex < history.length - 1) {
          historyIndex += 1;
          replaceInputLine(history[historyIndex]);
        } else {
          historyIndex = -1;
          replaceInputLine(draft);
        }
        return;
      }

      // Ignore Left/Right and other ANSI escape sequences for clean single-line editing
      if (data.startsWith('\x1b')) {
        return;
      }

      // Enter
      if (data === '\r' || data === '\n') {
        term.write('\r\n');
        executeLine(buffer);
        return;
      }

      // Ctrl+C — cancel current input line
      if (data === '\x03') {
        term.write('^C\r\n');
        buffer = '';
        historyIndex = -1;
        draft = '';
        writePrompt();
        return;
      }

      // Ctrl+L — clear screen while preserving current typed buffer
      if (data === '\x0c') {
        term.clear();
        term.write(
          `${ANSI_PROMPT_PREFIX}${promptRef.current}${ANSI_RESET}${buffer}`,
        );
        return;
      }

      // Tab — autocomplete unique command
      if (data === '\t') {
        const completion = autocompleteCommand(buffer);
        if (completion) {
          replaceInputLine(completion);
        }
        return;
      }

      // Backspace / Delete
      if (data === '\x7f' || data === '\b') {
        if (buffer.length > 0) {
          buffer = buffer.slice(0, -1);
          term.write('\b \b');
        }
        return;
      }

      // Printable text (including pasted strings)
      const cleaned = data.replace(/[\x00-\x1f\x7f]/g, '');
      if (cleaned) {
        buffer += cleaned;
        historyIndex = -1;
        term.write(cleaned);
      }
    });

    controllerRef.current = {
      runExternal: (rawCmd: string) => {
        if (disposed || isBusy || isShuttingDown) return;
        replaceInputLine(rawCmd);
        term.write('\r\n');
        executeLine(rawCmd);
        try {
          term.focus();
        } catch {
          // Ignore focus errors
        }
      },
      focus: () => {
        if (disposed) return;
        try {
          term.focus();
        } catch {
          // Ignore focus errors
        }
      },
    };

    return () => {
      disposed = true;
      controllerRef.current = null;
      window.cancelAnimationFrame(rafId);
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
      try {
        resizeObserver?.disconnect();
      } catch {
        // Ignore observer disconnect errors
      }
      try {
        dataDisposable.dispose();
      } catch {
        // Ignore disposable errors
      }
      try {
        term.dispose();
      } catch {
        // Ignore teardown errors under Strict Mode double-mount
      }
    };
  }, [autoFocus]);

  // Execute external quick-command/preset triggers inside the active XTerm session
  useEffect(() => {
    if (!externalCommand) return;
    if (lastExternalIdRef.current === externalCommand.id) return;
    lastExternalIdRef.current = externalCommand.id;
    controllerRef.current?.runExternal(externalCommand.text);
  }, [externalCommand]);

  return (
    <div
      onClick={() => controllerRef.current?.focus()}
      onKeyDown={(event) => {
        // Keep typing isolated inside XTerm while letting Escape bubble to close modals
        if (event.key !== 'Escape') {
          event.stopPropagation();
        }
      }}
      className={`devrig-xterm-shell relative w-full overflow-hidden bg-[#0b1117] px-3 py-2.5 ${heightClass}`}
    >
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
