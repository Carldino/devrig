import { describe, expect, it } from 'vitest';
import {
  cidrFromMask,
  getNetworkAddress,
  ipToInt,
  isValidIp,
  isValidSubnetMask,
  sameSubnet,
} from '@/engine/network/ipv4';
import {
  findIpConflicts,
  simulateDnsLookup,
  simulatePing,
} from '@/engine/network/simulator';
import type {
  CableLink,
  NetworkDevice,
  NetworkDeviceId,
  NetworkTopology,
} from '@/engine/network/types';

function createBaseDevices(): Record<NetworkDeviceId, NetworkDevice> {
  return {
    'pc-01': {
      id: 'pc-01',
      code: 'PC-01',
      name: 'Engineer Workstation',
      role: 'host',
      ports: [
        {
          id: 'eth0',
          label: 'eth0',
          kind: 'ethernet',
          roleHint: '1GbE NIC',
          speedMbps: 1000,
        },
      ],
      interfaces: {
        eth0: {
          ip: '192.168.1.10',
          subnetMask: '255.255.255.0',
          gateway: '192.168.1.1',
          dns: '192.168.1.50',
          mac: '02:DE:71:00:01:0A',
          dhcp: false,
        },
      },
    },
    'sw-01': {
      id: 'sw-01',
      code: 'SW-01',
      name: 'Core Managed Switch',
      role: 'switch',
      ports: Array.from({ length: 8 }, (_, idx) => ({
        id: `lan${idx + 1}`,
        label: `Gi0/${idx + 1}`,
        kind: 'ethernet' as const,
        roleHint: 'Access / Uplink Port',
        speedMbps: 1000,
      })),
      interfaces: {},
    },
    'rtr-01': {
      id: 'rtr-01',
      code: 'RTR-01',
      name: 'ISP Edge Router',
      role: 'router',
      ports: [
        {
          id: 'lan0',
          label: 'LAN0',
          kind: 'ethernet',
          roleHint: 'LAN Gateway',
          speedMbps: 1000,
        },
        {
          id: 'wan0',
          label: 'WAN0',
          kind: 'wan',
          roleHint: 'ISP Fiber Uplink',
          speedMbps: 1000,
        },
      ],
      interfaces: {
        lan0: {
          ip: '192.168.1.1',
          subnetMask: '255.255.255.0',
          gateway: '',
          dns: '8.8.8.8',
          mac: '02:DE:71:00:00:01',
          dhcp: false,
        },
        wan0: {
          ip: '203.0.113.14',
          subnetMask: '255.255.255.252',
          gateway: '203.0.113.13',
          dns: '8.8.8.8',
          mac: '02:DE:71:00:00:02',
          dhcp: false,
        },
      },
    },
    'wj-01': {
      id: 'wj-01',
      code: 'WJ-01',
      name: 'Cat6A Wall Patch Drop',
      role: 'wan_demarc',
      ports: [
        {
          id: 'drop0',
          label: 'DROP0',
          kind: 'uplink',
          roleHint: 'ISP Fiber Demarcation',
          speedMbps: 1000,
        },
      ],
      interfaces: {},
    },
    'srv-01': {
      id: 'srv-01',
      code: 'SRV-RACK-A',
      name: 'Production Server Rack',
      role: 'server',
      ports: [
        {
          id: 'eth0',
          label: 'eth0',
          kind: 'ethernet',
          roleHint: 'Internal Services NIC',
          speedMbps: 1000,
        },
      ],
      interfaces: {
        eth0: {
          ip: '192.168.1.50',
          subnetMask: '255.255.255.0',
          gateway: '192.168.1.1',
          dns: '192.168.1.1',
          mac: '02:DE:71:00:00:50',
          dhcp: false,
        },
      },
    },
  };
}

function makeLink(
  id: string,
  fromDevice: NetworkDeviceId,
  fromPort: string,
  toDevice: NetworkDeviceId,
  toPort: string,
): CableLink {
  return {
    id,
    fromDevice,
    fromPort,
    toDevice,
    toPort,
    cableType: 'cat6a',
    status: 'up',
  };
}

function createFullTopology(): NetworkTopology {
  return {
    devices: createBaseDevices(),
    links: [
      makeLink('c1', 'pc-01', 'eth0', 'sw-01', 'lan1'),
      makeLink('c2', 'srv-01', 'eth0', 'sw-01', 'lan2'),
      makeLink('c3', 'rtr-01', 'lan0', 'sw-01', 'lan3'),
      makeLink('c4', 'rtr-01', 'wan0', 'wj-01', 'drop0'),
    ],
    pcHardwareReady: true,
  };
}

describe('IPv4 & CIDR Math Helpers (ipv4.ts)', () => {
  it('validates IPv4 addresses and catches malformed typos', () => {
    expect(isValidIp('192.168.1.10')).toBe(true);
    expect(isValidIp('8.8.8.8')).toBe(true);
    expect(isValidIp('0.0.0.0')).toBe(true);

    expect(isValidIp('192.168.1.256')).toBe(false);
    expect(isValidIp('192.168.1')).toBe(false);
    expect(isValidIp('192.168.01.10')).toBe(false);
    expect(isValidIp('not-an-ip')).toBe(false);
    expect(isValidIp('')).toBe(false);
  });

  it('validates contiguous subnet masks, CIDR prefixes, and subnet membership', () => {
    expect(isValidSubnetMask('255.255.255.0')).toBe(true);
    expect(isValidSubnetMask('255.255.0.0')).toBe(true);
    expect(isValidSubnetMask('255.255.255.128')).toBe(true);

    expect(isValidSubnetMask('255.0.255.0')).toBe(false);
    expect(isValidSubnetMask('0.0.0.0')).toBe(false);
    expect(isValidSubnetMask('255.255.255.255')).toBe(false);
    expect(isValidSubnetMask('255.255.255')).toBe(false);

    expect(cidrFromMask('255.255.255.0')).toBe(24);
    expect(cidrFromMask('255.255.255.192')).toBe(26);
    expect(getNetworkAddress('192.168.1.50', '255.255.255.0')).toBe(
      '192.168.1.0',
    );
    expect(ipToInt('192.168.1.1')).toBe(0xc0a80101);
    expect(sameSubnet('192.168.1.10', '192.168.1.50', '255.255.255.0')).toBe(
      true,
    );
    expect(sameSubnet('192.168.1.10', '192.168.2.50', '255.255.255.0')).toBe(
      false,
    );
  });
});

describe('Network Packet & ICMP Ping Simulator (simulator.ts)', () => {
  it('succeeds for same-subnet LAN ping across the Core Switch (pc-01 -> sw-01 -> srv-01)', () => {
    const topology = createFullTopology();
    const res = simulatePing(topology, 'pc-01', '192.168.1.50');

    expect(res.success).toBe(true);
    expect(res.errorLayer).toBeNull();
    expect(res.hops).toEqual(['pc-01', 'sw-01', 'srv-01']);
    expect(res.ttl).toBe(64);
    expect(res.latencyMs).toBeGreaterThan(0);
  });

  it('fails with Layer 1 error when source cable is unplugged', () => {
    const topology = createFullTopology();
    topology.links = topology.links.filter((l) => l.fromDevice !== 'pc-01');

    const res = simulatePing(topology, 'pc-01', '192.168.1.50');
    expect(res.success).toBe(false);
    expect(res.errorLayer).toBe(1);
    expect(res.reason).toMatch(/Layer 1/i);
    expect(res.hops).toEqual(['pc-01']);
  });

  it('fails with Layer 3 error when on wrong subnet without a matching gateway', () => {
    const topology = createFullTopology();
    topology.devices['pc-01'].interfaces.eth0 = {
      ...topology.devices['pc-01'].interfaces.eth0,
      ip: '10.0.0.15',
      subnetMask: '255.255.255.0',
      gateway: '192.168.1.1', // outside 10.0.0.0/24!
    };

    const res = simulatePing(topology, 'pc-01', '192.168.1.50');
    expect(res.success).toBe(false);
    expect(res.errorLayer).toBe(3);
    expect(res.reason).toMatch(/Gateway/i);
  });

  it('detects duplicate IP address conflicts on the same LAN segment', () => {
    const topology = createFullTopology();
    // Duplicate SRV-RACK-A's IP on PC-01
    topology.devices['pc-01'].interfaces.eth0.ip = '192.168.1.50';

    const res = simulatePing(topology, 'pc-01', '192.168.1.1');
    expect(res.success).toBe(false);
    expect(res.errorLayer).toBe(3);
    expect(res.reason).toMatch(/Duplicate IP Conflict/i);
  });

  it('routes external ping (8.8.8.8) only when rtr-01 is patched to wj-01 and pc-01 has gateway 192.168.1.1', () => {
    // 1. Fully cabled with WAN uplink -> succeeds
    const full = createFullTopology();
    const okRes = simulatePing(full, 'pc-01', '8.8.8.8');
    expect(okRes.success).toBe(true);
    expect(okRes.errorLayer).toBeNull();
    expect(okRes.hops).toEqual(['pc-01', 'sw-01', 'rtr-01', 'wj-01']);
    expect(okRes.ttl).toBe(56);

    // 2. Unplug RTR-01 WAN0 <-> WJ-01 -> fails at Layer 1 after reaching RTR-01
    const noWan = createFullTopology();
    noWan.links = noWan.links.filter((l) => l.toDevice !== 'wj-01');
    const noWanRes = simulatePing(noWan, 'pc-01', '8.8.8.8');
    expect(noWanRes.success).toBe(false);
    expect(noWanRes.errorLayer).toBe(1);
    expect(noWanRes.hops).toEqual(['pc-01', 'sw-01', 'rtr-01']);
    expect(noWanRes.reason).toMatch(/WAN0/i);

    // 3. Remove default gateway on PC-01 -> fails at Layer 3 before leaving PC-01
    const noGw = createFullTopology();
    noGw.devices['pc-01'].interfaces.eth0.gateway = '';
    const noGwRes = simulatePing(noGw, 'pc-01', '8.8.8.8');
    expect(noGwRes.success).toBe(false);
    expect(noGwRes.errorLayer).toBe(3);
    expect(noGwRes.reason).toMatch(/No Default Gateway/i);
  });

  it('catches invalid target IP, invalid source IP, and invalid subnet mask typos', () => {
    const topology = createFullTopology();

    const badTarget = simulatePing(topology, 'pc-01', '8.8.8.999');
    expect(badTarget.success).toBe(false);
    expect(badTarget.errorLayer).toBe(3);

    topology.devices['pc-01'].interfaces.eth0.subnetMask = '255.0.255.0';
    const badMask = simulatePing(topology, 'pc-01', '192.168.1.1');
    expect(badMask.success).toBe(false);
    expect(badMask.errorLayer).toBe(3);
    expect(badMask.reason).toMatch(/subnet mask/i);
  });

  it('adds an advisory warning when PC-01 hardware build is incomplete without hard-blocking simulation', () => {
    const topology = createFullTopology();
    topology.pcHardwareReady = false;

    const res = simulatePing(topology, 'pc-01', '192.168.1.1');
    expect(res.success).toBe(true);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.warnings[0]).toMatch(/Workbench/i);
  });

  it('reports sw-01 as the halted hop when pc-01 is linked to sw-01 but rtr-01 lan0 is unplugged', () => {
    const topology = createFullTopology();
    // Unplug only rtr-01 lan0 (leave rtr-01 wan0 <-> wj-01 plugged)
    topology.links = topology.links.filter(
      (l) => !(l.fromDevice === 'rtr-01' && l.fromPort === 'lan0'),
    );

    const extRes = simulatePing(topology, 'pc-01', '8.8.8.8');
    expect(extRes.success).toBe(false);
    expect(extRes.errorLayer).toBe(1);
    expect(extRes.hops).toEqual(['pc-01', 'sw-01']);

    const gwRes = simulatePing(topology, 'pc-01', '192.168.1.1');
    expect(gwRes.success).toBe(false);
    expect(gwRes.errorLayer).toBe(1);
    expect(gwRes.hops).toEqual(['pc-01', 'sw-01']);
  });

  it('catches narrow /28 subnet mask cutting off SRV-RACK-A (.50) on the same switch while allowing gateway/WAN', () => {
    const topology = createFullTopology();
    topology.devices['pc-01'].interfaces.eth0.subnetMask = '255.255.255.240';

    const srvRes = simulatePing(topology, 'pc-01', '192.168.1.50');
    expect(srvRes.success).toBe(false);
    expect(srvRes.errorLayer).toBe(3);
    expect(srvRes.reason).toMatch(/Subnet Mask Mismatch/i);

    const wanRes = simulatePing(topology, 'pc-01', '8.8.8.8');
    expect(wanRes.success).toBe(true);
  });

  it('detects IP conflicts via findIpConflicts and clears once resolved', () => {
    const topology = createFullTopology();
    expect(findIpConflicts(topology, 'pc-01')).toHaveLength(0);

    topology.devices['pc-01'].interfaces.eth0.ip = '192.168.1.50';
    const conflicts = findIpConflicts(topology, 'pc-01');
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].conflictingDevice.id).toBe('srv-01');
  });

  it('verifies DNS server reachability and requires local lab DNS 192.168.1.50 for .local domains', () => {
    const topology = createFullTopology();

    // Local lab DNS 192.168.1.50 resolves internal .local domains
    const srvLookup = simulateDnsLookup(topology, 'pc-01', 'srv.devrig.local');
    expect(srvLookup.success).toBe(true);
    expect(srvLookup.resolvedIp).toBe('192.168.1.50');
    expect(srvLookup.authoritative).toBe(true);

    const gwLookup = simulateDnsLookup(topology, 'pc-01', 'gateway.local');
    expect(gwLookup.success).toBe(true);
    expect(gwLookup.resolvedIp).toBe('192.168.1.1');

    // Public DNS 8.8.8.8 can resolve google.com, NOT internal .local lab domains
    topology.devices['pc-01'].interfaces.eth0.dns = '8.8.8.8';
    const extWithPublic = simulateDnsLookup(topology, 'pc-01', 'google.com');
    expect(extWithPublic.success).toBe(true);
    expect(extWithPublic.resolvedIp).toBe('142.250.190.78');

    const localWithPublic = simulateDnsLookup(
      topology,
      'pc-01',
      'srv.devrig.local',
    );
    expect(localWithPublic.success).toBe(false);
    expect(localWithPublic.errorLayer).toBe(7);
    expect(localWithPublic.reason).toMatch(/192\.168\.1\.50/);

    // Unreachable DNS 192.168.99.99 fails with Layer 7 error
    topology.devices['pc-01'].interfaces.eth0.dns = '192.168.99.99';
    const unreachableDns = simulateDnsLookup(
      topology,
      'pc-01',
      'srv.devrig.local',
    );
    expect(unreachableDns.success).toBe(false);
    expect(unreachableDns.errorLayer).toBe(7);
    expect(unreachableDns.underlyingErrorLayer).toBe(3);
    expect(unreachableDns.reason).toMatch(/resolv\.conf/i);
  });
});
