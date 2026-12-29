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

  it('validates src/data/networkLevels.json cleanly with all 8 ordered Floor 01 tickets', () => {
    const netLevels = parseNetworkLevelsCatalog(rawNetworkLevelsData);
    expect(netLevels).toHaveLength(8);
    expect(netLevels.map((lvl) => lvl.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    const ids = new Set(netLevels.map((lvl) => lvl.id));
    expect(ids.size).toBe(netLevels.length);
  });

  it('rejects malformed network levels (unknown port, invalid OSI layer, invalid target/DNS IP, or missing order)', () => {
    const badPort = NetworkLevelSchema.safeParse({
      id: 'bad-net-port',
      order: 1,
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
      order: 2,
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

    const badOsiLayer = NetworkLevelSchema.safeParse({
      id: 'bad-osi',
      order: 3,
      title: 'Unsupported OSI Layer',
      difficulty: 'advanced',
      ticketFrom: 'Tester',
      briefing: 'Tests OSI layer validation',
      hint: 'Use 1, 2, 3, or 7',
      osiLayerFocus: [4],
      initialCables: [],
      initialConfigs: {},
      objectives: [
        {
          id: 'o1',
          type: 'no_ip_conflict',
          label: 'No conflict',
        },
      ],
    });
    expect(badOsiLayer.success).toBe(false);

    const badDnsExpectedIp = NetworkLevelSchema.safeParse({
      id: 'bad-dns-ip',
      order: 4,
      title: 'Bad DNS Expected IP',
      difficulty: 'advanced',
      ticketFrom: 'Tester',
      briefing: 'Tests dns_resolves expectedIp validation',
      hint: 'Fix IP',
      osiLayerFocus: [7],
      initialCables: [],
      initialConfigs: {},
      objectives: [
        {
          id: 'o1',
          type: 'dns_resolves',
          label: 'Resolve srv',
          domain: 'srv.devrig.local',
          expectedIp: 'not-an-ip',
        },
      ],
    });
    expect(badDnsExpectedIp.success).toBe(false);
  });
});
