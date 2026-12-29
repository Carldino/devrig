import type {
  CompatibilityIssue,
  CompatibilityResult,
  HardwarePart,
  PartCategory,
  PCBuild,
  PostCheckStep,
} from '@/types/hardware';

/** Required 20% PSU wattage headroom above estimated system TDP. */
export const PSU_HEADROOM_MULTIPLIER = 1.2;

/** Advisory threshold below which PSU headroom is considered tight (35%). */
export const PSU_COMFORTABLE_HEADROOM_MULTIPLIER = 1.35;

const ESSENTIAL_CATEGORIES: readonly PartCategory[] = [
  'case',
  'psu',
  'motherboard',
  'cpu',
  'cooler',
  'ram',
  'storage',
];

const POWER_DRAWING_CATEGORIES: readonly PartCategory[] = [
  'cpu',
  'cooler',
  'motherboard',
  'ram',
  'gpu',
  'storage',
  'case',
];

/**
 * Multiplies wattage by a headroom factor while avoiding IEEE-754 ceiling artifacts
 * (e.g., 250 * 1.2 = 300.00000000000006 -> 300 instead of 301).
 */
function ceilWattageWithMultiplier(watts: number, multiplier: number): number {
  if (watts <= 0) {
    return 0;
  }
  return Math.ceil(Math.round(watts * multiplier * 1000) / 1000);
}

/**
 * Calculates total estimated system power draw (TDP) in watts across all
 * installed non-PSU components.
 */
export function calculateTotalWattage(build: PCBuild): number {
  return POWER_DRAWING_CATEGORIES.reduce((total, category) => {
    const part = build[category];
    if (!part) {
      return total;
    }
    return total + Math.max(0, part.tdp);
  }, 0);
}

/**
 * Calculates the minimum recommended PSU wattage (system TDP + 20% headroom).
 */
export function calculateRecommendedPsuWattage(totalWattage: number): number {
  return ceilWattageWithMultiplier(totalWattage, PSU_HEADROOM_MULTIPLIER);
}

/**
 * Checks that every part placed in a build slot matches its expected category.
 */
export function checkSlotCategories(build: PCBuild): CompatibilityIssue[] {
  const issues: CompatibilityIssue[] = [];
  const allCategories: PartCategory[] = [
    'cpu',
    'cooler',
    'motherboard',
    'ram',
    'gpu',
    'storage',
    'psu',
    'case',
  ];

  for (const slot of allCategories) {
    const part = build[slot];
    if (part && part.category !== slot) {
      issues.push({
        code: 'INVALID_PART_CATEGORY',
        severity: 'error',
        categories: [slot, part.category],
        title: `Wrong Part in ${slot.toUpperCase()} Slot`,
        message: `${part.name} is a ${part.category.toUpperCase()} part and cannot be installed in the ${slot.toUpperCase()} slot.`,
        biosMessage: `POST ERR 0xFF: INVALID_SLOT_MAPPING (${part.category.toUpperCase()} IN ${slot.toUpperCase()})`,
        beepCode: 'Continuous Low Tone — Hardware Configuration Fault',
      });
    }
  }

  return issues;
}

/**
 * Checks for missing essential components: Case, PSU, Motherboard, CPU,
 * CPU Cooler, RAM, Storage, and a dedicated GPU if the CPU lacks iGPU.
 */
export function checkRequiredParts(build: PCBuild): CompatibilityIssue[] {
  const issues: CompatibilityIssue[] = [];

  const missingDefinitions: Record<
    Exclude<PartCategory, 'gpu'>,
    Omit<CompatibilityIssue, 'severity'>
  > = {
    case: {
      code: 'MISSING_CASE',
      categories: ['case'],
      title: 'Missing PC Case',
      message:
        'Install a PC case before powering on to mount the motherboard standoffs and provide airflow.',
      biosMessage:
        'CHASSIS ERR 0x00: ENCLOSURE_NOT_FOUND — BENCH INTERLOCK ACTIVE',
      beepCode: 'No Beeps — Safety Interlock',
    },
    psu: {
      code: 'MISSING_PSU',
      categories: ['psu'],
      title: 'Missing Power Supply (PSU)',
      message:
        'No power supply is installed. The motherboard and components cannot receive power.',
      biosMessage: 'POWER ERR 0x00: NO_PWR_GOOD_SIGNAL (+12V/+5V/+3.3V DEAD)',
      beepCode: 'No Beeps — System Dead (No Power)',
    },
    motherboard: {
      code: 'MISSING_MOTHERBOARD',
      categories: ['motherboard'],
      title: 'Missing Motherboard',
      message:
        'No motherboard is installed. Components require a mainboard to interconnect and execute BIOS POST.',
      biosMessage: 'POST ERR 0x00: MAINBOARD_ABSENT — SYSTEM BUS HALTED',
      beepCode: 'No Beeps — No Motherboard / Piezo Speaker',
    },
    cpu: {
      code: 'MISSING_CPU',
      categories: ['cpu'],
      title: 'Missing Processor (CPU)',
      message:
        'No CPU is seated in the motherboard socket. A processor is required to execute BIOS instructions.',
      biosMessage: 'POST ERR 0x01: CPU_NOT_DETECTED — SOCKET EMPTY',
      beepCode: '5 Short Beeps — Processor Fault',
    },
    cooler: {
      code: 'MISSING_COOLER',
      categories: ['cooler', 'cpu'],
      title: 'Critical Thermal Error — Missing CPU Cooler',
      message:
        'No CPU cooler is mounted on the processor. Without a heatsink and fan, the CPU hits thermal shutdown within seconds.',
      biosMessage:
        'THERMAL ERR 0x05: CPU_FAN_NOT_DETECTED — CRITICAL THERMAL SHUTDOWN',
      beepCode: 'Alternating High/Low Siren — Critical CPU Overheat Fault',
    },
    ram: {
      code: 'MISSING_RAM',
      categories: ['ram'],
      title: 'Missing Memory (RAM)',
      message:
        'No RAM modules detected in the DIMM slots. System memory is required to initialize BIOS and boot an OS.',
      biosMessage: 'POST ERR 0x03: NO_DRAM_DETECTED — DIMM SLOTS EMPTY',
      beepCode: '1 Long, 2 Short Beeps — Memory Missing',
    },
    storage: {
      code: 'MISSING_STORAGE',
      categories: ['storage'],
      title: 'Missing Storage Drive',
      message:
        'No SSD or NVMe drive is installed. BIOS POST cannot hand off to an operating system without bootable storage.',
      biosMessage: 'BOOT ERR 0x13: NO_BOOTABLE_STORAGE_DEVICE_FOUND',
      beepCode: '1 Short Beep — POST Complete, No Boot Media',
    },
  };

  for (const category of ESSENTIAL_CATEGORIES) {
    if (!build[category]) {
      const def = missingDefinitions[category as Exclude<PartCategory, 'gpu'>];
      issues.push({
        ...def,
        severity: 'error',
      });
    }
  }

  // Dedicated GPU is required only when the installed CPU has no integrated graphics.
  const cpu = build.cpu;
  const gpu = build.gpu;
  if (cpu && !cpu.hasIntegratedGraphics && !gpu) {
    issues.push({
      code: 'NO_VIDEO_OUTPUT',
      severity: 'error',
      categories: ['cpu', 'gpu'],
      title: 'No Video Output (Dedicated GPU Required)',
      message: `${cpu.name} does not have integrated graphics. Install a dedicated GPU or switch to a CPU with integrated graphics.`,
      biosMessage: `POST ERR 0x06: VGA_ADAPTER_NOT_FOUND (${cpu.name.toUpperCase()} HAS NO IGPU)`,
      beepCode: '1 Long, 3 Short Beeps — Video / GPU Fault',
    });
  }

  return issues;
}

/**
 * Checks whether the installed CPU socket matches the motherboard socket.
 */
export function checkCpuMotherboardSocket(
  cpu: HardwarePart | null | undefined,
  motherboard: HardwarePart | null | undefined,
): CompatibilityIssue | null {
  if (!cpu || !motherboard || !cpu.socket || !motherboard.socket) {
    return null;
  }

  if (cpu.socket === motherboard.socket) {
    return null;
  }

  return {
    code: 'CPU_SOCKET_MISMATCH',
    severity: 'error',
    categories: ['cpu', 'motherboard'],
    title: 'CPU & Motherboard Socket Mismatch',
    message: `${cpu.name} uses socket ${cpu.socket}, which is physically and electrically incompatible with ${motherboard.name} (socket ${motherboard.socket}).`,
    biosMessage: `POST ERR 0x02: CPU_SOCKET_MISMATCH (CPU=${cpu.socket}, BOARD=${motherboard.socket})`,
    beepCode: 'Continuous Rapid Beeps — Critical CPU / Socket Error',
  };
}

/**
 * Checks whether the installed CPU cooler can dissipate the CPU's rated TDP.
 */
export function checkCpuCoolerThermal(
  cpu: HardwarePart | null | undefined,
  cooler: HardwarePart | null | undefined,
): CompatibilityIssue | null {
  if (!cpu || !cooler || cooler.maxTdpSupport === undefined) {
    return null;
  }

  if (cooler.maxTdpSupport >= cpu.tdp) {
    return null;
  }

  return {
    code: 'COOLER_INSUFFICIENT_TDP',
    severity: 'error',
    categories: ['cooler', 'cpu'],
    title: 'Overheat Halt — Insufficient CPU Cooler Capacity',
    message: `${cooler.name} only dissipates up to ${cooler.maxTdpSupport}W TDP, which is insufficient for ${cpu.name} (${cpu.tdp}W TDP). Upgrade to a tower air cooler or AIO liquid cooler to prevent thermal shutdown.`,
    biosMessage: `THERMAL ERR 0x07: CPU_OVERTEMP_HALT (COOLER ${cooler.maxTdpSupport}W < CPU ${cpu.tdp}W TDP)`,
    beepCode: 'Alternating High/Low Siren — Thermal Overheat Shutdown',
  };
}

/**
 * Checks whether the installed RAM DDR generation matches the motherboard DIMM type.
 */
export function checkRamMotherboardType(
  ram: HardwarePart | null | undefined,
  motherboard: HardwarePart | null | undefined,
): CompatibilityIssue | null {
  if (!ram || !motherboard || !ram.ramType || !motherboard.ramType) {
    return null;
  }

  if (ram.ramType === motherboard.ramType) {
    return null;
  }

  return {
    code: 'RAM_TYPE_MISMATCH',
    severity: 'error',
    categories: ['ram', 'motherboard'],
    title: 'RAM & Motherboard DDR Type Mismatch',
    message: `${ram.name} is ${ram.ramType}, but ${motherboard.name} only supports ${motherboard.ramType} memory. The notch placement will not fit.`,
    biosMessage: `POST ERR 0x04: DRAM_STANDARD_MISMATCH (DIMM=${ram.ramType}, BOARD=${motherboard.ramType})`,
    beepCode: '3 Short Beeps — Base 64K Memory Fault',
  };
}

/**
 * Checks whether the PC case supports the installed motherboard's form factor.
 */
export function checkCaseMotherboardFormFactor(
  pcCase: HardwarePart | null | undefined,
  motherboard: HardwarePart | null | undefined,
): CompatibilityIssue | null {
  if (
    !pcCase ||
    !motherboard ||
    !motherboard.formFactor ||
    !pcCase.supportedFormFactors ||
    pcCase.supportedFormFactors.length === 0
  ) {
    return null;
  }

  if (pcCase.supportedFormFactors.includes(motherboard.formFactor)) {
    return null;
  }

  const supportedList = pcCase.supportedFormFactors.join(', ');

  return {
    code: 'FORM_FACTOR_MISMATCH',
    severity: 'error',
    categories: ['case', 'motherboard'],
    title: 'Physical Form Factor Mismatch',
    message: `${motherboard.name} is a ${motherboard.formFactor} board, which physically will not fit inside ${pcCase.name} (supports ${supportedList} only).`,
    biosMessage: `CHASSIS ERR 0x08: FORM_FACTOR_MISMATCH (BOARD=${motherboard.formFactor}, CASE=[${supportedList}])`,
    beepCode: 'No Beeps — Mechanical Clearance Failure',
  };
}

/**
 * Validates that the installed PSU wattage covers total system TDP plus 20% headroom.
 * Also returns a non-blocking warning if headroom is valid (>= 20%) but tight (< 35%).
 */
export function checkPsuWattage(
  psu: HardwarePart | null | undefined,
  totalWattage: number,
): { error: CompatibilityIssue | null; warning: CompatibilityIssue | null } {
  if (!psu) {
    return { error: null, warning: null };
  }

  const psuWattage = psu.wattage ?? 0;
  const recommendedWattage = calculateRecommendedPsuWattage(totalWattage);

  if (psuWattage < recommendedWattage) {
    return {
      error: {
        code: 'PSU_UNDERPOWERED',
        severity: 'error',
        categories: ['psu'],
        title: 'Insufficient Power Supply Wattage',
        message: `${psu.name} (${psuWattage}W) cannot safely power this build. Estimated system load is ${totalWattage}W, requiring at least ${recommendedWattage}W (includes 20% headroom).`,
        biosMessage: `POWER ERR 0x09: OCP_SHUTDOWN — PSU ${psuWattage}W < REQUIRED ${recommendedWattage}W (TDP ${totalWattage}W + 20%)`,
        beepCode: 'Repeating Short Beeps — Power Supply Overload',
      },
      warning: null,
    };
  }

  const comfortableWattage = ceilWattageWithMultiplier(
    totalWattage,
    PSU_COMFORTABLE_HEADROOM_MULTIPLIER,
  );

  if (totalWattage > 0 && psuWattage < comfortableWattage) {
    return {
      error: null,
      warning: {
        code: 'PSU_HEADROOM_TIGHT',
        severity: 'warning',
        categories: ['psu'],
        title: 'Tight PSU Power Headroom',
        message: `${psu.name} (${psuWattage}W) meets the minimum ${recommendedWattage}W requirement for a ${totalWattage}W load, but leaves limited room for transient spikes or future upgrades.`,
        biosMessage: `POWER WARN 0x19: PSU_HEADROOM_TIGHT (${psuWattage}W SUPPLY / ${totalWattage}W LOAD)`,
        beepCode: '1 Short Beep — POST OK (Advisory Warning)',
      },
    };
  }

  return { error: null, warning: null };
}

/**
 * Produces educational, non-blocking warnings for valid but noteworthy configurations.
 */
export function checkBuildWarnings(build: PCBuild): CompatibilityIssue[] {
  const warnings: CompatibilityIssue[] = [];

  if (build.cpu?.hasIntegratedGraphics && build.gpu) {
    warnings.push({
      code: 'IGPU_WITH_DEDICATED_GPU',
      severity: 'warning',
      categories: ['cpu', 'gpu'],
      title: 'Dedicated GPU + Integrated Graphics Detected',
      message: `Both ${build.cpu.name} (iGPU) and ${build.gpu.name} are installed. Remember to connect your display cable directly to the dedicated GPU rather than the motherboard I/O.`,
      biosMessage: `POST INFO 0x20: PRIMARY_DISPLAY_SWITCHED_TO_PCIE_GPU (${build.gpu.name.toUpperCase()})`,
      beepCode: '1 Short Beep — POST OK',
    });
  }

  return warnings;
}

/**
 * Generates an ordered BIOS POST diagnostic trace for rendering in the
 * boot terminal screen.
 */
function buildPostSequence(
  build: PCBuild,
  errors: CompatibilityIssue[],
  warnings: CompatibilityIssue[],
  totalWattage: number,
  recommendedPsuWattage: number,
): PostCheckStep[] {
  const hasError = (code: CompatibilityIssue['code']) =>
    errors.some((issue) => issue.code === code);
  const hasWarning = (code: CompatibilityIssue['code']) =>
    warnings.some((issue) => issue.code === code);

  const steps: PostCheckStep[] = [];

  // 1. Power Rail Check
  if (hasError('MISSING_PSU')) {
    steps.push({
      step: '01',
      label: 'POWER_GOOD_RAIL',
      status: 'FAIL',
      detail: 'No PSU installed — +12V/+5V/+3.3V rails dead.',
    });
  } else if (hasError('PSU_UNDERPOWERED')) {
    steps.push({
      step: '01',
      label: 'POWER_GOOD_RAIL',
      status: 'FAIL',
      detail: `${build.psu?.wattage ?? 0}W PSU overloaded (need >= ${recommendedPsuWattage}W for ${totalWattage}W TDP).`,
    });
  } else if (hasWarning('PSU_HEADROOM_TIGHT')) {
    steps.push({
      step: '01',
      label: 'POWER_GOOD_RAIL',
      status: 'WARN',
      detail: `${build.psu?.wattage ?? 0}W PSU active for ${totalWattage}W load (tight headroom).`,
    });
  } else {
    steps.push({
      step: '01',
      label: 'POWER_GOOD_RAIL',
      status: 'PASS',
      detail: `${build.psu?.wattage ?? 0}W PSU nominal (${totalWattage}W estimated load, >= ${recommendedPsuWattage}W required).`,
    });
  }

  // 2. Chassis & Mainboard Check
  if (hasError('MISSING_CASE') || hasError('MISSING_MOTHERBOARD')) {
    steps.push({
      step: '02',
      label: 'CHASSIS_MAINBOARD',
      status: 'FAIL',
      detail: hasError('MISSING_MOTHERBOARD')
        ? 'Mainboard not detected.'
        : 'Chassis enclosure not detected.',
    });
  } else if (hasError('FORM_FACTOR_MISMATCH')) {
    steps.push({
      step: '02',
      label: 'CHASSIS_MAINBOARD',
      status: 'FAIL',
      detail: `${build.motherboard?.formFactor} board does not fit ${build.case?.name} (${build.case?.supportedFormFactors?.join('/') ?? 'N/A'}).`,
    });
  } else {
    steps.push({
      step: '02',
      label: 'CHASSIS_MAINBOARD',
      status: 'PASS',
      detail: `${build.motherboard?.name} (${build.motherboard?.formFactor}) mounted in ${build.case?.name}.`,
    });
  }

  // 3. CPU Initialization
  if (hasError('MISSING_CPU')) {
    steps.push({
      step: '03',
      label: 'CPU_INIT',
      status: 'FAIL',
      detail: 'CPU socket empty — execution halted.',
    });
  } else if (hasError('CPU_SOCKET_MISMATCH')) {
    steps.push({
      step: '03',
      label: 'CPU_INIT',
      status: 'FAIL',
      detail: `Socket mismatch: ${build.cpu?.socket} CPU in ${build.motherboard?.socket} board.`,
    });
  } else {
    steps.push({
      step: '03',
      label: 'CPU_INIT',
      status: 'PASS',
      detail: `${build.cpu?.name} (${build.cpu?.socket}) initialized.`,
    });
  }

  // 4. CPU Cooler & Thermal Sensor Check
  if (hasError('MISSING_COOLER')) {
    steps.push({
      step: '04',
      label: 'CPU_THERMAL',
      status: 'FAIL',
      detail: 'No CPU cooler detected — critical thermal interlock tripped.',
    });
  } else if (hasError('COOLER_INSUFFICIENT_TDP')) {
    steps.push({
      step: '04',
      label: 'CPU_THERMAL',
      status: 'FAIL',
      detail: `${build.cooler?.name} (${build.cooler?.maxTdpSupport}W max) insufficient for ${build.cpu?.tdp}W CPU.`,
    });
  } else {
    steps.push({
      step: '04',
      label: 'CPU_THERMAL',
      status: 'PASS',
      detail: `${build.cooler?.name} active (rated ${build.cooler?.maxTdpSupport ?? '?'}W >= ${build.cpu?.tdp ?? 0}W CPU TDP).`,
    });
  }

  // 5. Memory Training
  if (hasError('MISSING_RAM')) {
    steps.push({
      step: '05',
      label: 'DRAM_TRAINING',
      status: 'FAIL',
      detail: 'No DIMM modules detected.',
    });
  } else if (hasError('RAM_TYPE_MISMATCH')) {
    steps.push({
      step: '05',
      label: 'DRAM_TRAINING',
      status: 'FAIL',
      detail: `Incompatible memory: ${build.ram?.ramType} module on ${build.motherboard?.ramType} board.`,
    });
  } else {
    steps.push({
      step: '05',
      label: 'DRAM_TRAINING',
      status: 'PASS',
      detail: `${build.ram?.name} (${build.ram?.ramType}) verified.`,
    });
  }

  // 6. Video Output
  if (hasError('MISSING_CPU') && !build.gpu) {
    steps.push({
      step: '06',
      label: 'VGA_DISPLAY_INIT',
      status: 'SKIP',
      detail: 'Skipped — awaiting CPU installation.',
    });
  } else if (hasError('NO_VIDEO_OUTPUT')) {
    steps.push({
      step: '06',
      label: 'VGA_DISPLAY_INIT',
      status: 'FAIL',
      detail: `No video output: ${build.cpu?.name} lacks iGPU and no GPU is installed.`,
    });
  } else if (build.gpu) {
    steps.push({
      step: '06',
      label: 'VGA_DISPLAY_INIT',
      status: hasWarning('IGPU_WITH_DEDICATED_GPU') ? 'WARN' : 'PASS',
      detail: `PCIe display adapter active: ${build.gpu.name}.`,
    });
  } else {
    steps.push({
      step: '06',
      label: 'VGA_DISPLAY_INIT',
      status: 'PASS',
      detail: `Integrated graphics active via ${build.cpu?.name}.`,
    });
  }

  // 7. Storage & Boot Handoff
  if (hasError('MISSING_STORAGE')) {
    steps.push({
      step: '07',
      label: 'STORAGE_ENUM',
      status: 'FAIL',
      detail: 'No NVMe or SATA boot drive detected.',
    });
  } else {
    steps.push({
      step: '07',
      label: 'STORAGE_ENUM',
      status: 'PASS',
      detail: `${build.storage?.name} (${build.storage?.storageInterface}) ready.`,
    });
  }

  return steps;
}

/**
 * Runs the full hardware compatibility and BIOS POST validation suite on a PC build.
 */
export function validateBuild(build: PCBuild): CompatibilityResult {
  const errors: CompatibilityIssue[] = [];
  const warnings: CompatibilityIssue[] = [];

  const totalWattage = calculateTotalWattage(build);
  const recommendedPsuWattage = calculateRecommendedPsuWattage(totalWattage);
  const psuWattage = build.psu?.wattage ?? 0;

  // 1. Validate category slot integrity
  errors.push(...checkSlotCategories(build));

  // 2. Validate required parts & video output requirement
  errors.push(...checkRequiredParts(build));

  // 3. Validate CPU <-> Motherboard socket compatibility
  const socketIssue = checkCpuMotherboardSocket(build.cpu, build.motherboard);
  if (socketIssue) {
    errors.push(socketIssue);
  }

  // 4. Validate CPU Cooler thermal dissipation capacity
  const coolerIssue = checkCpuCoolerThermal(build.cpu, build.cooler);
  if (coolerIssue) {
    errors.push(coolerIssue);
  }

  // 5. Validate RAM <-> Motherboard DDR generation compatibility
  const ramIssue = checkRamMotherboardType(build.ram, build.motherboard);
  if (ramIssue) {
    errors.push(ramIssue);
  }

  // 6. Validate Case <-> Motherboard form factor clearance
  const formFactorIssue = checkCaseMotherboardFormFactor(
    build.case,
    build.motherboard,
  );
  if (formFactorIssue) {
    errors.push(formFactorIssue);
  }

  // 7. Validate PSU wattage against total TDP + 20% headroom
  const psuCheck = checkPsuWattage(build.psu, totalWattage);
  if (psuCheck.error) {
    errors.push(psuCheck.error);
  }
  if (psuCheck.warning) {
    warnings.push(psuCheck.warning);
  }

  // 8. Collect advisory warnings
  warnings.push(...checkBuildWarnings(build));

  const postSequence = buildPostSequence(
    build,
    errors,
    warnings,
    totalWattage,
    recommendedPsuWattage,
  );

  return {
    isBootable: errors.length === 0,
    errors,
    warnings,
    totalWattage,
    recommendedPsuWattage,
    psuWattage,
    postSequence,
  };
}
