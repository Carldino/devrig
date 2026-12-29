import { describe, expect, it } from 'vitest';
import rawLevelsData from '@/data/levels.json';
import rawPartsData from '@/data/parts.json';
import {
  HardwarePartSchema,
  parsePartsCatalog,
  PartsCatalogSchema,
} from '@/schemas/hardwareSchema';
import {
  LevelSchema,
  parseLevelsCatalog,
} from '@/schemas/levelSchema';
import type { PartCategory } from '@/types/hardware';

describe('JSON Data Integrity & Zod Schema Validation', () => {
  it('validates src/data/parts.json cleanly with at least 3 options per category', () => {
    const parts = parsePartsCatalog(rawPartsData);
    expect(parts.length).toBeGreaterThanOrEqual(24);

    const categories: PartCategory[] = [
      'cpu',
      'cooler',
      'motherboard',
      'ram',
      'gpu',
      'storage',
      'psu',
      'case',
    ];

    for (const category of categories) {
      const matching = parts.filter((part) => part.category === category);
      expect(
        matching.length,
        `Expected >= 3 parts in category "${category}"`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('validates src/data/levels.json cleanly and verifies all preset part references', () => {
    const parts = parsePartsCatalog(rawPartsData);
    const levels = parseLevelsCatalog(rawLevelsData, parts);

    expect(levels.length).toBeGreaterThanOrEqual(5);
    expect(levels.some((lvl) => lvl.mode === 'build')).toBe(true);
    expect(levels.some((lvl) => lvl.mode === 'troubleshoot')).toBe(true);
  });

  it('rejects malformed hardware parts and duplicate IDs', () => {
    // CPU missing required socket & hasIntegratedGraphics
    const invalidCpu = HardwarePartSchema.safeParse({
      id: 'bad-cpu',
      name: 'Broken CPU',
      brand: 'Test',
      category: 'cpu',
      price: 100,
      description: 'Missing socket field',
      tdp: 65,
    });
    expect(invalidCpu.success).toBe(false);

    // PSU missing required wattage
    const invalidPsu = HardwarePartSchema.safeParse({
      id: 'bad-psu',
      name: 'Broken PSU',
      brand: 'Test',
      category: 'psu',
      price: 50,
      description: 'Missing wattage field',
      tdp: 0,
    });
    expect(invalidPsu.success).toBe(false);

    // Duplicate IDs in catalog
    const samplePart = (rawPartsData as unknown[])[0];
    const duplicateCatalog = PartsCatalogSchema.safeParse([
      samplePart,
      samplePart,
    ]);
    expect(duplicateCatalog.success).toBe(false);
  });

  it('rejects invalid levels or unknown presetParts references', () => {
    // Troubleshoot level missing presetParts
    const missingPresets = LevelSchema.safeParse({
      id: 'bad-troubleshoot',
      title: 'Broken Troubleshoot',
      client: 'Tester',
      mode: 'troubleshoot',
      difficulty: 'Beginner',
      description: 'No preset parts provided',
      startingBudget: 100,
      requirements: {
        maxBudget: 100,
        targetUseCase: 'Fix it',
      },
    });
    expect(missingPresets.success).toBe(false);

    // Troubleshoot level referencing a non-existent part ID
    const parts = parsePartsCatalog(rawPartsData);
    expect(() =>
      parseLevelsCatalog(
        [
          {
            id: 'unknown-part-ref',
            title: 'Unknown Preset Part',
            client: 'Tester',
            mode: 'troubleshoot',
            difficulty: 'Beginner',
            description: 'Points to fake part ID',
            startingBudget: 100,
            presetParts: {
              cpu: 'cpu-does-not-exist',
            },
            requirements: {
              maxBudget: 100,
              targetUseCase: 'Fix it',
            },
          },
        ],
        parts,
      ),
    ).toThrow(/unknown preset part/i);
  });
});
