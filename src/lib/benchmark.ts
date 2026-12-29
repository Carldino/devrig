import { calculateBuildCost } from '@/lib/levelValidator';
import type { HardwarePart, PCBuild } from '@/types/hardware';

export type PerformanceTier = 'S' | 'A' | 'B' | 'C' | 'D';

export type BottleneckSeverity = 'high' | 'moderate' | 'info';

export type BottleneckCode =
  | 'CPU_GAMING_BOTTLENECK'
  | 'GPU_GAMING_BOTTLENECK'
  | 'IGPU_GAMING_LIMIT'
  | 'LOW_RAM_CAPACITY'
  | 'RAM_WORKSTATION_LIMIT'
  | 'SATA_STORAGE_IO';

export interface BottleneckFinding {
  code: BottleneckCode;
  severity: BottleneckSeverity;
  title: string;
  explanation: string;
  recommendation: string;
}

export interface BenchmarkComponentScores {
  cpu: number;
  gpu: number;
  ram: number;
  storage: number;
}

export interface BenchmarkResult {
  gamingScore: number;
  gamingTier: PerformanceTier;
  workstationScore: number;
  workstationTier: PerformanceTier;
  valueScore: number;
  valueTier: PerformanceTier;
  overallScore: number;
  totalCost: number;
  components: BenchmarkComponentScores;
  bottlenecks: BottleneckFinding[];
  isBalanced: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function scoreToTier(score: number): PerformanceTier {
  if (score >= 85) return 'S';
  if (score >= 72) return 'A';
  if (score >= 58) return 'B';
  if (score >= 42) return 'C';
  return 'D';
}

export function getCpuPerformanceScore(cpu: HardwarePart | null | undefined): number {
  if (!cpu) {
    return 0;
  }
  if (typeof cpu.performanceScore === 'number') {
    return clamp(Math.round(cpu.performanceScore), 0, 100);
  }
  const cores = cpu.cores ?? 4;
  const clock = cpu.clockSpeedGHz ?? 3.0;
  const platformBonus = cpu.socket === 'AM5' ? 12 : cpu.socket === 'LGA1700' ? 8 : 5;
  return clamp(Math.round(cores * 5 + clock * 7 + platformBonus), 20, 95);
}

export function getGpuPerformanceScore(
  gpu: HardwarePart | null | undefined,
  cpu: HardwarePart | null | undefined,
): number {
  if (gpu) {
    if (typeof gpu.performanceScore === 'number') {
      return clamp(Math.round(gpu.performanceScore), 0, 100);
    }
    const vram = gpu.vramGB ?? 4;
    return clamp(Math.round(vram * 6 + gpu.tdp * 0.16), 20, 95);
  }
  if (cpu?.hasIntegratedGraphics) {
    // Integrated graphics share system memory and have far fewer compute units
    // than discrete GPUs.
    const cpuScore = getCpuPerformanceScore(cpu);
    return clamp(Math.round(14 + cpuScore * 0.14), 16, 26);
  }
  return 0;
}

export function getRamPerformanceScore(ram: HardwarePart | null | undefined): number {
  if (!ram) {
    return 0;
  }
  if (typeof ram.performanceScore === 'number') {
    return clamp(Math.round(ram.performanceScore), 0, 100);
  }
  const capacity = ram.ramCapacityGB ?? 8;
  const genBonus = ram.ramType === 'DDR5' ? 22 : 12;
  const speedBonus = ram.ramSpeedMHz ? ram.ramSpeedMHz / 350 : 8;
  return clamp(Math.round(capacity * 1.6 + genBonus + speedBonus), 25, 95);
}

export function getStoragePerformanceScore(
  storage: HardwarePart | null | undefined,
): number {
  if (!storage) {
    return 0;
  }
  if (typeof storage.performanceScore === 'number') {
    return clamp(Math.round(storage.performanceScore), 0, 100);
  }
  const base = storage.storageInterface === 'NVMe M.2' ? 76 : 48;
  const capBonus = (storage.storageCapacityGB ?? 500) >= 2000 ? 8 : 0;
  return clamp(base + capBonus, 20, 96);
}

/**
 * Detects hardware mismatches and returns educational explanations of why
 * each bottleneck occurs in real systems.
 */
export function detectBottlenecks(
  build: PCBuild,
  components: BenchmarkComponentScores,
): BottleneckFinding[] {
  const findings: BottleneckFinding[] = [];
  const { cpu, gpu, ram, storage } = build;

  // 1. Integrated Graphics Only (No Dedicated GPU)
  if (!gpu && cpu?.hasIntegratedGraphics) {
    findings.push({
      code: 'IGPU_GAMING_LIMIT',
      severity: components.cpu >= 70 ? 'high' : 'moderate',
      title: 'Integrated Graphics Bottleneck (3D / Gaming)',
      explanation: `${cpu.name} uses integrated graphics, which shares system RAM bandwidth and has far fewer shader cores than a dedicated PCIe GPU. Office work and compiling run fine, but 3D gaming frame rates will be heavily GPU-limited.`,
      recommendation:
        'Add a dedicated PCIe GPU (such as an RX 6600 or RTX 4060) if you plan to run modern 3D games or GPU-accelerated workloads.',
    });
  }

  // 2. High-End GPU Paired with Weaker CPU
  if (gpu && cpu && components.gpu - components.cpu >= 22) {
    const gap = components.gpu - components.cpu;
    findings.push({
      code: 'CPU_GAMING_BOTTLENECK',
      severity: gap >= 32 ? 'high' : 'moderate',
      title: 'CPU Bottleneck Holding Back GPU',
      explanation: `${gpu.name} (score ${components.gpu}) is significantly faster than ${cpu.name} (score ${components.cpu}). In CPU-heavy scenes, the GPU finishes rendering frames faster than the CPU can prepare draw calls and physics updates, leaving GPU performance unused.`,
      recommendation:
        'Pair this graphics card with a higher-tier CPU (e.g., Core i5-13400F, Ryzen 5 7600, or i5-13600K) to keep frame times smooth.',
    });
  }

  // 3. Strong CPU Paired with Entry-Level GPU
  if (gpu && cpu && components.cpu - components.gpu >= 25) {
    const gap = components.cpu - components.gpu;
    findings.push({
      code: 'GPU_GAMING_BOTTLENECK',
      severity: gap >= 38 ? 'high' : 'moderate',
      title: 'GPU Bottleneck for High-Tier CPU',
      explanation: `${cpu.name} (score ${components.cpu}) vastly outpaces ${gpu.name} (score ${components.gpu}). Compiling and multithreaded workstation apps will fly, but 3D gaming and GPU rendering are capped by the GPU's shader throughput and ${gpu.vramGB ?? 4}GB VRAM.`,
      recommendation:
        'Upgrade to an 8GB+ or 12GB GPU if gaming or GPU compute is a primary goal for this build.',
    });
  }

  // 4. Low RAM Capacity or Workstation Memory Pressure
  if (ram) {
    const ramGb = ram.ramCapacityGB ?? 0;
    if (ramGb > 0 && ramGb < 16) {
      findings.push({
        code: 'LOW_RAM_CAPACITY',
        severity: 'high',
        title: 'Low Memory Capacity (< 16GB RAM)',
        explanation: `With only ${ramGb}GB of RAM, the OS, browser tabs, and modern apps will quickly exhaust physical memory and spill into disk swap space, causing severe stutters.`,
        recommendation: 'Upgrade to at least 16GB of dual-channel RAM.',
      });
    } else if (
      ramGb === 16 &&
      (components.cpu >= 80 || components.gpu >= 85)
    ) {
      findings.push({
        code: 'RAM_WORKSTATION_LIMIT',
        severity: 'moderate',
        title: '16GB RAM Headroom on High-End Rig',
        explanation: `16GB RAM handles most 1080p games well, but pairing a high-tier CPU/GPU with 16GB can limit heavy compile jobs, Docker containers, VMs, or 4K video timelines before your processor reaches full utilization.`,
        recommendation:
          'Consider a 32GB kit to match the compute headroom of your CPU and GPU.',
      });
    }
  }

  // 5. SATA SSD I/O Limit on Mid/High-End System
  if (
    storage?.storageInterface === 'SATA SSD' &&
    (components.cpu >= 70 || components.gpu >= 70)
  ) {
    findings.push({
      code: 'SATA_STORAGE_IO',
      severity: 'info',
      title: 'SATA III Storage Bandwidth Ceiling',
      explanation: `${storage.name} runs over SATA III (~550 MB/s max), whereas PCIe Gen4 NVMe M.2 drives reach 3,500–7,000 MB/s. Large game loads, asset streaming, and build caches will wait longer on disk I/O.`,
      recommendation:
        'Upgrade to an NVMe M.2 SSD for noticeably snappier builds and loading times.',
    });
  }

  return findings;
}

/**
 * Pure benchmark and bottleneck analysis engine for a PC build.
 */
export function runBenchmark(build: PCBuild): BenchmarkResult {
  const components: BenchmarkComponentScores = {
    cpu: getCpuPerformanceScore(build.cpu),
    gpu: getGpuPerformanceScore(build.gpu, build.cpu),
    ram: getRamPerformanceScore(build.ram),
    storage: getStoragePerformanceScore(build.storage),
  };

  // Gaming: weighted heavily on GPU/iGPU + CPU + RAM
  const rawGaming =
    components.gpu * 0.58 +
    components.cpu * 0.27 +
    components.ram * 0.1 +
    components.storage * 0.05;

  // Apply realistic damping if CPU severely trails GPU
  const cpuGapPenalty =
    build.gpu && components.gpu - components.cpu >= 25
      ? Math.round((components.gpu - components.cpu - 20) * 0.25)
      : 0;
  const gamingScore = clamp(Math.round(rawGaming - cpuGapPenalty), 0, 100);

  // Workstation / Compile: weighted heavily on CPU + RAM + Storage
  const workstationScore = clamp(
    Math.round(
      components.cpu * 0.48 +
        components.ram * 0.25 +
        components.storage * 0.17 +
        components.gpu * 0.1,
    ),
    0,
    100,
  );

  const overallScore = clamp(
    Math.round(gamingScore * 0.5 + workstationScore * 0.5),
    0,
    100,
  );

  const totalCost = calculateBuildCost(build);

  // Price-to-Performance Value Rating (points per $100 spent)
  const perfPerHundred = totalCost > 0 ? (overallScore / totalCost) * 100 : 0;
  const valueScore =
    totalCost > 0 ? clamp(Math.round(perfPerHundred * 9), 10, 100) : 0;

  const bottlenecks = detectBottlenecks(build, components);
  const isBalanced = !bottlenecks.some(
    (item) => item.severity === 'high' || item.severity === 'moderate',
  );

  return {
    gamingScore,
    gamingTier: scoreToTier(gamingScore),
    workstationScore,
    workstationTier: scoreToTier(workstationScore),
    valueScore,
    valueTier: scoreToTier(valueScore),
    overallScore,
    totalCost,
    components,
    bottlenecks,
    isBalanced,
  };
}
