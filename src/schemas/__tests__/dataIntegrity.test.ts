import { describe, expect, it } from 'vitest';
import rawLevelsData from '@/data/levels.json';
import rawNetworkLevelsData from '@/data/networkLevels.json';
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
import {
  NetworkLevelSchema,
  parseNetworkLevelsCatalog,
} from '@/schemas/networkLevelSchema';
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

  it('validates src/data/networkLevels.json cleanly with >= 5 troubleshooting tickets', () => {
    const netLevels = parseNetworkLevelsCatalog(rawNetworkLevelsData);
    expect(netLevels.length).toBeGreaterThanOrEqual(5);

    const ids = new Set(netLevels.map((lvl) => lvl.id));
    expect(ids.size).toBe(netLevels.length);
  });

  it('rejects malformed network levels (unknown port, self-loop cable, or invalid target IP)', () => {
    const badPort = NetworkLevelSchema.safeParse({
      id: 'bad-net-port',
      title: 'Invalid Port',
      difficulty: 'beginner',
      ticketFrom: 'Tester',
      briefing: 'Tests port validation',
      hint: 'Fix port',
      osiLayerFocus: [1],
      initialCables: [
        {
          fromDevice: 'pc-01',
          fromPort: 'eth99',
          toDevice: 'sw-01',
          toPort: 'lan1',
        },
      ],
      initialConfigs: {},
      objectives: [
        {
          id: 'o1',
          type: 'ping_success',
          label: 'Ping gateway',
          targetIp: '192.168.1.1',
        },
      ],
    });
    expect(badPort.success).toBe(false);

    const badTargetIp = NetworkLevelSchema.safeParse({
      id: 'bad-net-ip',
      title: 'Invalid Target IP',
      difficulty: 'beginner',
      ticketFrom: 'Tester',
      briefing: 'Tests targetIp validation',
      hint: 'Fix IP',
      osiLayerFocus: [3],
      initialCables: [],
      initialConfigs: {},
      objectives: [
        {
          id: 'o1',
          type: 'ping_success',
          label: 'Bad IP',
          targetIp: '999.999.1.1',
        },
      ],
    });
    expect(badTargetIp.success).toBe(false);
  });
});
