import { z } from 'zod';
import rawLevelsData from '@/data/levels.json';
import {
  RamTypeSchema,
  StorageInterfaceSchema,
  VALIDATED_PARTS,
} from '@/schemas/hardwareSchema';
import type { HardwarePart, PartCategory } from '@/types/hardware';
import type { Level } from '@/types/level';

export const LevelModeSchema = z.enum(['build', 'troubleshoot']);

export const LevelDifficultySchema = z.enum([
  'Beginner',
  'Intermediate',
  'Advanced',
]);

export const LevelRequirementsSchema = z
  .object({
    maxBudget: z.number().positive(),
    minRamGb: z.number().positive().optional(),
    requiredRamType: RamTypeSchema.optional(),
    requiresDedicatedGpu: z.boolean().optional(),
    minGpuVramGb: z.number().positive().optional(),
    minStorageGb: z.number().positive().optional(),
    requiredStorageInterface: StorageInterfaceSchema.optional(),
    minCpuCores: z.number().int().positive().optional(),
    targetUseCase: z.string().min(1),
  })
  .strict();

export const PresetPartIdsSchema = z
  .object({
    cpu: z.string().min(1).optional(),
    cooler: z.string().min(1).optional(),
    motherboard: z.string().min(1).optional(),
    ram: z.string().min(1).optional(),
    gpu: z.string().min(1).optional(),
    storage: z.string().min(1).optional(),
    psu: z.string().min(1).optional(),
    case: z.string().min(1).optional(),
  })
  .strict();

export const LevelSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    client: z.string().min(1),
    mode: LevelModeSchema,
    difficulty: LevelDifficultySchema,
    description: z.string().min(1),
    startingBudget: z.number().positive(),
    presetParts: PresetPartIdsSchema.optional(),
    requirements: LevelRequirementsSchema,
    hint: z.string().min(1).optional(),
  })
  .strict()
  .superRefine((level, ctx) => {
    if (level.mode === 'troubleshoot') {
      const presetEntries = level.presetParts
        ? Object.values(level.presetParts).filter(Boolean)
        : [];
      if (presetEntries.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['presetParts'],
          message: `Troubleshoot level "${level.id}" must include presetParts`,
        });
      }
    }
  });

export const LevelsCatalogSchema = z
  .array(LevelSchema)
  .min(1)
  .superRefine((levels, ctx) => {
    const seenIds = new Set<string>();
    levels.forEach((level, index) => {
      if (seenIds.has(level.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: `Duplicate level id "${level.id}"`,
        });
      }
      seenIds.add(level.id);
    });
  });

/**
 * Validates levels.json AND verifies that every referenced presetParts ID
 * exists in the validated parts catalog and matches its expected category slot.
 */
export function parseLevelsCatalog(
  data: unknown,
  partsCatalog: readonly HardwarePart[] = VALIDATED_PARTS,
): Level[] {
  const levels = LevelsCatalogSchema.parse(data);
  const partById = new Map(partsCatalog.map((part) => [part.id, part]));

  for (const level of levels) {
    if (!level.presetParts) continue;
    const entries = Object.entries(level.presetParts) as Array<
      [PartCategory, string | undefined]
    >;
    for (const [slot, partId] of entries) {
      if (!partId) continue;
      const found = partById.get(partId);
      if (!found) {
        throw new Error(
          `Level "${level.id}" references unknown preset part "${partId}" in slot "${slot}"`,
        );
      }
      if (found.category !== slot) {
        throw new Error(
          `Level "${level.id}" assigns "${partId}" (category "${found.category}") to incompatible slot "${slot}"`,
        );
      }
    }
  }

  return levels;
}

/** Validated levels catalog parsed from src/data/levels.json at load time. */
export const VALIDATED_LEVELS: Level[] = parseLevelsCatalog(
  rawLevelsData,
  VALIDATED_PARTS,
);
