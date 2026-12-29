export type PartCategory =
  | 'cpu'
  | 'cooler'
  | 'motherboard'
  | 'ram'
  | 'gpu'
  | 'storage'
  | 'psu'
  | 'case';

export type CpuSocket = 'AM4' | 'AM5' | 'LGA1700';

export type RamType = 'DDR4' | 'DDR5';

export type FormFactor = 'ATX' | 'mATX' | 'ITX';

export type StorageInterface = 'NVMe M.2' | 'SATA SSD';

export type PsuEfficiency = '80+ White' | '80+ Bronze' | '80+ Gold';

export type CoolerType = 'Air Cooler' | 'Dual-Tower Air' | 'AIO Liquid';

export interface HardwarePart {
  id: string;
  name: string;
  brand: string;
  category: PartCategory;
  price: number;
  description: string;
  /** Estimated power draw in watts (0 for PSUs). */
  tdp: number;
  /** Optional normalized 0-100 performance rating for benchmark scoring. */
  performanceScore?: number;

  // CPU & Motherboard specs
  socket?: CpuSocket;
  hasIntegratedGraphics?: boolean;
  cores?: number;
  clockSpeedGHz?: number;
  chipset?: string;

  // CPU Cooler specs
  maxTdpSupport?: number;
  coolerType?: CoolerType;

  // Motherboard & RAM specs
  ramType?: RamType;
  ramCapacityGB?: number;
  ramSpeedMHz?: number;

  // Motherboard & Case specs
  formFactor?: FormFactor;
  supportedFormFactors?: FormFactor[];

  // GPU specs
  vramGB?: number;

  // Storage specs
  storageCapacityGB?: number;
  storageInterface?: StorageInterface;

  // PSU specs
  wattage?: number;
  efficiencyRating?: PsuEfficiency;
}

export type PCBuild = Partial<Record<PartCategory, HardwarePart | null>>;

export type IssueSeverity = 'error' | 'warning';

export type CompatibilityIssueCode =
  | 'MISSING_CASE'
  | 'MISSING_PSU'
  | 'MISSING_MOTHERBOARD'
  | 'MISSING_CPU'
  | 'MISSING_COOLER'
  | 'MISSING_RAM'
  | 'MISSING_STORAGE'
  | 'NO_VIDEO_OUTPUT'
  | 'CPU_SOCKET_MISMATCH'
  | 'COOLER_INSUFFICIENT_TDP'
  | 'RAM_TYPE_MISMATCH'
  | 'FORM_FACTOR_MISMATCH'
  | 'PSU_UNDERPOWERED'
  | 'INVALID_PART_CATEGORY'
  | 'PSU_HEADROOM_TIGHT'
  | 'IGPU_WITH_DEDICATED_GPU';

export interface CompatibilityIssue {
  code: CompatibilityIssueCode;
  severity: IssueSeverity;
  categories: PartCategory[];
  title: string;
  message: string;
  /** Structured BIOS POST terminal message for the boot log. */
  biosMessage: string;
  /** Realistic BIOS audio beep code pattern. */
  beepCode: string;
}

export type PostCheckStatus = 'PASS' | 'FAIL' | 'WARN' | 'SKIP';

export interface PostCheckStep {
  step: string;
  label: string;
  status: PostCheckStatus;
  detail: string;
}

export interface CompatibilityResult {
  isBootable: boolean;
  errors: CompatibilityIssue[];
  warnings: CompatibilityIssue[];
  totalWattage: number;
  recommendedPsuWattage: number;
  psuWattage: number;
  postSequence: PostCheckStep[];
}
