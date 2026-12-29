import { z } from 'zod';
import rawPartsData from '@/data/parts.json';
import type { HardwarePart } from '@/types/hardware';

export const PartCategorySchema = z.enum([
  'cpu',
  'cooler',
  'motherboard',
  'ram',
  'gpu',
  'storage',
  'psu',
  'case',
]);

export const CpuSocketSchema = z.enum(['AM4', 'AM5', 'LGA1700']);

export const RamTypeSchema = z.enum(['DDR4', 'DDR5']);

export const FormFactorSchema = z.enum(['ATX', 'mATX', 'ITX']);

export const StorageInterfaceSchema = z.enum(['NVMe M.2', 'SATA SSD']);

export const PsuEfficiencySchema = z.enum([
  '80+ White',
  '80+ Bronze',
  '80+ Gold',
]);

export const CoolerTypeSchema = z.enum([
  'Air Cooler',
  'Dual-Tower Air',
  'AIO Liquid',
]);

export const HardwarePartSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    brand: z.string().min(1),
    category: PartCategorySchema,
    price: z.number().positive(),
    description: z.string().min(1),
    tdp: z.number().min(0),
    performanceScore: z.number().min(0).max(100).optional(),

    // CPU & Motherboard specs
    socket: CpuSocketSchema.optional(),
    hasIntegratedGraphics: z.boolean().optional(),
    cores: z.number().int().positive().optional(),
    clockSpeedGHz: z.number().positive().optional(),
    chipset: z.string().min(1).optional(),

    // CPU Cooler specs
    maxTdpSupport: z.number().positive().optional(),
    coolerType: CoolerTypeSchema.optional(),

    // Motherboard & RAM specs
    ramType: RamTypeSchema.optional(),
    ramCapacityGB: z.number().positive().optional(),
    ramSpeedMHz: z.number().positive().optional(),

    // Motherboard & Case specs
    formFactor: FormFactorSchema.optional(),
    supportedFormFactors: z.array(FormFactorSchema).min(1).optional(),

    // GPU specs
    vramGB: z.number().positive().optional(),

    // Storage specs
    storageCapacityGB: z.number().positive().optional(),
    storageInterface: StorageInterfaceSchema.optional(),

    // PSU specs
    wattage: z.number().positive().optional(),
    efficiencyRating: PsuEfficiencySchema.optional(),
  })
  .strict()
  .superRefine((part, ctx) => {
    switch (part.category) {
      case 'cpu':
        if (!part.socket) {
          ctx.addIssue({
            code: 'custom',
            path: ['socket'],
            message: `CPU "${part.id}" must specify a socket`,
          });
        }
        if (typeof part.hasIntegratedGraphics !== 'boolean') {
          ctx.addIssue({
            code: 'custom',
            path: ['hasIntegratedGraphics'],
            message: `CPU "${part.id}" must specify hasIntegratedGraphics`,
          });
        }
        if (part.tdp <= 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['tdp'],
            message: `CPU "${part.id}" must have tdp > 0`,
          });
        }
        break;

      case 'cooler':
        if (!part.maxTdpSupport) {
          ctx.addIssue({
            code: 'custom',
            path: ['maxTdpSupport'],
            message: `Cooler "${part.id}" must specify maxTdpSupport`,
          });
        }
        break;

      case 'motherboard':
        if (!part.socket) {
          ctx.addIssue({
            code: 'custom',
            path: ['socket'],
            message: `Motherboard "${part.id}" must specify a socket`,
          });
        }
        if (!part.ramType) {
          ctx.addIssue({
            code: 'custom',
            path: ['ramType'],
            message: `Motherboard "${part.id}" must specify ramType`,
          });
        }
        if (!part.formFactor) {
          ctx.addIssue({
            code: 'custom',
            path: ['formFactor'],
            message: `Motherboard "${part.id}" must specify formFactor`,
          });
        }
        break;

      case 'ram':
        if (!part.ramType) {
          ctx.addIssue({
            code: 'custom',
            path: ['ramType'],
            message: `RAM "${part.id}" must specify ramType`,
          });
        }
        if (!part.ramCapacityGB) {
          ctx.addIssue({
            code: 'custom',
            path: ['ramCapacityGB'],
            message: `RAM "${part.id}" must specify ramCapacityGB`,
          });
        }
        break;

      case 'gpu':
        if (!part.vramGB) {
          ctx.addIssue({
            code: 'custom',
            path: ['vramGB'],
            message: `GPU "${part.id}" must specify vramGB`,
          });
        }
        if (part.tdp <= 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['tdp'],
            message: `GPU "${part.id}" must have tdp > 0`,
          });
        }
        break;

      case 'storage':
        if (!part.storageCapacityGB) {
          ctx.addIssue({
            code: 'custom',
            path: ['storageCapacityGB'],
            message: `Storage "${part.id}" must specify storageCapacityGB`,
          });
        }
        if (!part.storageInterface) {
          ctx.addIssue({
            code: 'custom',
            path: ['storageInterface'],
            message: `Storage "${part.id}" must specify storageInterface`,
          });
        }
        break;

      case 'psu':
        if (!part.wattage) {
          ctx.addIssue({
            code: 'custom',
            path: ['wattage'],
            message: `PSU "${part.id}" must specify wattage`,
          });
        }
        break;

      case 'case':
        if (!part.supportedFormFactors || part.supportedFormFactors.length === 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['supportedFormFactors'],
            message: `Case "${part.id}" must specify supportedFormFactors`,
          });
        }
        break;
    }
  });

export const PartsCatalogSchema = z
  .array(HardwarePartSchema)
  .min(1)
  .superRefine((parts, ctx) => {
    const seenIds = new Set<string>();
    parts.forEach((part, index) => {
      if (seenIds.has(part.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: `Duplicate hardware part id "${part.id}"`,
        });
      }
      seenIds.add(part.id);
    });
  });

export function parsePartsCatalog(data: unknown): HardwarePart[] {
  return PartsCatalogSchema.parse(data);
}

/** Validated hardware catalog parsed from src/data/parts.json at load time. */
export const VALIDATED_PARTS: HardwarePart[] = parsePartsCatalog(rawPartsData);
