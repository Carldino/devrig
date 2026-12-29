import { describe, expect, it } from 'vitest';
import { validateNetworkLevel } from '@/engine/network/levelValidator';
import { simulatePing } from '@/engine/network/simulator';
import { VALIDATED_NETWORK_LEVELS } from '@/schemas/networkLevelSchema';
import {
  buildTopologyForNetworkLevel,
  useNetworkStore,
} from '@/store/useNetworkStore';

function getLevelById(id: string) {
  const found = VALIDATED_NETWORK_LEVELS.find((lvl) => lvl.id === id);
  if (!found) {
    throw new Error(`Expected network level "${id}" to exist`);
  }
  return found;
}

describe('Floor 01 Network Lab Pack — 8-Ticket Validator (levelValidator.ts)', () => {
  it('seeds exactly 8 ordered Floor 01 tickets and confirms EVERY ticket starts broken (FAILS)', () => {
    expect(VALIDATED_NETWORK_LEVELS).toHaveLength(8);
    expect(VALIDATED_NETWORK_LEVELS.map((l) => l.order)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);

    for (const level of VALIDATED_NETWORK_LEVELS) {
      const { devices, links } = buildTopologyForNetworkLevel(level);
      const result = validateNetworkLevel(level, {
        devices,
        links,
        pcHardwareReady: true,
      });
      expect(
        result.isComplete,
        `Ticket #${level.order} "${level.id}" should start incomplete`,
      ).toBe(false);
    }
  });

  it('Ticket #1 (New Desk Onboarding): fails initially and passes once PC-01 eth0 is patched to SW-01', () => {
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

  it('Ticket #2 (No Internet Access): fails initially and passes once RTR-01 wan0 is patched to WJ-01 drop0', () => {
    const level = getLevelById('net-02-no-internet-wan');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    expect(
      validateNetworkLevel(level, { devices, links, pcHardwareReady: true })
        .isComplete,
    ).toBe(false);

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

  it('Ticket #3 (Double Fault Triage): halts at sw-01 after first patch and passes once both breaks are fixed', () => {
    const level = getLevelById('net-03-double-fault-triage');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    expect(
      validateNetworkLevel(level, { devices, links, pcHardwareReady: true })
        .isComplete,
    ).toBe(false);

    // Fix break #1: PC-01 -> SW-01
    links.push({
      id: 'fix-triage-1',
      fromDevice: 'pc-01',
      fromPort: 'eth0',
      toDevice: 'sw-01',
      toPort: 'lan1',
      cableType: 'cat6a',
      status: 'up',
    });

    const midPing = simulatePing(
      { devices, links, pcHardwareReady: true },
      'pc-01',
      '8.8.8.8',
    );
    expect(midPing.success).toBe(false);
    expect(midPing.errorLayer).toBe(1);
    expect(midPing.hops).toEqual(['pc-01', 'sw-01']);

    expect(
      validateNetworkLevel(level, { devices, links, pcHardwareReady: true })
        .isComplete,
    ).toBe(false);

    // Fix break #2: SW-01 -> RTR-01 (lan0)
    links.push({
      id: 'fix-triage-2',
      fromDevice: 'sw-01',
      fromPort: 'lan3',
      toDevice: 'rtr-01',
      toPort: 'lan0',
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

  it('Ticket #4 (Wrong Subnet Mystery): fails on 192.168.2.10/24 and passes once moved to 192.168.1.0/24', () => {
    const level = getLevelById('net-04-wrong-subnet');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    expect(
      validateNetworkLevel(level, { devices, links, pcHardwareReady: true })
        .isComplete,
    ).toBe(false);

    devices['pc-01'].interfaces.eth0.ip = '192.168.1.10';

    const after = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(after.isComplete).toBe(true);
  });

  it('Ticket #5 (Narrow Subnet Mask Trap): /28 cuts off .50 while reaching 8.8.8.8, passes once widened to 255.255.255.0', () => {
    const level = getLevelById('net-05-narrow-subnet-mask');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    const before = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(before.isComplete).toBe(false);
    expect(before.checks.find((c) => c.id === 'obj-mask-srv')?.passed).toBe(
      false,
    );
    expect(before.checks.find((c) => c.id === 'obj-mask-wan')?.passed).toBe(
      true,
    );

    devices['pc-01'].interfaces.eth0.subnetMask = '255.255.255.0';

    const after = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(after.isComplete).toBe(true);
  });

  it('Ticket #6 (Broken Default Gateway): LAN passes while WAN fails on .254, passes once gateway is 192.168.1.1', () => {
    const level = getLevelById('net-06-broken-gateway');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    const before = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(before.isComplete).toBe(false);
    expect(before.checks.find((c) => c.id === 'obj-gw-lan')?.passed).toBe(true);
    expect(before.checks.find((c) => c.id === 'obj-gw-wan')?.passed).toBe(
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

  it('Ticket #7 (IP Address Conflict): fails no_ip_conflict on 192.168.1.50 and passes once reassigned to a unique IP', () => {
    const level = getLevelById('net-07-ip-conflict');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    const before = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(before.isComplete).toBe(false);
    expect(
      before.checks.find((c) => c.id === 'obj-conflict-clear')?.passed,
    ).toBe(false);

    devices['pc-01'].interfaces.eth0.ip = '192.168.1.20';

    const after = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(after.isComplete).toBe(true);
  });

  it('Ticket #8 (Hostname Won\'t Resolve): fails on unreachable 192.168.99.99 and public 8.8.8.8, passes on local DNS 192.168.1.50', () => {
    const level = getLevelById('net-08-dns-wont-resolve');
    const { devices, links } = buildTopologyForNetworkLevel(level);

    const before = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(before.isComplete).toBe(false);
    expect(
      before.checks.find((c) => c.id === 'obj-dns-l3-healthy')?.passed,
    ).toBe(true);
    expect(before.checks.find((c) => c.id === 'obj-dns-srv')?.passed).toBe(
      false,
    );
    expect(before.checks.find((c) => c.id === 'obj-dns-gw')?.passed).toBe(
      false,
    );

    // Setting DNS to public 8.8.8.8 still cannot resolve internal .local lab domains
    devices['pc-01'].interfaces.eth0.dns = '8.8.8.8';
    const withPublicDns = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(withPublicDns.isComplete).toBe(false);

    // Point DNS to local lab DNS 192.168.1.50 -> passes!
    devices['pc-01'].interfaces.eth0.dns = '192.168.1.50';
    const after = validateNetworkLevel(level, {
      devices,
      links,
      pcHardwareReady: true,
    });
    expect(after.isComplete).toBe(true);
  });

  it('manages activeLabId, loadLabTicket, evaluateActiveLab, and resetToSandbox cleanly in useNetworkStore', () => {
    const store = useNetworkStore.getState();
    store.resetToSandbox();
    expect(useNetworkStore.getState().activeLabId).toBeNull();

    useNetworkStore.getState().loadLabTicket('net-08-dns-wont-resolve');
    expect(useNetworkStore.getState().activeLabId).toBe(
      'net-08-dns-wont-resolve',
    );
    expect(useNetworkStore.getState().evaluateActiveLab()?.isComplete).toBe(
      false,
    );

    useNetworkStore
      .getState()
      .updateInterfaceConfig('pc-01', 'eth0', { dns: '192.168.1.50' });
    const verified = useNetworkStore.getState().evaluateActiveLab();
    expect(verified?.isComplete).toBe(true);
    expect(useNetworkStore.getState().completedLabIds).toContain(
      'net-08-dns-wont-resolve',
    );

    useNetworkStore.getState().resetToSandbox();
    expect(useNetworkStore.getState().activeLabId).toBeNull();
    expect(useNetworkStore.getState().evaluateActiveLab()).toBeNull();
  });
});
