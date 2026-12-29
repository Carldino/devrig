import type {
  CompatibilityResult,
  PartCategory,
  RamType,
  StorageInterface,
} from '@/types/hardware';

export type LevelMode = 'build' | 'troubleshoot';

export type LevelDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export interface LevelRequirements {
  /**
   * Maximum allowed cost:
   * - For `build` mode: max total cost of installed parts.
   * - For `troubleshoot` mode: max net repair spend above the preset rig's value.
   */
  maxBudget: number;
  minRamGb?: number;
  requiredRamType?: RamType;
  requiresDedicatedGpu?: boolean;
  minGpuVramGb?: number;
  minStorageGb?: number;
  requiredStorageInterface?: StorageInterface;
  minCpuCores?: number;
  targetUseCase: string;
}

export type PresetPartIds = Partial<Record<PartCategory, string>>;

export interface Level {
  id: string;
  title: string;
  client: string;
  mode: LevelMode;
  difficulty: LevelDifficulty;
  description: string;
  /** Starting cash budget granted to the player when accepting this mission. */
  startingBudget: number;
  /** Pre-installed part IDs from src/data/parts.json (for troubleshoot mode). */
  presetParts?: PresetPartIds;
  requirements: LevelRequirements;
  hint?: string;
}

export interface LevelObjectiveResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface LevelValidationResult {
  levelId: string;
  isComplete: boolean;
  compatibility: CompatibilityResult;
  objectives: LevelObjectiveResult[];
  totalBuildCost: number;
  netRepairCost: number;
}
