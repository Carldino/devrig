import { describe, expect, it } from 'vitest';
import { LAB_DEVICES, type LabDeviceId } from '@/game/types';

describe('Network Lab Device Registry (LAB_DEVICES)', () => {
  const expectedIds: LabDeviceId[] = [
    'workstation',
    'switch',
    'router',
    'wall_jack',
    'cable_box',
    'server_rack',
  ];

  it('defines complete metadata and OSI layer roles for all 6 interactive lab stations', () => {
    expect(Object.keys(LAB_DEVICES).sort()).toEqual([...expectedIds].sort());

    const seenCodes = new Set<string>();
    for (const id of expectedIds) {
      const device = LAB_DEVICES[id];
      expect(device.id).toBe(id);
      expect(device.code.length).toBeGreaterThanOrEqual(4);
      expect(seenCodes.has(device.code)).toBe(false);
      seenCodes.add(device.code);
      expect(device.summary.length).toBeGreaterThan(20);
      expect(device.osiExplanation.length).toBeGreaterThan(30);
      expect(device.specs.length).toBeGreaterThanOrEqual(3);
    }

    expect(LAB_DEVICES.router.specs.some((s) => s.value.includes('192.168.1.1'))).toBe(
      true,
    );
    expect(LAB_DEVICES.switch.osiLayer).toContain('Layer 2');
    expect(LAB_DEVICES.wall_jack.osiLayer).toContain('Layer 1');
  });
});
