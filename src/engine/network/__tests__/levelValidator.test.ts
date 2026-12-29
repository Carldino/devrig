import { describe, expect, it } from 'vitest';
import { validateNetworkLevel } from '@/engine/network/levelValidator';
import { simulatePing } from '@/engine/network/simulator';
import { VALIDATED_NETWORK_LEVELS } from '@/schemas/networkLevelSchema';
import { buildTopologyForNetworkLevel } from '@/store/useNetworkStore';

function getLevelById(id: string) {
  const found = VALIDATED_NETWORK_LEVELS.find((lvl) => lvl.id === id);
  if (!found) {
    throw new Error(`Expected network level "${id}" to exist`);
  }
  return found;
}

describe('Network Lab Ticket Validator (levelValidator.ts)', () => {
  it('verifies all 5 tickets start broken (incomplete) before player fixes', () => {
    expect(VALIDATED_NETWORK_LEVELS.length).toBeGreaterThanOrEqual(5);

    for (const level of VALIDATED_NETWORK_LEVELS) {
      const { devices, links } = buildTopologyForNetworkLevel(level);
      const result = validateNetworkLevel(level, {
        devices,
        links,
        pcHardwareReady: true,
      });
      expect(
        result.isComplete,
        `Ticket "${level.id}" should start incomplete`,
      ).toBe(false);
    }
  });

  it('Ticket 1 (New Desk Onboarding): passes once PC-01 eth0 is patched to SW-01', () => {
    const level = getLevelById('net-01-desk-onboarding');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    expect(
      validateNetworkLevel(level, { devices, links, pcHardwareReady: true })
        .isComplete,
    ).toBe(false);

    links.push({
      id: 'fix-pc-sw',
      fromDevice: 'pc-01',
      fromPort: 'eth0',
      toDevice: 'sw-01',
      toPort: 'lan1',
      cableType: 'cat6a',
      status: 'up',
    });

    const after = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(after.isComplete).toBe(true);
    expect(after.completedCount).toBe(after.totalCount);
  });

  it('Ticket 2 (No Internet Access): passes once RTR-01 wan0 is patched to WJ-01 drop0', () => {
    const level = getLevelById('net-02-no-internet-wan');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    links.push({
      id: 'fix-wan',
      fromDevice: 'rtr-01',
      fromPort: 'wan0',
      toDevice: 'wj-01',
      toPort: 'drop0',
      cableType: 'cat6a',
      status: 'up',
    });

    const after = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(after.isComplete).toBe(true);
  });

  it('Ticket 3 (Wrong Subnet Mystery): passes once PC-01 IP is moved to 192.168.1.0/24', () => {
    const level = getLevelById('net-03-wrong-subnet');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    devices['pc-01'].interfaces.eth0.ip = '192.168.1.10';

    const after = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(after.isComplete).toBe(true);
  });

  it('Ticket 4 (Broken Default Gateway): passes once PC-01 gateway is updated to 192.168.1.1', () => {
    const level = getLevelById('net-04-broken-gateway');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    const before = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    // LAN ping already passes while WAN ping fails
    expect(before.checks.find((c) => c.id === 'obj-lan-ok')?.passed).toBe(true);
    expect(before.checks.find((c) => c.id === 'obj-wan-ok')?.passed).toBe(
      false,
    );

    devices['pc-01'].interfaces.eth0.gateway = '192.168.1.1';

    const after = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(after.isComplete).toBe(true);
  });

  it('Ticket 5 (IP Address Conflict): passes once PC-01 is assigned a non-colliding IP', () => {
    const level = getLevelById('net-05-ip-conflict');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    devices['pc-01'].interfaces.eth0.ip = '192.168.1.20';

    const after = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(after.isComplete).toBe(true);
  });

  it('halts packet hops at sw-01 when pc-01 is linked to sw-01 but rtr-01 lan0 is unplugged', () => {
    const level = getLevelById('net-02-no-internet-wan');
    const { devices, links } = buildTopologyForNetworkLevel(level);
    const withoutRouterLan = links.filter(
      (l) => !(l.fromDevice === 'rtr-01' || l.toDevice === 'rtr-01'),
    );

    const res = simulatePing(
      { devices, links: withoutRouterLan, pcHardwareReady: true },
      'pc-01',
      '8.8.8.8',
    );
    expect(res.success).toBe(false);
    expect(res.errorLayer).toBe(1);
    expect(res.hops).toEqual(['pc-01', 'sw-01']);
  });
});
