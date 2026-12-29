import {
  cidrFromMask,
  getBroadcastAddress,
  getNetworkAddress,
  isValidIp,
  isValidSubnetMask,
} from '@/engine/network/ipv4';
import {
  getBroadcastDomainPeers,
  getLinksForDevice,
  simulatePing,
} from '@/engine/network/simulator';
import type {
  NetworkDeviceId,
  NetworkTopology,
  PingResult,
} from '@/engine/network/types';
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
  pingResult?: PingResult;
}

export interface TerminalNetworkContext {
  topology: NetworkTopology;
  sourceDeviceId?: NetworkDeviceId;
  /** Optional runner (e.g. Zustand store's runPing) that invokes simulatePing & records traces. */
  pingRunner?: (sourceId: NetworkDeviceId, targetIp: string) => PingResult;
}

export interface CommandDefinition {
  command: string;
  usage: string;
  category: 'system' | 'hardware' | 'network';
  description: string;
}

export const AVAILABLE_COMMANDS: readonly CommandDefinition[] = [
  {
    command: 'help',
    usage: 'help',
    category: 'system',
    description: 'List all available hardware and networking commands',
  },
  {
    command: 'neofetch',
    usage: 'neofetch',
    category: 'hardware',
    description: 'Display DevRig OS ASCII logo and live hardware/IP summary',
  },
  {
    command: 'lscpu',
    usage: 'lscpu',
    category: 'hardware',
    description: 'Show installed CPU model, socket, cores, clock speed, and TDP',
  },
  {
    command: 'free',
    usage: 'free -h',
    category: 'hardware',
    description: 'Show installed RAM capacity, DDR generation, and usage',
  },
  {
    command: 'df',
    usage: 'df -h',
    category: 'hardware',
    description: 'Show installed storage drive, interface, and capacity',
  },
  {
    command: 'lspci',
    usage: 'lspci',
    category: 'hardware',
    description: 'List motherboard, GPU/iGPU, and storage controllers on PCI bus',
  },
  {
    command: 'benchmark',
    usage: 'benchmark',
    category: 'hardware',
    description: 'Run Gaming, Workstation, Value & Bottleneck analysis',
  },
  {
    command: 'ip addr',
    usage: 'ip addr | ifconfig',
    category: 'network',
    description: 'Show eth0 IPv4/CIDR, MAC address, and physical UP/DOWN link state',
  },
  {
    command: 'ip route',
    usage: 'ip route',
    category: 'network',
    description: 'Show kernel local subnet route and default gateway table',
  },
  {
    command: 'ping',
    usage: 'ping [-c N] <ip>',
    category: 'network',
    description: 'Send ICMP Echo packets across the live wired lab topology',
  },
  {
    command: 'traceroute',
    usage: 'traceroute <ip>',
    category: 'network',
    description: 'Trace hop-by-hop L1/L2/L3 path to a LAN or external IP',
  },
  {
    command: 'arp',
    usage: 'arp -a',
    category: 'network',
    description: 'List reachable Layer 2 neighbors on the wired LAN segment',
  },
  {
    command: 'resolv.conf',
    usage: 'cat /etc/resolv.conf',
    category: 'network',
    description: 'Display configured DNS nameserver from eth0',
  },
  {
    command: 'nslookup',
    usage: 'nslookup <domain>',
    category: 'network',
    description: 'Query configured DNS server for lab or external domains',
  },
  {
    command: 'ls',
    usage: 'ls [-la] [path]',
    category: 'system',
    description: 'List files in the simulated DevRig home or /etc directory',
  },
  {
    command: 'pwd',
    usage: 'pwd',
    category: 'system',
    description: 'Print current working directory (/home/devrig)',
  },
  {
    command: 'whoami',
    usage: 'whoami',
    category: 'system',
    description: 'Print current logged-in shell user (devrig)',
  },
  {
    command: 'hostname',
    usage: 'hostname',
    category: 'system',
    description: 'Print current workstation hostname (pc-01)',
  },
  {
    command: 'uname',
    usage: 'uname -a',
    category: 'system',
    description: 'Print DevRig OS Linux kernel release and architecture',
  },
  {
    command: 'clear',
    usage: 'clear',
    category: 'system',
    description: 'Clear terminal scrollback (Ctrl+L)',
  },
  {
    command: 'shutdown',
    usage: 'shutdown | exit',
    category: 'system',
    description: 'Close DevRig OS shell and return',
  },
];

const DEVRIG_ASCII_LOGO: readonly string[] = [
  '  ____             ____  _       ',
  ' |  _ \\  _____   _|  _ \\(_) __ _ ',
  ' | | | |/ _ \\ \\ / / |_) | |/ _` |',
  ' | |_| |  __/\\ V /|  _ <| | (_| |',
  ' |____/ \\___| \\_/ |_| \\_\\_|\\__, |',
  '                           |___/ ',
  '      [ DEVRIG OS v0.4 TTY ]     ',
];

const EXTERNAL_DNS_RECORDS: Record<string, string> = {
  'google.com': '142.250.190.78',
  'dns.google': '8.8.8.8',
  'cloudflare.com': '1.1.1.1',
  'one.one.one.one': '1.1.1.1',
  'devrig.dev': '203.0.113.42',
  'github.com': '140.82.121.4',
};

const ANSI_RESET = '\x1b[0m';
const ANSI_TONE_PREFIX: Record<TerminalLineTone, string> = {
  default: '\x1b[38;2;226;232;240m', // #e2e8f0
  accent: '\x1b[1;38;2;16;185;129m', // #10b981 bold
  ascii: '\x1b[38;2;52;211;153m', // #34d399
  muted: '\x1b[38;2;148;163;184m', // #94a3b8
  info: '\x1b[38;2;56;189;248m', // #38bdf8
  warn: '\x1b[38;2;245;158;11m', // #f59e0b
  error: '\x1b[38;2;239;68;68m', // #ef4444
};

/**
 * Formats a structured TerminalOutputLine into an ANSI-colored string for XTerm.js.
 */
export function formatLineToAnsi(line: TerminalOutputLine): string {
  if (!line.text) return '';
  const prefix = ANSI_TONE_PREFIX[line.tone ?? 'default'];
  return `${prefix}${line.text}${ANSI_RESET}`;
}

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

function executePingWithContext(
  network: TerminalNetworkContext,
  targetIp: string,
): PingResult {
  const sourceId = network.sourceDeviceId ?? 'pc-01';
  if (network.pingRunner) {
    return network.pingRunner(sourceId, targetIp);
  }
  return simulatePing(network.topology, sourceId, targetIp);
}

/**
 * Generates the initial Linux login banner shown when DevRig OS boots.
 */
export function getBootMotd(
  build: PCBuild,
  network?: TerminalNetworkContext,
): TerminalOutputLine[] {
  const cpuName = build.cpu?.name ?? 'Bench Test Host';
  const ramSpec = build.ram
    ? `${build.ram.ramCapacityGB ?? '?'}GB ${build.ram.ramType ?? ''}`.trim()
    : 'Default Lab Memory';

  const lines: TerminalOutputLine[] = [
    {
      text: 'DevRig OS 0.4.0 LTS (GNU/Linux 6.12.0-devrig x86_64)',
      tone: 'accent',
    },
    {
      text: `Hardware: ${cpuName} | ${ramSpec}`,
      tone: 'muted',
    },
  ];

  if (network) {
    const sourceId = network.sourceDeviceId ?? 'pc-01';
    const dev = network.topology.devices[sourceId];
    const eth0 = dev?.interfaces.eth0;
    const links = getLinksForDevice(network.topology.links, sourceId, 'eth0');
    const linkState = links.length > 0 ? 'LINK UP' : 'NO CARRIER';
    const ipLabel =
      eth0 && isValidIp(eth0.ip)
        ? `${eth0.ip}/${isValidSubnetMask(eth0.subnetMask) ? cidrFromMask(eth0.subnetMask) : '?'}`
        : 'unassigned';
    lines.push({
      text: `Network:  eth0 [${linkState}] · IPv4 ${ipLabel}`,
      tone: links.length > 0 ? 'info' : 'warn',
    });
  }

  lines.push({ text: '' });
  lines.push({
    text: "Type 'help' for hardware & networking commands (e.g., neofetch, ip addr, ping 8.8.8.8, traceroute 8.8.8.8).",
    tone: 'info',
  });

  return lines;
}

function runHelp(): TerminalCommandResult {
  const lines: TerminalOutputLine[] = [
    { text: 'DevRig OS Unified Shell — Available Commands:', tone: 'accent' },
    { text: '' },
    { text: 'Hardware & System:', tone: 'info' },
  ];

  for (const item of AVAILABLE_COMMANDS.filter(
    (c) => c.category === 'hardware' || c.category === 'system',
  )) {
    lines.push({
      text: `  ${padRight(item.usage, 22)}${item.description}`,
      tone: 'default',
    });
  }

  lines.push({ text: '' });
  lines.push({ text: 'Networking & Diagnostics:', tone: 'info' });

  for (const item of AVAILABLE_COMMANDS.filter((c) => c.category === 'network')) {
    lines.push({
      text: `  ${padRight(item.usage, 22)}${item.description}`,
      tone: 'default',
    });
  }

  lines.push({ text: '' });
  lines.push({
    text: 'Shortcuts: Up/Down history · Tab autocomplete · Ctrl+C cancel · Ctrl+L clear',
    tone: 'muted',
  });

  return { lines, action: 'none' };
}

function runNeofetch(
  build: PCBuild,
  network?: TerminalNetworkContext,
): TerminalCommandResult {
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

  let netInfo = 'eth0 (offline)';
  if (network) {
    const sourceId = network.sourceDeviceId ?? 'pc-01';
    const eth0 = network.topology.devices[sourceId]?.interfaces.eth0;
    const isUp =
      getLinksForDevice(network.topology.links, sourceId, 'eth0').length > 0;
    const ipText =
      eth0 && isValidIp(eth0.ip)
        ? `${eth0.ip}/${isValidSubnetMask(eth0.subnetMask) ? cidrFromMask(eth0.subnetMask) : '?'}`
        : 'no IP';
    netInfo = `eth0 ${isUp ? 'UP' : 'DOWN'} (${ipText})`;
  }

  const infoLines: string[] = [
    'devrig@pc-01',
    '---------------------------------------',
    `OS:         DevRig OS 0.4.0 x86_64`,
    `Host:       ${hostInfo}`,
    `Kernel:     6.12.0-devrig`,
    `CPU:        ${cpuInfo}`,
    `Cooler:     ${coolerInfo}`,
    `GPU:        ${gpuInfo}`,
    `Memory:     ${ramInfo}`,
    `Storage:    ${storageInfo}`,
    `PSU:        ${psuInfo}`,
    `Network:    ${netInfo}`,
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

  lines.push({
    text: '03:00.0 Ethernet controller: Intel I225-V 1000BASE-T Gigabit NIC [eth0]',
    tone: 'info',
  });

  if (build.psu) {
    lines.push({
      text: `00:1f.4 SMBus telemetry: ${build.psu.name} (${build.psu.wattage ?? 0}W ${build.psu.efficiencyRating ?? ''})`.trim(),
      tone: 'muted',
    });
  }

  return { lines, action: 'none' };
}

// ============================================================================
// NETWORKING COMMANDS (Pure TS reading live topology snapshot)
// ============================================================================

function requireNetworkContext(
  network: TerminalNetworkContext | undefined,
  commandName: string,
): TerminalCommandResult | null {
  if (!network) {
    return {
      lines: [
        {
          text: `${commandName}: network interface subsystem unavailable`,
          tone: 'error',
        },
      ],
      action: 'none',
    };
  }
  return null;
}

function runIpAddr(network?: TerminalNetworkContext): TerminalCommandResult {
  const err = requireNetworkContext(network, 'ip');
  if (err || !network) return err!;

  const sourceId = network.sourceDeviceId ?? 'pc-01';
  const device = network.topology.devices[sourceId];
  const eth0 = device?.interfaces.eth0;
  const activeLinks = getLinksForDevice(
    network.topology.links,
    sourceId,
    'eth0',
  );
  const link = activeLinks[0];
  const isUp = Boolean(link);

  const peerDesc = link
    ? (() => {
        const peerId =
          link.fromDevice === sourceId ? link.toDevice : link.fromDevice;
        const peerPort =
          link.fromDevice === sourceId ? link.toPort : link.fromPort;
        return `${network.topology.devices[peerId]?.code ?? peerId} (${peerPort})`;
      })()
    : null;

  const lines: TerminalOutputLine[] = [
    {
      text: '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN',
      tone: 'muted',
    },
    { text: '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00', tone: 'muted' },
    { text: '    inet 127.0.0.1/8 scope host lo', tone: 'muted' },
    {
      text: isUp
        ? '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP qlen 1000'
        : '2: eth0: <NO-CARRIER,BROADCAST,MULTICAST,UP> mtu 1500 state DOWN qlen 1000',
      tone: isUp ? 'accent' : 'warn',
    },
    {
      text: `    link/ether ${eth0?.mac ?? '02:DE:71:00:01:0A'} brd ff:ff:ff:ff:ff:ff`,
      tone: 'default',
    },
  ];

  if (eth0 && isValidIp(eth0.ip) && isValidSubnetMask(eth0.subnetMask)) {
    const cidr = cidrFromMask(eth0.subnetMask);
    const brd = getBroadcastAddress(eth0.ip, eth0.subnetMask);
    lines.push({
      text: `    inet ${eth0.ip}/${cidr} brd ${brd} scope global ${
        eth0.dhcp ? 'dynamic ' : ''
      }eth0`,
      tone: 'info',
    });
    lines.push({
      text: `       subnet mask ${eth0.subnetMask}  gateway ${
        eth0.gateway || '(none)'
      }`,
      tone: 'default',
    });
  } else if (eth0 && eth0.ip) {
    lines.push({
      text: `    inet ${eth0.ip} (invalid IPv4 or subnet mask "${eth0.subnetMask}")`,
      tone: 'error',
    });
  } else {
    lines.push({
      text: `    inet unassigned (${eth0?.dhcp ? 'DHCP awaiting link to RTR-01' : 'configure static IPv4'})`,
      tone: 'warn',
    });
  }

  lines.push({
    text: peerDesc
      ? `    carrier: 1000Mb/s Full-Duplex Cat6A -> ${peerDesc}`
      : '    carrier: NO LINK (patch PC-01 eth0 -> SW-01 in Network Lab)',
    tone: peerDesc ? 'accent' : 'warn',
  });

  return { lines, action: 'none' };
}

function runIpRoute(network?: TerminalNetworkContext): TerminalCommandResult {
  const err = requireNetworkContext(network, 'ip route');
  if (err || !network) return err!;

  const sourceId = network.sourceDeviceId ?? 'pc-01';
  const device = network.topology.devices[sourceId];
  const eth0 = device?.interfaces.eth0;
  const isUp =
    getLinksForDevice(network.topology.links, sourceId, 'eth0').length > 0;

  if (!isUp) {
    return {
      lines: [
        {
          text: 'Kernel IP routing table: (empty — eth0 link is DOWN)',
          tone: 'warn',
        },
        {
          text: 'Hint: Patch a Cat6A cable from PC-01 (eth0) to SW-01 to bring up Layer 1.',
          tone: 'muted',
        },
      ],
      action: 'none',
    };
  }

  const lines: TerminalOutputLine[] = [];

  if (eth0 && isValidIp(eth0.gateway)) {
    lines.push({
      text: `default via ${eth0.gateway} dev eth0 proto ${
        eth0.dhcp ? 'dhcp' : 'static'
      } metric 100`,
      tone: 'accent',
    });
  } else {
    lines.push({
      text: '# Warning: no default gateway route configured (off-subnet/WAN unreachable)',
      tone: 'warn',
    });
  }

  if (eth0 && isValidIp(eth0.ip) && isValidSubnetMask(eth0.subnetMask)) {
    const net = getNetworkAddress(eth0.ip, eth0.subnetMask);
    const cidr = cidrFromMask(eth0.subnetMask);
    lines.push({
      text: `${net}/${cidr} dev eth0 proto kernel scope link src ${eth0.ip} metric 100`,
      tone: 'info',
    });
  } else {
    lines.push({
      text: '# Warning: eth0 has no valid local IPv4/subnet route',
      tone: 'error',
    });
  }

  return { lines, action: 'none' };
}

function runPingCommand(
  args: string[],
  network?: TerminalNetworkContext,
): TerminalCommandResult {
  const err = requireNetworkContext(network, 'ping');
  if (err || !network) return err!;

  let count = 3;
  let targetIp: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '-c') {
      const nextVal = Number(args[i + 1]);
      if (!Number.isInteger(nextVal) || nextVal < 1 || nextVal > 10) {
        return {
          lines: [
            {
              text: "ping: invalid count for -c (expected integer 1..10, e.g., 'ping -c 4 8.8.8.8')",
              tone: 'error',
            },
          ],
          action: 'none',
        };
      }
      count = nextVal;
      i += 1;
    } else if (!token.startsWith('-')) {
      targetIp = token;
    }
  }

  if (!targetIp) {
    return {
      lines: [
        { text: 'Usage: ping [-c count] <destination-ip>', tone: 'warn' },
        {
          text: 'Examples: ping 192.168.1.1  |  ping 192.168.1.50  |  ping -c 4 8.8.8.8',
          tone: 'muted',
        },
      ],
      action: 'none',
    };
  }

  const result = executePingWithContext(network, targetIp);
  const hopChain = result.hops
    .map((id) => network.topology.devices[id]?.code ?? id)
    .join(' -> ');

  const lines: TerminalOutputLine[] = [
    {
      text: `PING ${result.targetIp} (${result.targetIp}) 56(84) bytes of data.`,
      tone: 'info',
    },
  ];

  if (result.success) {
    const rtts: number[] = [];
    for (let seq = 1; seq <= count; seq++) {
      // Deterministic tiny variation per seq so Vitest outputs are repeatable & realistic
      const jitter = ((seq % 3) - 1) * 0.2;
      const rtt = Number(Math.max(0.2, result.latencyMs + jitter).toFixed(1));
      rtts.push(rtt);
      lines.push({
        text: `64 bytes from ${result.targetIp}: icmp_seq=${seq} ttl=${result.ttl} time=${rtt} ms`,
        tone: 'accent',
      });
    }

    const min = Math.min(...rtts).toFixed(1);
    const max = Math.max(...rtts).toFixed(1);
    const avg = (rtts.reduce((a, b) => a + b, 0) / rtts.length).toFixed(1);

    lines.push({ text: '' });
    lines.push({
      text: `--- ${result.targetIp} ping statistics ---`,
      tone: 'muted',
    });
    lines.push({
      text: `${count} packets transmitted, ${count} received, 0% packet loss`,
      tone: 'accent',
    });
    lines.push({
      text: `rtt min/avg/max = ${min}/${avg}/${max} ms  |  path: ${hopChain}`,
      tone: 'info',
    });
  } else {
    lines.push({
      text: `[OSI LAYER ${result.errorLayer ?? '?'} FAULT] ${result.reason}`,
      tone: 'error',
    });
    if (result.hops.length > 0) {
      lines.push({
        text: `Packet halted at: ${hopChain}`,
        tone: 'warn',
      });
    }
    lines.push({ text: '' });
    lines.push({
      text: `--- ${result.targetIp} ping statistics ---`,
      tone: 'muted',
    });
    lines.push({
      text: `${count} packets transmitted, 0 received, 100% packet loss`,
      tone: 'error',
    });
  }

  for (const warn of result.warnings) {
    lines.push({ text: `Note: ${warn}`, tone: 'warn' });
  }

  return { lines, action: 'none', pingResult: result };
}

function runTracerouteCommand(
  args: string[],
  network?: TerminalNetworkContext,
): TerminalCommandResult {
  const err = requireNetworkContext(network, 'traceroute');
  if (err || !network) return err!;

  const targetIp = args.find((t) => !t.startsWith('-'));
  if (!targetIp) {
    return {
      lines: [
        { text: 'Usage: traceroute <destination-ip>', tone: 'warn' },
        { text: 'Example: traceroute 8.8.8.8', tone: 'muted' },
      ],
      action: 'none',
    };
  }

  const result = executePingWithContext(network, targetIp);
  const lines: TerminalOutputLine[] = [
    {
      text: `traceroute to ${result.targetIp} (${result.targetIp}), 30 hops max, 60 byte packets`,
      tone: 'info',
    },
  ];

  // Format each hop after the source host
  const traversed = result.hops.slice(1);
  let hopNum = 1;

  for (let i = 0; i < traversed.length; i++) {
    const devId = traversed[i];
    const dev = network.topology.devices[devId];
    const devLabel = dev?.code ?? devId;
    const primaryIp =
      dev?.interfaces.lan0?.ip ||
      dev?.interfaces.eth0?.ip ||
      dev?.interfaces.wan0?.ip ||
      (dev?.role === 'switch' ? 'L2-SWITCH' : 'ISP-FIBER');
    const stepMs = Number((0.9 + hopNum * 1.4).toFixed(1));

    lines.push({
      text: ` ${padLeft(String(hopNum), 2)}  ${padRight(devLabel, 12)} (${primaryIp})  ${stepMs} ms`,
      tone: i === traversed.length - 1 && result.success ? 'accent' : 'default',
    });
    hopNum += 1;
  }

  if (result.success) {
    // If external target beyond WJ-01, append final public destination hop
    const lastHopDev =
      traversed.length > 0
        ? network.topology.devices[traversed[traversed.length - 1]]
        : null;
    if (lastHopDev?.role === 'wan_demarc') {
      lines.push({
        text: ` ${padLeft(String(hopNum), 2)}  ${padRight(result.targetIp, 12)} (${result.targetIp})  ${result.latencyMs.toFixed(1)} ms`,
        tone: 'accent',
      });
    } else if (traversed.length === 0) {
      lines.push({
        text: `  1  localhost    (${result.targetIp})  ${result.latencyMs.toFixed(1)} ms`,
        tone: 'accent',
      });
    }
  } else {
    lines.push({
      text: ` ${padLeft(String(hopNum), 2)}  * * *  [HALTED — OSI LAYER ${result.errorLayer ?? '?'}]`,
      tone: 'error',
    });
    lines.push({
      text: `     ${result.reason}`,
      tone: 'warn',
    });
  }

  return { lines, action: 'none', pingResult: result };
}

function runArpCommand(network?: TerminalNetworkContext): TerminalCommandResult {
  const err = requireNetworkContext(network, 'arp');
  if (err || !network) return err!;

  const sourceId = network.sourceDeviceId ?? 'pc-01';
  const isUp =
    getLinksForDevice(network.topology.links, sourceId, 'eth0').length > 0;

  if (!isUp) {
    return {
      lines: [
        {
          text: '(no ARP entries — eth0 has no physical carrier)',
          tone: 'warn',
        },
      ],
      action: 'none',
    };
  }

  const peers = getBroadcastDomainPeers(network.topology, sourceId);
  const lines: TerminalOutputLine[] = [];

  for (const { device } of peers) {
    const iface = device.interfaces.eth0 ?? device.interfaces.lan0;
    if (iface && isValidIp(iface.ip)) {
      lines.push({
        text: `${padRight(device.code, 12)} (${iface.ip}) at ${iface.mac} [ether] on eth0`,
        tone: 'accent',
      });
    }
  }

  if (lines.length === 0) {
    lines.push({
      text: '(no reachable Layer 2 IPv4 neighbors on eth0 — patch SRV-RACK-A or RTR-01 to SW-01)',
      tone: 'warn',
    });
  }

  return { lines, action: 'none' };
}

interface SimulatedFileEntry {
  name: string;
  permissions: string;
  size: number;
  isDir?: boolean;
  hidden?: boolean;
  tone?: TerminalLineTone;
}

const SIMULATED_DIRECTORIES: Record<string, readonly SimulatedFileEntry[]> = {
  '/home/devrig': [
    { name: '.bashrc', permissions: '-rw-r--r--', size: 3771, hidden: true, tone: 'muted' },
    { name: '.profile', permissions: '-rw-r--r--', size: 807, hidden: true, tone: 'muted' },
    { name: 'README.txt', permissions: '-rw-r--r--', size: 412, tone: 'default' },
    { name: 'lab-notes.md', permissions: '-rw-r--r--', size: 684, tone: 'default' },
    { name: 'scripts/', permissions: 'drwxr-xr-x', size: 4096, isDir: true, tone: 'info' },
  ],
  '/etc': [
    { name: 'hostname', permissions: '-rw-r--r--', size: 6, tone: 'default' },
    { name: 'hosts', permissions: '-rw-r--r--', size: 224, tone: 'default' },
    { name: 'resolv.conf', permissions: '-rw-r--r--', size: 88, tone: 'accent' },
  ],
  '/': [
    { name: 'bin/', permissions: 'drwxr-xr-x', size: 4096, isDir: true, tone: 'info' },
    { name: 'dev/', permissions: 'drwxr-xr-x', size: 3820, isDir: true, tone: 'info' },
    { name: 'etc/', permissions: 'drwxr-xr-x', size: 4096, isDir: true, tone: 'info' },
    { name: 'home/', permissions: 'drwxr-xr-x', size: 4096, isDir: true, tone: 'info' },
    { name: 'proc/', permissions: 'dr-xr-xr-x', size: 0, isDir: true, tone: 'info' },
    { name: 'tmp/', permissions: 'drwxrwxrwt', size: 4096, isDir: true, tone: 'info' },
    { name: 'var/', permissions: 'drwxr-xr-x', size: 4096, isDir: true, tone: 'info' },
  ],
};

function getHostname(network?: TerminalNetworkContext): string {
  return network?.sourceDeviceId ?? 'pc-01';
}

function runLsCommand(args: string[]): TerminalCommandResult {
  let showAll = false;
  let longFormat = false;
  let targetPath = '/home/devrig';

  for (const arg of args) {
    if (arg.startsWith('-')) {
      const flags = arg.slice(1);
      for (const ch of flags) {
        if (ch === 'a') showAll = true;
        else if (ch === 'l') longFormat = true;
        else {
          return {
            lines: [
              {
                text: `ls: invalid option -- '${ch}' (supported: -l, -a, -la)`,
                tone: 'warn',
              },
            ],
            action: 'none',
          };
        }
      }
    } else {
      targetPath = arg;
    }
  }

  const normalized =
    targetPath === '~' || targetPath === '.' || targetPath === './'
      ? '/home/devrig'
      : targetPath.length > 1 && targetPath.endsWith('/')
        ? targetPath.slice(0, -1)
        : targetPath;

  const entries = SIMULATED_DIRECTORIES[normalized];
  if (!entries) {
    return {
      lines: [
        {
          text: `ls: cannot access '${targetPath}': No such file or directory`,
          tone: 'error',
        },
      ],
      action: 'none',
    };
  }

  const visible = entries.filter((entry) => showAll || !entry.hidden);

  if (!longFormat) {
    return {
      lines: [
        {
          text: visible.map((entry) => entry.name).join('  '),
          tone: 'default',
        },
      ],
      action: 'none',
    };
  }

  const lines: TerminalOutputLine[] = [
    { text: `total ${visible.length * 4}`, tone: 'muted' },
  ];

  if (showAll) {
    lines.push({
      text: 'drwxr-xr-x 3 devrig devrig  4096 Dec 29 19:00 .',
      tone: 'info',
    });
    lines.push({
      text: 'drwxr-xr-x 3 root   root    4096 Dec 29 19:00 ..',
      tone: 'info',
    });
  }

  for (const entry of visible) {
    const owner = normalized === '/home/devrig' ? 'devrig devrig' : 'root   root  ';
    lines.push({
      text: `${entry.permissions} 1 ${owner} ${padLeft(String(entry.size), 5)} Dec 29 19:00 ${entry.name}`,
      tone: entry.tone ?? 'default',
    });
  }

  return { lines, action: 'none' };
}

function runPwdCommand(): TerminalCommandResult {
  return {
    lines: [{ text: '/home/devrig', tone: 'default' }],
    action: 'none',
  };
}

function runWhoamiCommand(): TerminalCommandResult {
  return {
    lines: [{ text: 'devrig', tone: 'default' }],
    action: 'none',
  };
}

function runHostnameCommand(
  args: string[],
  network?: TerminalNetworkContext,
): TerminalCommandResult {
  const host = getHostname(network);
  if (args.includes('-f') || args.includes('--fqdn')) {
    return {
      lines: [{ text: `${host}.devrig.local`, tone: 'default' }],
      action: 'none',
    };
  }
  return {
    lines: [{ text: host, tone: 'default' }],
    action: 'none',
  };
}

function runUnameCommand(
  args: string[],
  network?: TerminalNetworkContext,
): TerminalCommandResult {
  const host = getHostname(network);
  if (args.length === 0 || args.includes('-s')) {
    return {
      lines: [{ text: 'Linux', tone: 'default' }],
      action: 'none',
    };
  }
  if (args.includes('-a') || args.includes('--all')) {
    return {
      lines: [
        {
          text: `Linux ${host} 6.12.0-devrig #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`,
          tone: 'info',
        },
      ],
      action: 'none',
    };
  }
  if (args.includes('-r')) {
    return {
      lines: [{ text: '6.12.0-devrig', tone: 'default' }],
      action: 'none',
    };
  }
  if (args.includes('-m')) {
    return {
      lines: [{ text: 'x86_64', tone: 'default' }],
      action: 'none',
    };
  }
  if (args.includes('-n')) {
    return {
      lines: [{ text: host, tone: 'default' }],
      action: 'none',
    };
  }
  return {
    lines: [
      {
        text: `uname: unsupported option '${args.join(' ')}' (try 'uname -a')`,
        tone: 'warn',
      },
    ],
    action: 'none',
  };
}

function runCatCommand(
  args: string[],
  network?: TerminalNetworkContext,
): TerminalCommandResult {
  const filePath = args[0];
  if (filePath === '/etc/resolv.conf') {
    const err = requireNetworkContext(network, 'cat');
    if (err || !network) return err!;

    const sourceId = network.sourceDeviceId ?? 'pc-01';
    const dns = network.topology.devices[sourceId]?.interfaces.eth0?.dns ?? '';

    const lines: TerminalOutputLine[] = [
      { text: '# Generated by DevRig OS NetworkManager', tone: 'muted' },
      { text: 'search devrig.local', tone: 'default' },
    ];
    if (isValidIp(dns)) {
      lines.push({ text: `nameserver ${dns}`, tone: 'accent' });
    } else {
      lines.push({
        text: '# No valid nameserver configured on eth0',
        tone: 'warn',
      });
    }
    return { lines, action: 'none' };
  }

  if (filePath === '/etc/hostname') {
    return {
      lines: [{ text: getHostname(network), tone: 'default' }],
      action: 'none',
    };
  }

  if (filePath === '/etc/hosts') {
    const host = getHostname(network);
    const srvIp =
      network?.topology.devices['srv-01']?.interfaces.eth0?.ip || '192.168.1.50';
    const gwIp =
      network?.topology.devices['rtr-01']?.interfaces.lan0?.ip || '192.168.1.1';
    return {
      lines: [
        { text: '127.0.0.1       localhost', tone: 'muted' },
        { text: `127.0.1.1       ${host}.devrig.local ${host}`, tone: 'default' },
        { text: `${gwIp}     gateway.local rtr-01`, tone: 'info' },
        { text: `${srvIp}    srv.devrig.local srv-rack-a`, tone: 'info' },
      ],
      action: 'none',
    };
  }

  if (filePath === 'README.txt' || filePath === '/home/devrig/README.txt') {
    return {
      lines: [
        { text: 'DevRig OS Lab Workstation Quick Reference', tone: 'accent' },
        {
          text: "Run 'help' for hardware diagnostics (neofetch, lscpu, benchmark) and networking tools (ip addr, ping, traceroute).",
          tone: 'default',
        },
      ],
      action: 'none',
    };
  }

  if (filePath === 'lab-notes.md' || filePath === '/home/devrig/lab-notes.md') {
    return {
      lines: [
        { text: '# Floor 01 Lab Subnet Plan (192.168.1.0/24)', tone: 'accent' },
        { text: '- RTR-01 (Gateway):   192.168.1.1/24 (LAN0) -> WJ-01 (WAN0)', tone: 'default' },
        { text: '- SRV-RACK-A (DNS):   192.168.1.50/24', tone: 'default' },
        { text: '- PC-01 (Workstation): 192.168.1.10/24 or DHCP', tone: 'default' },
      ],
      action: 'none',
    };
  }

  return {
    lines: [
      {
        text: filePath
          ? `cat: ${filePath}: No such file or directory (try 'cat /etc/resolv.conf')`
          : 'Usage: cat /etc/resolv.conf',
        tone: 'error',
      },
    ],
    action: 'none',
  };
}

function runNslookupCommand(
  args: string[],
  network?: TerminalNetworkContext,
): TerminalCommandResult {
  const err = requireNetworkContext(network, 'nslookup');
  if (err || !network) return err!;

  const domain = args[0]?.toLowerCase().replace(/\.$/, '');
  if (!domain) {
    return {
      lines: [
        { text: 'Usage: nslookup <domain>', tone: 'warn' },
        {
          text: 'Try: nslookup srv.devrig.local  |  nslookup gateway.local  |  nslookup google.com',
          tone: 'muted',
        },
      ],
      action: 'none',
    };
  }

  const sourceId = network.sourceDeviceId ?? 'pc-01';
  const sourceIface = network.topology.devices[sourceId]?.interfaces.eth0;
  const dnsServer = sourceIface?.dns ?? '';

  if (!isValidIp(dnsServer)) {
    return {
      lines: [
        {
          text: ';; connection timed out; no valid nameserver configured in /etc/resolv.conf',
          tone: 'error',
        },
        {
          text: 'Hint: Set DNS Server on PC-01 to 192.168.1.50 (local lab DNS) or 8.8.8.8.',
          tone: 'muted',
        },
      ],
      action: 'none',
    };
  }

  // Verify DNS server is actually reachable over the live wired topology
  const dnsReachability = simulatePing(network.topology, sourceId, dnsServer);
  if (!dnsReachability.success) {
    return {
      lines: [
        {
          text: `;; connection timed out; DNS server ${dnsServer} could not be reached`,
          tone: 'error',
        },
        {
          text: `[OSI LAYER ${dnsReachability.errorLayer ?? '?'}] ${dnsReachability.reason}`,
          tone: 'warn',
        },
      ],
      action: 'none',
    };
  }

  const srvIp = network.topology.devices['srv-01']?.interfaces.eth0?.ip || '192.168.1.50';
  const gwIp = network.topology.devices['rtr-01']?.interfaces.lan0?.ip || '192.168.1.1';
  const pcIp = sourceIface?.ip || '192.168.1.10';

  const labRecords: Record<string, string> = {
    'srv.devrig.local': srvIp,
    'srv-rack-a.local': srvIp,
    'ns1.devrig.lan': srvIp,
    'gateway.local': gwIp,
    'router.devrig.local': gwIp,
    'pc-01.local': pcIp,
    'pc-01.devrig.local': pcIp,
    ...EXTERNAL_DNS_RECORDS,
  };

  const resolvedIp = labRecords[domain];

  const lines: TerminalOutputLine[] = [
    { text: `Server:   ${dnsServer}`, tone: 'info' },
    { text: `Address:  ${dnsServer}#53`, tone: 'muted' },
    { text: '' },
  ];

  if (resolvedIp) {
    lines.push({ text: 'Non-authoritative answer:', tone: 'muted' });
    lines.push({ text: `Name:     ${domain}`, tone: 'default' });
    lines.push({ text: `Address:  ${resolvedIp}`, tone: 'accent' });
  } else {
    lines.push({
      text: `** server can't find ${domain}: NXDOMAIN`,
      tone: 'warn',
    });
    lines.push({
      text: 'Known lab domains: srv.devrig.local, gateway.local, google.com, cloudflare.com',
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
    {
      text: 'DevRig Bench v0.4 — Hardware Performance & Bottleneck Suite',
      tone: 'accent',
    },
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
      text: 'DevRig Bench v0.4 — Hardware Performance & Bottleneck Suite',
      tone: 'accent',
    },
    {
      text: `${formatAsciiBar(100)} 100%  BENCHMARK COMPLETE`,
      tone: 'accent',
    },
    { text: '' },
    {
      text: `  ${padRight('Gaming Score:', 24)}${formatAsciiBar(result.gamingScore)} ${padLeft(`${result.gamingScore}`, 3)}/100  (Tier ${result.gamingTier})`,
      tone:
        result.gamingScore >= 72
          ? 'accent'
          : result.gamingScore >= 50
            ? 'default'
            : 'warn',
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
 * Pure unified command parser and executor for DevRig OS & Network Lab XTerm shells.
 */
export function executeTerminalCommand(
  rawInput: string,
  build: PCBuild,
  network?: TerminalNetworkContext,
): TerminalCommandResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { lines: [], action: 'none' };
  }

  const tokens = trimmed.split(/\s+/);
  const cmd = tokens[0].toLowerCase();
  const args = tokens.slice(1);
  const lowerArgs = args.map((arg) => arg.toLowerCase());

  switch (cmd) {
    case 'help':
    case '?':
      return runHelp();

    case 'neofetch':
      return runNeofetch(build, network);

    case 'lscpu':
      return runLscpu(build);

    case 'free':
      if (
        lowerArgs.length === 0 ||
        lowerArgs.includes('-h') ||
        lowerArgs.includes('--human')
      ) {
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
      if (
        lowerArgs.length === 0 ||
        lowerArgs.includes('-h') ||
        lowerArgs.includes('--human')
      ) {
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

    case 'ifconfig':
      return runIpAddr(network);

    case 'ip': {
      const sub = lowerArgs[0];
      if (!sub || sub === 'a' || sub === 'addr' || sub === 'address') {
        return runIpAddr(network);
      }
      if (sub === 'r' || sub === 'route') {
        return runIpRoute(network);
      }
      if (sub === 'n' || sub === 'neigh' || sub === 'neighbor') {
        return runArpCommand(network);
      }
      return {
        lines: [
          {
            text: `ip: unknown subcommand '${args[0]}' (try 'ip addr', 'ip route', or 'ip neigh')`,
            tone: 'warn',
          },
        ],
        action: 'none',
      };
    }

    case 'ping':
      return runPingCommand(args, network);

    case 'traceroute':
    case 'tracert':
      return runTracerouteCommand(args, network);

    case 'arp':
      return runArpCommand(network);

    case 'cat':
      return runCatCommand(args, network);

    case 'nslookup':
    case 'dig':
      return runNslookupCommand(args, network);

    case 'ls':
      return runLsCommand(args);

    case 'pwd':
      return runPwdCommand();

    case 'whoami':
      return runWhoamiCommand();

    case 'hostname':
      return runHostnameCommand(lowerArgs, network);

    case 'uname':
      return runUnameCommand(lowerArgs, network);

    case 'clear':
      return { lines: [], action: 'clear' };

    case 'shutdown':
    case 'exit':
    case 'poweroff':
      return {
        lines: [
          {
            text: 'Broadcast message from devrig@pc-01 (tty1): System is powering off NOW...',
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
            text: "Type 'help' to see all supported hardware and networking commands.",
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
    'ip addr',
    'ip route',
    'ifconfig',
    'ping ',
    'traceroute ',
    'arp -a',
    'cat /etc/resolv.conf',
    'nslookup ',
    'ls',
    'pwd',
    'whoami',
    'hostname',
    'uname -a',
    'clear',
    'shutdown',
    'exit',
  ];

  const matches = candidates.filter((candidate) =>
    candidate.startsWith(trimmed),
  );
  return matches.length === 1 ? matches[0] : null;
}
