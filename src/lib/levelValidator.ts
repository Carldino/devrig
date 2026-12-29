import { validateBuild } from '@/lib/compatibility';
import { VALIDATED_PARTS } from '@/schemas/hardwareSchema';
import type { HardwarePart, PartCategory, PCBuild } from '@/types/hardware';
import type {
  Level,
  LevelObjectiveResult,
  LevelValidationResult,
  PresetPartIds,
} from '@/types/level';

const DEFAULT_PARTS_CATALOG: readonly HardwarePart[] = VALIDATED_PARTS;

const ALL_CATEGORIES: readonly PartCategory[] = [
  'cpu',
  'cooler',
  'motherboard',
  'ram',
  'gpu',
  'storage',
  'psu',
  'case',
];

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

function formatStorageGb(gb: number): string {
  if (gb >= 1000 && gb % 1000 === 0) {
    return `${gb / 1000}TB`;
  }
  return `${gb}GB`;
}

/**
 * Calculates the combined price of all currently installed parts in a build.
 */
export function calculateBuildCost(build: PCBuild): number {
  return ALL_CATEGORIES.reduce((sum, category) => {
    const part = build[category];
    return sum + (part ? part.price : 0);
  }, 0);
}

/**
 * Resolves a level's preset part IDs against the parts catalog into initial
 * inventory, installed workbench slots, and baseline rig value.
 */
export function resolvePresetParts(
  presetParts: PresetPartIds | undefined,
  catalog: readonly HardwarePart[] = DEFAULT_PARTS_CATALOG,
): {
  inventory: HardwarePart[];
  installedParts: Record<PartCategory, HardwarePart | null>;
  presetCost: number;
} {
  const byId = new Map<string, HardwarePart>(
    catalog.map((part) => [part.id, part]),
  );

  const installedParts: Record<PartCategory, HardwarePart | null> = {
    cpu: null,
    cooler: null,
    motherboard: null,
    ram: null,
    gpu: null,
    storage: null,
    psu: null,
    case: null,
  };

  const inventory: HardwarePart[] = [];
  let presetCost = 0;

  if (!presetParts) {
    return { inventory, installedParts, presetCost };
  }

  for (const category of ALL_CATEGORIES) {
    const partId = presetParts[category];
    if (!partId) {
      continue;
    }
    const found = byId.get(partId);
    if (found) {
      installedParts[category] = found;
      inventory.push(found);
      presetCost += found.price;
    }
  }

  return { inventory, installedParts, presetCost };
}

/**
 * Pure validation engine that checks whether a player's build passes BIOS POST
 * AND satisfies every objective required by the active mission level.
 */
export function validateLevel(
  level: Level,
  build: PCBuild,
  catalog: readonly HardwarePart[] = DEFAULT_PARTS_CATALOG,
): LevelValidationResult {
  const compatibility = validateBuild(build);
  const totalBuildCost = calculateBuildCost(build);
  const { presetCost } = resolvePresetParts(level.presetParts, catalog);
  const netRepairCost =
    level.mode === 'troubleshoot'
      ? Math.max(0, totalBuildCost - presetCost)
      : totalBuildCost;

  const { requirements } = level;
  const objectives: LevelObjectiveResult[] = [];

  // 1. BIOS POST Compatibility Check
  objectives.push({
    id: 'bios-post',
    label: 'Pass BIOS POST check',
    passed: compatibility.isBootable,
    detail: compatibility.isBootable
      ? 'All hardware checks pass'
      : `${compatibility.errors.length} BIOS ${
          compatibility.errors.length === 1 ? 'error' : 'errors'
        } remaining`,
  });

  // 2. Budget Objective (Total Cost for Build, Net Repair Spend for Troubleshoot)
  if (level.mode === 'build') {
    const withinBudget = totalBuildCost <= requirements.maxBudget;
    objectives.push({
      id: 'budget',
      label: `Stay within ${formatCurrency(requirements.maxBudget)} budget`,
      passed: withinBudget,
      detail: `${formatCurrency(totalBuildCost)} / ${formatCurrency(requirements.maxBudget)}`,
    });
  } else {
    const withinRepairBudget = netRepairCost <= requirements.maxBudget;
    objectives.push({
      id: 'repair-budget',
      label: `Keep repair spend within ${formatCurrency(requirements.maxBudget)}`,
      passed: withinRepairBudget,
      detail: `+${formatCurrency(netRepairCost)} / ${formatCurrency(requirements.maxBudget)} repair budget`,
    });
  }

  // 3. Minimum CPU Cores (if specified)
  if (requirements.minCpuCores !== undefined) {
    const cpuCores = build.cpu?.cores ?? 0;
    objectives.push({
      id: 'min-cpu-cores',
      label: `CPU with >= ${requirements.minCpuCores} cores`,
      passed: cpuCores >= requirements.minCpuCores,
      detail: build.cpu
        ? `${cpuCores} cores (${build.cpu.name})`
        : 'No CPU installed',
    });
  }

  // 4. Minimum RAM Capacity (if specified)
  if (requirements.minRamGb !== undefined) {
    const ramGb = build.ram?.ramCapacityGB ?? 0;
    objectives.push({
      id: 'min-ram',
      label: `At least ${requirements.minRamGb}GB RAM`,
      passed: ramGb >= requirements.minRamGb,
      detail: build.ram ? `${ramGb}GB installed` : 'No RAM installed',
    });
  }

  // 5. Required RAM Generation (if specified)
  if (requirements.requiredRamType !== undefined) {
    const installedRamType = build.ram?.ramType;
    objectives.push({
      id: 'ram-type',
      label: `Use ${requirements.requiredRamType} memory`,
      passed: installedRamType === requirements.requiredRamType,
      detail: installedRamType
        ? `${installedRamType} installed`
        : 'No RAM installed',
    });
  }

  // 6. Dedicated GPU & Minimum VRAM (if specified)
  if (requirements.requiresDedicatedGpu) {
    const hasGpu = Boolean(build.gpu);
    const vramGb = build.gpu?.vramGB ?? 0;

    if (requirements.minGpuVramGb !== undefined) {
      objectives.push({
        id: 'dedicated-gpu',
        label: `Dedicated GPU with >= ${requirements.minGpuVramGb}GB VRAM`,
        passed: hasGpu && vramGb >= requirements.minGpuVramGb,
        detail: build.gpu
          ? `${vramGb}GB VRAM (${build.gpu.name})`
          : 'No dedicated GPU installed',
      });
    } else {
      objectives.push({
        id: 'dedicated-gpu',
        label: 'Dedicated GPU installed',
        passed: hasGpu,
        detail: build.gpu ? build.gpu.name : 'No dedicated GPU installed',
      });
    }
  }

  // 7. Minimum Storage Capacity (if specified)
  if (requirements.minStorageGb !== undefined) {
    const storageGb = build.storage?.storageCapacityGB ?? 0;
    objectives.push({
      id: 'min-storage',
      label: `At least ${formatStorageGb(requirements.minStorageGb)} storage`,
      passed: storageGb >= requirements.minStorageGb,
      detail: build.storage
        ? `${formatStorageGb(storageGb)} installed`
        : 'No storage installed',
    });
  }

  // 8. Required Storage Interface (if specified)
  if (requirements.requiredStorageInterface !== undefined) {
    const installedInterface = build.storage?.storageInterface;
    objectives.push({
      id: 'storage-interface',
      label: `${requirements.requiredStorageInterface} storage drive`,
      passed: installedInterface === requirements.requiredStorageInterface,
      detail: installedInterface
        ? `${installedInterface} installed`
        : 'No storage installed',
    });
  }

  const isComplete =
    compatibility.isBootable && objectives.every((obj) => obj.passed);

  return {
    levelId: level.id,
    isComplete,
    compatibility,
    objectives,
    totalBuildCost,
    netRepairCost,
  };
}
