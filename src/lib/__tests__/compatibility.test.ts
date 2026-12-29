import { describe, expect, it } from 'vitest';
import {
  calculateRecommendedPsuWattage,
  calculateTotalWattage,
  validateBuild,
} from '@/lib/compatibility';
import { VALIDATED_PARTS } from '@/schemas/hardwareSchema';
import { VALIDATED_LEVELS } from '@/schemas/levelSchema';
import { INITIAL_BUDGET, useGameStore } from '@/store/useGameStore';
import type { HardwarePart, PCBuild } from '@/types/hardware';

const partById = new Map<string, HardwarePart>(
  VALIDATED_PARTS.map((part) => [part.id, part]),
);

function getPart(id: string): HardwarePart {
  const found = partById.get(id);
  if (!found) {
    throw new Error(`Test fixture part "${id}" not found in parts.json`);
  }
  return found;
}

function createValidGamingBuild(): PCBuild {
  return {
    cpu: getPart('cpu-ryzen-5-5600'),
    cooler: getPart('cooler-stock-wraith'),
    motherboard: getPart('mobo-asus-tuf-b550-plus'),
    ram: getPart('ram-corsair-lpx-16-ddr4'),
    gpu: getPart('gpu-rtx-4060'),
    storage: getPart('storage-wd-sn580-1tb'),
    psu: getPart('psu-evga-500-br'),
    case: getPart('case-nzxt-h5-flow'),
  };
}

describe('Hardware Compatibility Engine (validateBuild)', () => {
  it('passes BIOS POST for a valid full discrete-GPU build and valid iGPU build', () => {
    const gamingBuild = createValidGamingBuild();
    const gamingResult = validateBuild(gamingBuild);

    expect(gamingResult.isBootable).toBe(true);
    expect(gamingResult.errors).toHaveLength(0);
    // 65 (CPU) + 3 (Cooler) + 45 (Mobo) + 6 (RAM) + 115 (GPU) + 5 (Storage) + 12 (Case) = 251W
    expect(gamingResult.totalWattage).toBe(251);
    expect(gamingResult.recommendedPsuWattage).toBe(302);
    expect(gamingResult.psuWattage).toBe(500);

    // Valid iGPU build without a dedicated GPU
    const igpuBuild: PCBuild = {
      ...gamingBuild,
      cpu: getPart('cpu-ryzen-5-5600g'),
      gpu: null,
    };
    const igpuResult = validateBuild(igpuBuild);
    expect(igpuResult.isBootable).toBe(true);
    expect(igpuResult.errors).toHaveLength(0);
  });

  it('fails BIOS POST when CPU and Motherboard sockets do not match', () => {
    const build: PCBuild = {
      ...createValidGamingBuild(),
      // AM4 CPU paired with LGA1700 Motherboard
      cpu: getPart('cpu-ryzen-5-5600'),
      motherboard: getPart('mobo-gigabyte-b760m-ds3h-ddr4'),
    };

    const result = validateBuild(build);
    expect(result.isBootable).toBe(false);

    const socketError = result.errors.find(
      (err) => err.code === 'CPU_SOCKET_MISMATCH',
    );
    expect(socketError).toBeDefined();
    expect(socketError?.biosMessage).toContain('CPU=AM4');
    expect(socketError?.biosMessage).toContain('BOARD=LGA1700');
    expect(socketError?.beepCode).toBeTruthy();
  });

  it('fails BIOS POST when RAM and Motherboard DDR generations do not match', () => {
    const build: PCBuild = {
      ...createValidGamingBuild(),
      cpu: getPart('cpu-i5-13400f'),
      motherboard: getPart('mobo-msi-pro-b760-p-ddr5'),
      // DDR4 RAM paired with DDR5 Motherboard
      ram: getPart('ram-corsair-lpx-16-ddr4'),
      psu: getPart('psu-seasonic-g12-650w'),
    };

    const result = validateBuild(build);
    expect(result.isBootable).toBe(false);
    expect(result.errors.some((err) => err.code === 'RAM_TYPE_MISMATCH')).toBe(
      true,
    );
  });

  it('fails BIOS POST when dedicated GPU is missing on a CPU without integrated graphics', () => {
    const build: PCBuild = {
      ...createValidGamingBuild(),
      cpu: getPart('cpu-ryzen-5-5600'), // hasIntegratedGraphics: false
      gpu: null,
    };

    const result = validateBuild(build);
    expect(result.isBootable).toBe(false);
    expect(result.errors.some((err) => err.code === 'NO_VIDEO_OUTPUT')).toBe(
      true,
    );
  });

  it('enforces the PSU 20% headroom rule and fails when PSU is underpowered', () => {
    // Exact boundary math check (no IEEE-754 floating-point ceiling off-by-one)
    expect(calculateRecommendedPsuWattage(250)).toBe(300);
    expect(calculateTotalWattage({})).toBe(0);

    const highPowerBuild: PCBuild = {
      ...createValidGamingBuild(),
      gpu: getPart('gpu-rx-7700-xt'), // 245W GPU -> total load 381W -> requires 458W PSU
      psu: getPart('psu-thermaltake-smart-350w'), // 350W PSU
    };

    const result = validateBuild(highPowerBuild);
    expect(result.isBootable).toBe(false);
    expect(result.recommendedPsuWattage).toBeGreaterThan(350);
    expect(result.errors.some((err) => err.code === 'PSU_UNDERPOWERED')).toBe(
      true,
    );
  });

  it('fails BIOS POST when CPU Cooler is missing or insufficient for CPU TDP', () => {
    const missingCoolerResult = validateBuild({
      ...createValidGamingBuild(),
      cooler: null,
    });
    expect(missingCoolerResult.isBootable).toBe(false);
    expect(
      missingCoolerResult.errors.some((err) => err.code === 'MISSING_COOLER'),
    ).toBe(true);

    // 125W Core i5-13600K paired with 65W stock air cooler
    const insufficientCoolerResult = validateBuild({
      ...createValidGamingBuild(),
      cpu: getPart('cpu-i5-13600k'),
      motherboard: getPart('mobo-gigabyte-b760m-ds3h-ddr4'),
      cooler: getPart('cooler-stock-wraith'),
      psu: getPart('psu-seasonic-g12-650w'),
    });
    expect(insufficientCoolerResult.isBootable).toBe(false);
    expect(
      insufficientCoolerResult.errors.some(
        (err) => err.code === 'COOLER_INSUFFICIENT_TDP',
      ),
    ).toBe(true);
  });

  it('fails BIOS POST when Motherboard form factor exceeds Case support', () => {
    // Full ATX motherboard inside mATX/ITX-only case
    const atxInMatxResult = validateBuild({
      ...createValidGamingBuild(),
      motherboard: getPart('mobo-asus-tuf-b550-plus'), // ATX
      case: getPart('case-deepcool-matrexx-40'), // ['mATX', 'ITX']
    });
    expect(atxInMatxResult.isBootable).toBe(false);
    expect(
      atxInMatxResult.errors.some((err) => err.code === 'FORM_FACTOR_MISMATCH'),
    ).toBe(true);

    // mATX motherboard inside ITX-only case
    const matxInItxResult = validateBuild({
      ...createValidGamingBuild(),
      motherboard: getPart('mobo-msi-b550m-pro-vdh'), // mATX
      case: getPart('case-nr200-itx'), // ['ITX']
    });
    expect(matxInItxResult.isBootable).toBe(false);
    expect(
      matxInItxResult.errors.some((err) => err.code === 'FORM_FACTOR_MISMATCH'),
    ).toBe(true);

    // ITX motherboard inside ITX-only case passes
    const itxInItxResult = validateBuild({
      ...createValidGamingBuild(),
      motherboard: getPart('mobo-asrock-b550m-itx'), // ITX
      case: getPart('case-nr200-itx'), // ['ITX']
    });
    expect(itxInItxResult.isBootable).toBe(true);
  });
});

describe('Zustand Game Store (useGameStore)', () => {
  it('supports buying, installing, uninstalling, selling, and mission loading', () => {
    useGameStore.getState().loadMission(null);
    expect(useGameStore.getState().budget).toBe(INITIAL_BUDGET);

    const cpu = getPart('cpu-ryzen-5-5600g');
    useGameStore.getState().buyPart(cpu);
    expect(useGameStore.getState().budget).toBe(INITIAL_BUDGET - cpu.price);
    expect(useGameStore.getState().inventory).toHaveLength(1);

    useGameStore.getState().installPart(cpu);
    expect(useGameStore.getState().installedParts.cpu?.id).toBe(cpu.id);

    // Selling the last copy refunds 100% and clears the workbench slot
    useGameStore.getState().sellPart(cpu.id);
    expect(useGameStore.getState().budget).toBe(INITIAL_BUDGET);
    expect(useGameStore.getState().installedParts.cpu).toBeNull();

    // Loading a troubleshoot mission pre-populates preset parts
    const troubleshootMission = VALIDATED_LEVELS.find(
      (lvl) => lvl.mode === 'troubleshoot',
    )!;
    useGameStore.getState().loadMission(troubleshootMission);
    expect(useGameStore.getState().activeMission?.id).toBe(
      troubleshootMission.id,
    );
    expect(useGameStore.getState().budget).toBe(
      troubleshootMission.startingBudget,
    );
    expect(useGameStore.getState().inventory.length).toBeGreaterThan(0);

    useGameStore.getState().startFreeBuild();
  });
});
