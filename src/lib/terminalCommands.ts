import { runBenchmark, type BenchmarkResult } from '@/lib/benchmark';
import { calculateTotalWattage } from '@/lib/compatibility';
import type { HardwarePart, PCBuild } from '@/types/hardware';

export type TerminalLineTone =
  | 'default'
  | 'accent'
  | 'muted'
  | 'info'
  | 'warn'
  | 'error'
  | 'ascii';

export interface TerminalOutputLine {
  text: string;
  tone?: TerminalLineTone;
}

export type TerminalAction = 'none' | 'clear' | 'shutdown' | 'benchmark';

export interface TerminalCommandResult {
  lines: TerminalOutputLine[];
  action: TerminalAction;
}

export interface CommandDefinition {
  command: string;
  usage: string;
  description: string;
}

export const AVAILABLE_COMMANDS: readonly CommandDefinition[] = [
  {
    command: 'help',
    usage: 'help',
    description: 'List all available commands with brief descriptions',
  },
  {
    command: 'neofetch',
    usage: 'neofetch',
    description: 'Display DevRig OS ASCII logo and dynamic hardware summary',
  },
  {
    command: 'lscpu',
    usage: 'lscpu',
    description: 'Show installed CPU model, socket, cores, clock speed, and TDP',
  },
  {
    command: 'free',
    usage: 'free -h',
    description: 'Show installed RAM capacity, DDR generation, and usage',
  },
  {
    command: 'df',
    usage: 'df -h',
    description: 'Show installed storage drive, interface, and capacity',
  },
  {
    command: 'lspci',
    usage: 'lspci',
    description: 'List motherboard, GPU/iGPU, and storage controllers on PCI bus',
  },
  {
    command: 'benchmark',
    usage: 'benchmark',
    description: 'Run Gaming, Workstation, Value & Bottleneck analysis',
  },
  {
    command: 'clear',
    usage: 'clear',
    description: 'Clear terminal history output',
  },
  {
    command: 'shutdown',
    usage: 'shutdown | exit',
    description: 'Power off DevRig OS and return to the Workbench',
  },
];

const DEVRIG_ASCII_LOGO: readonly string[] = [
  '  ____             ____  _       ',
  ' |  _ \\  _____   _|  _ \\(_) __ _ ',
  ' | | | |/ _ \\ \\ / / |_) | |/ _` |',
  ' | |_| |  __/\\ V /|  _ <| | (_| |',
  ' |____/ \\___| \\_/ |_| \\_\\_|\\__, |',
  '                           |___/ ',
  '      [ DEVRIG OS v0.2 TTY ]     ',
];

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

function formatStorageSize(gb: number | undefined): string {
  if (!gb || gb <= 0) {
    return '0G';
  }
  if (gb >= 1000) {
    const tb = gb / 1000;
    return Number.isInteger(tb) ? `${tb}T` : `${tb.toFixed(1)}T`;
  }
  return `${gb}G`;
}

function getBuildTotalCost(build: PCBuild): number {
  const parts: Array<HardwarePart | null | undefined> = [
    build.cpu,
    build.cooler,
    build.motherboard,
    build.ram,
    build.gpu,
    build.storage,
    build.psu,
    build.case,
  ];
  return parts.reduce((sum, part) => sum + (part ? part.price : 0), 0);
}

function getGpuSummary(build: PCBuild): string {
  if (build.gpu) {
    const vram = build.gpu.vramGB ? ` (${build.gpu.vramGB}GB VRAM)` : '';
    return `${build.gpu.name}${vram}`;
  }
  if (build.cpu?.hasIntegratedGraphics) {
    return `${build.cpu.brand} Integrated Graphics (via ${build.cpu.name})`;
  }
  return 'None detected';
}

function padRight(text: string, width: number): string {
  return text.length >= width ? text : text + ' '.repeat(width - text.length);
}

function padLeft(text: string, width: number): string {
  return text.length >= width ? text : ' '.repeat(width - text.length) + text;
}

/**
 * Generates the initial Linux login banner shown when DevRig OS boots.
 */
export function getBootMotd(build: PCBuild): TerminalOutputLine[] {
  const cpuName = build.cpu?.name ?? 'Unknown Processor';
  const ramSpec = build.ram
    ? `${build.ram.ramCapacityGB ?? '?'}GB ${build.ram.ramType ?? ''}`.trim()
    : 'Unknown RAM';

  return [
    {
      text: 'DevRig OS 0.2.0 LTS (GNU/Linux 6.12.0-devrig x86_64)',
      tone: 'accent',
    },
    {
      text: `Hardware Verified: ${cpuName} | ${ramSpec}`,
      tone: 'muted',
    },
    { text: '' },
    {
      text: "Welcome to DevRig OS! Type 'neofetch' for a system overview or 'help' to list commands.",
      tone: 'info',
    },
  ];
}

function runHelp(): TerminalCommandResult {
  const lines: TerminalOutputLine[] = [
    { text: 'DevRig OS Mini-Shell — Available Commands:', tone: 'accent' },
    { text: '' },
  ];

  for (const item of AVAILABLE_COMMANDS) {
    lines.push({
      text: `  ${padRight(item.usage, 18)}${item.description}`,
      tone: 'default',
    });
  }

  lines.push({ text: '' });
  lines.push({
    text: 'Tip: Use Up/Down arrow keys for command history and Tab to autocomplete.',
    tone: 'muted',
  });

  return { lines, action: 'none' };
}

function runNeofetch(build: PCBuild): TerminalCommandResult {
  const totalTdp = calculateTotalWattage(build);
  const totalCost = getBuildTotalCost(build);

  const cpuInfo = build.cpu
    ? `${build.cpu.name}${
        build.cpu.cores && build.cpu.clockSpeedGHz
          ? ` (${build.cpu.cores}C @ ${build.cpu.clockSpeedGHz} GHz)`
          : ''
      }`
    : 'Not installed';

  const gpuInfo = getGpuSummary(build);

  const ramInfo = build.ram
    ? `${build.ram.ramCapacityGB ?? '?'} GiB ${build.ram.ramType ?? 'DDR'}${
        build.ram.ramSpeedMHz ? `-${build.ram.ramSpeedMHz}` : ''
      } (${build.ram.brand})`
    : 'Not installed';

  const storageInfo = build.storage
    ? `${formatStorageSize(build.storage.storageCapacityGB)} ${
        build.storage.storageInterface ?? 'SSD'
      } (${build.storage.name})`
    : 'Not installed';

  const psuInfo = build.psu
    ? `${build.psu.wattage ?? 0}W ${build.psu.efficiencyRating ?? ''} (${totalTdp}W est. TDP)`.trim()
    : 'Not installed';

  const hostInfo = build.case
    ? `${build.case.name}`
    : build.motherboard?.name ?? 'DevRig Bench';

  const coolerInfo = build.cooler
    ? `${build.cooler.name} (up to ${build.cooler.maxTdpSupport ?? '?'}W TDP)`
    : 'Not installed';

  const infoLines: string[] = [
    'devrig@rig-01',
    '---------------------------------------',
    `OS:         DevRig OS 0.2.0 x86_64`,
    `Host:       ${hostInfo}`,
    `Kernel:     6.12.0-devrig`,
    `CPU:        ${cpuInfo}`,
    `Cooler:     ${coolerInfo}`,
    `GPU:        ${gpuInfo}`,
    `Memory:     ${ramInfo}`,
    `Storage:    ${storageInfo}`,
    `PSU:        ${psuInfo}`,
    `Total Cost: ${formatCurrency(totalCost)} / $1,000`,
  ];

  const rowCount = Math.max(DEVRIG_ASCII_LOGO.length, infoLines.length);
  const logoWidth = DEVRIG_ASCII_LOGO[0].length;
  const blankLogo = ' '.repeat(logoWidth);

  const lines: TerminalOutputLine[] = [];
  for (let i = 0; i < rowCount; i += 1) {
    const logoPart = DEVRIG_ASCII_LOGO[i] ?? blankLogo;
    const infoPart = infoLines[i] ?? '';
    const tone: TerminalLineTone =
      i === 0 ? 'accent' : i < DEVRIG_ASCII_LOGO.length ? 'ascii' : 'default';
    lines.push({
      text: `${logoPart}   ${infoPart}`,
      tone,
    });
  }

  return { lines, action: 'none' };
}

function runLscpu(build: PCBuild): TerminalCommandResult {
  const cpu = build.cpu;
  if (!cpu) {
    return {
      lines: [{ text: 'lscpu: no processor detected in socket', tone: 'error' }],
      action: 'none',
    };
  }

  const rows: Array<[string, string]> = [
    ['Architecture:', 'x86_64'],
    ['CPU op-mode(s):', '32-bit, 64-bit'],
    ['Vendor ID:', cpu.brand],
    ['Model name:', cpu.name],
    ['Socket:', cpu.socket ?? 'Unknown'],
    ['CPU(s) / Cores:', cpu.cores ? String(cpu.cores) : 'N/A'],
    [
      'Base clock:',
      cpu.clockSpeedGHz ? `${cpu.clockSpeedGHz.toFixed(1)} GHz` : 'N/A',
    ],
    [
      'Integrated GPU:',
      cpu.hasIntegratedGraphics
        ? 'Present (iGPU enabled)'
        : 'Absent (dedicated GPU required)',
    ],
    ['TDP rating:', `${cpu.tdp} W`],
  ];

  const lines: TerminalOutputLine[] = rows.map(([label, value], index) => ({
    text: `${padRight(label, 22)}${value}`,
    tone: index === 3 ? 'accent' : 'default',
  }));

  return { lines, action: 'none' };
}

function runFree(build: PCBuild): TerminalCommandResult {
  const ram = build.ram;
  if (!ram) {
    return {
      lines: [{ text: 'free: no system memory modules detected', tone: 'error' }],
      action: 'none',
    };
  }

  const totalGb = ram.ramCapacityGB ?? 16;
  const usedGb = Number(Math.min(totalGb * 0.25, 1.2).toFixed(1));
  const cacheGb = Number(Math.min(totalGb * 0.15, 1.4).toFixed(1));
  const freeGb = Math.max(0, Number((totalGb - usedGb - cacheGb).toFixed(1)));
  const availGb = Math.max(0, Number((totalGb - usedGb - 0.2).toFixed(1)));
  const swapGb = Math.min(8, Math.max(2, Math.round(totalGb / 4)));

  const header =
    padRight('', 14) +
    padLeft('total', 10) +
    padLeft('used', 10) +
    padLeft('free', 10) +
    padLeft('shared', 10) +
    padLeft('buff/cache', 12) +
    padLeft('available', 11);

  const memRow =
    padRight('Mem:', 14) +
    padLeft(`${totalGb}Gi`, 10) +
    padLeft(`${usedGb}Gi`, 10) +
    padLeft(`${freeGb}Gi`, 10) +
    padLeft('128Mi', 10) +
    padLeft(`${cacheGb}Gi`, 12) +
    padLeft(`${availGb}Gi`, 11);

  const swapRow =
    padRight('Swap:', 14) +
    padLeft(`${swapGb}.0Gi`, 10) +
    padLeft('0B', 10) +
    padLeft(`${swapGb}.0Gi`, 10) +
    padLeft('', 10) +
    padLeft('', 12) +
    padLeft('', 11);

  return {
    lines: [
      { text: header, tone: 'accent' },
      { text: memRow, tone: 'default' },
      { text: swapRow, tone: 'default' },
      { text: '' },
      {
        text: `Installed DIMM: ${ram.name} | Standard: ${ram.ramType ?? 'DDR'} | Speed: ${
          ram.ramSpeedMHz ? `${ram.ramSpeedMHz} MHz` : 'N/A'
        } | Power: ${ram.tdp}W`,
        tone: 'info',
      },
    ],
    action: 'none',
  };
}

function runDf(build: PCBuild): TerminalCommandResult {
  const storage = build.storage;
  if (!storage) {
    return {
      lines: [
        { text: 'df: no mounted storage filesystems detected', tone: 'error' },
      ],
      action: 'none',
    };
  }

  const rawGb = storage.storageCapacityGB ?? 500;
  // Account for realistic base-2 GiB / filesystem overhead (~93% usable)
  const usableGb = Math.max(32, Math.round(rawGb * 0.93));
  const usedGb = 18;
  const availGb = Math.max(0, usableGb - usedGb);
  const usePct = Math.max(1, Math.round((usedGb / usableGb) * 100));

  const isNvme = storage.storageInterface === 'NVMe M.2';
  const rootDev = isNvme ? '/dev/nvme0n1p2' : '/dev/sda2';
  const bootDev = isNvme ? '/dev/nvme0n1p1' : '/dev/sda1';

  const ramGb = build.ram?.ramCapacityGB ?? 16;
  const tmpfsGb = Number((ramGb / 2).toFixed(1));

  const formatRow = (
    fs: string,
    size: string,
    used: string,
    avail: string,
    pct: string,
    mount: string,
  ) =>
    `${padRight(fs, 16)}${padLeft(size, 7)}${padLeft(used, 7)}${padLeft(
      avail,
      7,
    )}${padLeft(pct, 6)}  ${mount}`;

  return {
    lines: [
      {
        text: formatRow(
          'Filesystem',
          'Size',
          'Used',
          'Avail',
          'Use%',
          'Mounted on',
        ),
        tone: 'accent',
      },
      {
        text: formatRow(
          rootDev,
          `${usableGb}G`,
          `${usedGb}G`,
          `${availGb}G`,
          `${usePct}%`,
          '/',
        ),
        tone: 'default',
      },
      {
        text: formatRow(bootDev, '512M', '42M', '470M', '9%', '/boot/efi'),
        tone: 'default',
      },
      {
        text: formatRow(
          'tmpfs',
          `${tmpfsGb}G`,
          '0',
          `${tmpfsGb}G`,
          '0%',
          '/dev/shm',
        ),
        tone: 'muted',
      },
      { text: '' },
      {
        text: `Block Device: ${storage.name} (${storage.storageInterface ?? 'SSD'}, ${formatStorageSize(
          rawGb,
        )} raw capacity)`,
        tone: 'info',
      },
    ],
    action: 'none',
  };
}

function runLspci(build: PCBuild): TerminalCommandResult {
  const lines: TerminalOutputLine[] = [];

  if (build.motherboard) {
    const mobo = build.motherboard;
    const chipsetTag = mobo.chipset ? `${mobo.chipset} Chipset` : 'Mainboard';
    lines.push({
      text: `00:00.0 Host bridge: ${mobo.brand} ${chipsetTag} — ${mobo.name} [${mobo.socket ?? 'Socket'}, ${mobo.ramType ?? 'DDR'}, ${mobo.formFactor ?? 'ATX'}]`,
      tone: 'default',
    });
    lines.push({
      text: `00:14.0 ISA/PCI bridge: ${mobo.brand} ${chipsetTag} Platform Controller Hub`,
      tone: 'muted',
    });
  } else {
    lines.push({
      text: '00:00.0 Host bridge: [No Motherboard Detected]',
      tone: 'warn',
    });
  }

  if (build.cpu?.hasIntegratedGraphics) {
    lines.push({
      text: `00:02.0 Display controller: ${build.cpu.brand} Integrated Graphics (${build.cpu.name} iGPU)`,
      tone: build.gpu ? 'muted' : 'accent',
    });
  }

  if (build.gpu) {
    const vramTag = build.gpu.vramGB ? `${build.gpu.vramGB}GB VRAM` : 'PCIe x16';
    lines.push({
      text: `01:00.0 VGA compatible controller: ${build.gpu.name} [${vramTag}, ${build.gpu.tdp}W TDP]`,
      tone: 'accent',
    });
  } else if (!build.cpu?.hasIntegratedGraphics) {
    lines.push({
      text: '01:00.0 VGA compatible controller: [None Detected]',
      tone: 'error',
    });
  }

  if (build.storage) {
    const cap = formatStorageSize(build.storage.storageCapacityGB);
    if (build.storage.storageInterface === 'NVMe M.2') {
      lines.push({
        text: `02:00.0 Non-Volatile memory controller: ${build.storage.brand} NVMe M.2 Controller — ${build.storage.name} (${cap})`,
        tone: 'info',
      });
    } else {
      lines.push({
        text: `00:17.0 SATA controller: AHCI SATA III Controller — ${build.storage.name} (${cap})`,
        tone: 'info',
      });
    }
  } else {
    lines.push({
      text: '02:00.0 Mass storage controller: [No Drive Detected]',
      tone: 'warn',
    });
  }

  if (build.psu) {
    lines.push({
      text: `00:1f.4 SMBus telemetry: ${build.psu.name} (${build.psu.wattage ?? 0}W ${build.psu.efficiencyRating ?? ''})`.trim(),
      tone: 'muted',
    });
  }

  return { lines, action: 'none' };
}

function formatAsciiBar(score: number, width = 20): string {
  const filled = Math.round((Math.max(0, Math.min(100, score)) / 100) * width);
  return `[${'█'.repeat(filled)}${'░'.repeat(width - filled)}]`;
}

export interface BenchmarkProgressStage {
  percent: number;
  label: string;
}

export const BENCHMARK_PROGRESS_STAGES: readonly BenchmarkProgressStage[] = [
  { percent: 20, label: 'Measuring CPU single & multi-thread compile IPC...' },
  { percent: 45, label: 'Stress-testing GPU / display shader pipeline...' },
  { percent: 70, label: 'Probing RAM bandwidth & latency...' },
  { percent: 90, label: 'Benchmarking NVMe/SATA storage I/O throughput...' },
];

export function formatBenchmarkProgressLines(
  stage: BenchmarkProgressStage,
): TerminalOutputLine[] {
  return [
    { text: 'DevRig Bench v0.2 — Hardware Performance & Bottleneck Suite', tone: 'accent' },
    {
      text: `${formatAsciiBar(stage.percent)} ${padLeft(`${stage.percent}%`, 4)}  ${stage.label}`,
      tone: 'info',
    },
  ];
}

/**
 * Formats a pure BenchmarkResult into color-coded terminal output lines.
 */
export function formatBenchmarkTerminalLines(
  result: BenchmarkResult,
): TerminalOutputLine[] {
  const lines: TerminalOutputLine[] = [
    {
      text: 'DevRig Bench v0.2 — Hardware Performance & Bottleneck Suite',
      tone: 'accent',
    },
    {
      text: `${formatAsciiBar(100)} 100%  BENCHMARK COMPLETE`,
      tone: 'accent',
    },
    { text: '' },
    {
      text: `  ${padRight('Gaming Score:', 24)}${formatAsciiBar(result.gamingScore)} ${padLeft(`${result.gamingScore}`, 3)}/100  (Tier ${result.gamingTier})`,
      tone: result.gamingScore >= 72 ? 'accent' : result.gamingScore >= 50 ? 'default' : 'warn',
    },
    {
      text: `  ${padRight('Workstation / Compile:', 24)}${formatAsciiBar(result.workstationScore)} ${padLeft(`${result.workstationScore}`, 3)}/100  (Tier ${result.workstationTier})`,
      tone: result.workstationScore >= 72 ? 'accent' : 'default',
    },
    {
      text: `  ${padRight('Price-to-Performance:', 24)}${formatAsciiBar(result.valueScore)} ${padLeft(`${result.valueScore}`, 3)}/100  (Tier ${result.valueTier})  [${formatCurrency(result.totalCost)}]`,
      tone: 'info',
    },
    { text: '' },
    {
      text: `  Subsystems -> CPU: ${result.components.cpu}/100 | GPU: ${result.components.gpu}/100 | RAM: ${result.components.ram}/100 | Storage: ${result.components.storage}/100`,
      tone: 'muted',
    },
    { text: '' },
    { text: 'Bottleneck Analysis:', tone: 'accent' },
  ];

  if (result.bottlenecks.length === 0) {
    lines.push({
      text: '  [OK] Balanced Build — CPU, GPU, RAM, and Storage tiers are well matched.',
      tone: 'accent',
    });
  } else {
    for (const finding of result.bottlenecks) {
      const severityTag = finding.severity.toUpperCase();
      const tone: TerminalLineTone =
        finding.severity === 'high'
          ? 'error'
          : finding.severity === 'moderate'
            ? 'warn'
            : 'info';
      lines.push({
        text: `  [${severityTag}] ${finding.title}`,
        tone,
      });
      lines.push({
        text: `    Why: ${finding.explanation}`,
        tone: 'default',
      });
      lines.push({
        text: `    Tip: ${finding.recommendation}`,
        tone: 'muted',
      });
    }
  }

  return lines;
}

/**
 * Pure command parser and executor for the DevRig OS Mini Linux Terminal.
 */
export function executeTerminalCommand(
  rawInput: string,
  build: PCBuild,
): TerminalCommandResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { lines: [], action: 'none' };
  }

  const tokens = trimmed.split(/\s+/);
  const cmd = tokens[0].toLowerCase();
  const args = tokens.slice(1).map((arg) => arg.toLowerCase());

  switch (cmd) {
    case 'help':
    case '?':
      return runHelp();

    case 'neofetch':
      return runNeofetch(build);

    case 'lscpu':
      return runLscpu(build);

    case 'free':
      if (args.length === 0 || args.includes('-h') || args.includes('--human')) {
        return runFree(build);
      }
      return {
        lines: [
          {
            text: `free: unsupported option '${args.join(' ')}' (try 'free -h')`,
            tone: 'warn',
          },
        ],
        action: 'none',
      };

    case 'df':
      if (args.length === 0 || args.includes('-h') || args.includes('--human')) {
        return runDf(build);
      }
      return {
        lines: [
          {
            text: `df: unsupported option '${args.join(' ')}' (try 'df -h')`,
            tone: 'warn',
          },
        ],
        action: 'none',
      };

    case 'lspci':
      return runLspci(build);

    case 'benchmark':
    case 'bench':
      return {
        lines: formatBenchmarkTerminalLines(runBenchmark(build)),
        action: 'benchmark',
      };

    case 'clear':
      return { lines: [], action: 'clear' };

    case 'shutdown':
    case 'exit':
    case 'poweroff':
      return {
        lines: [
          {
            text: 'Broadcast message from devrig@rig-01 (tty1): System is powering off NOW...',
            tone: 'warn',
          },
        ],
        action: 'shutdown',
      };

    default:
      return {
        lines: [
          {
            text: `devrig-sh: command not found: ${tokens[0]}`,
            tone: 'error',
          },
          {
            text: "Type 'help' to see all supported DevRig OS commands.",
            tone: 'muted',
          },
        ],
        action: 'none',
      };
  }
}

/**
 * Returns the autocomplete suggestion for a partial command input, if unique.
 */
export function autocompleteCommand(partial: string): string | null {
  const trimmed = partial.trim().toLowerCase();
  if (!trimmed) {
    return null;
  }

  const candidates = [
    'help',
    'neofetch',
    'lscpu',
    'free -h',
    'df -h',
    'lspci',
    'benchmark',
    'clear',
    'shutdown',
    'exit',
  ];

  const matches = candidates.filter((candidate) =>
    candidate.startsWith(trimmed),
  );
  return matches.length === 1 ? matches[0] : null;
}
