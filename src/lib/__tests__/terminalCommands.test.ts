import { describe, expect, it } from 'vitest';
import type { NetworkTopology } from '@/engine/network/types';
import {
  autocompleteCommand,
  executeTerminalCommand,
  formatLineToAnsi,
} from '@/lib/terminalCommands';
import {
  createInitialLinks,
  createInitialNetworkDevices,
} from '@/store/useNetworkStore';
import type { PCBuild } from '@/types/hardware';

function createWiredTopology(): NetworkTopology {
  const devices = createInitialNetworkDevices();
  return {
    devices,
    links: [
      ...createInitialLinks(), // srv-01 <-> sw-01 (lan2)
      {
        id: 'l-pc-sw',
        fromDevice: 'pc-01',
        fromPort: 'eth0',
        toDevice: 'sw-01',
        toPort: 'lan1',
        cableType: 'cat6a',
        status: 'up',
      },
      {
        id: 'l-sw-rtr',
        fromDevice: 'sw-01',
        fromPort: 'lan3',
        toDevice: 'rtr-01',
        toPort: 'lan0',
        cableType: 'cat6a',
        status: 'up',
      },
      {
        id: 'l-rtr-wj',
        fromDevice: 'rtr-01',
        fromPort: 'wan0',
        toDevice: 'wj-01',
        toPort: 'drop0',
        cableType: 'cat6a',
        status: 'up',
      },
    ],
    pcHardwareReady: true,
  };
}

function createUnpluggedTopology(): NetworkTopology {
  return {
    devices: createInitialNetworkDevices(),
    links: [],
    pcHardwareReady: true,
  };
}

const emptyBuild: PCBuild = {};

describe('Unified Pure CLI Engine (terminalCommands.ts)', () => {
  it('prints UP and DOWN eth0 state for ip addr / ip a / ifconfig', () => {
    const wiredOut = executeTerminalCommand('ip addr', emptyBuild, {
      topology: createWiredTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');

    expect(wiredOut).toContain('state UP');
    expect(wiredOut).toContain('192.168.1.10/24');
    expect(wiredOut).toContain('02:DE:71:00:01:0A');
    expect(wiredOut).toContain('SW-01 (lan1)');

    const downOut = executeTerminalCommand('ifconfig', emptyBuild, {
      topology: createUnpluggedTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');

    expect(downOut).toContain('NO-CARRIER');
    expect(downOut).toContain('state DOWN');
  });

  it('prints local subnet and default gateway for ip route when wired, and warns when unplugged', () => {
    const wiredRoute = executeTerminalCommand('ip route', emptyBuild, {
      topology: createWiredTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');

    expect(wiredRoute).toContain('default via 192.168.1.1 dev eth0');
    expect(wiredRoute).toContain('192.168.1.0/24 dev eth0');

    const unpluggedRoute = executeTerminalCommand('ip route', emptyBuild, {
      topology: createUnpluggedTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');

    expect(unpluggedRoute).toMatch(/empty — eth0 link is DOWN/i);
  });

  it('executes ping with -c count and reports RTT/TTL on wired topologies or Layer 1 errors when unplugged', () => {
    const ok = executeTerminalCommand('ping -c 4 8.8.8.8', emptyBuild, {
      topology: createWiredTopology(),
    });
    const okText = ok.lines.map((l) => l.text).join('\n');

    expect(ok.pingResult?.success).toBe(true);
    expect(okText).toContain('icmp_seq=4');
    expect(okText).toContain('4 packets transmitted, 4 received, 0% packet loss');
    expect(okText).toContain('PC-01 -> SW-01 -> RTR-01 -> WJ-01');

    const fail = executeTerminalCommand('ping 192.168.1.50', emptyBuild, {
      topology: createUnpluggedTopology(),
    });
    const failText = fail.lines.map((l) => l.text).join('\n');

    expect(fail.pingResult?.success).toBe(false);
    expect(fail.pingResult?.errorLayer).toBe(1);
    expect(failText).toContain('[OSI LAYER 1 FAULT]');
    expect(failText).toContain('100% packet loss');
  });

  it('traces hop-by-hop paths for traceroute and halts on broken links', () => {
    const okTrace = executeTerminalCommand('traceroute 8.8.8.8', emptyBuild, {
      topology: createWiredTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');

    expect(okTrace).toContain('SW-01');
    expect(okTrace).toContain('RTR-01');
    expect(okTrace).toContain('WJ-01');
    expect(okTrace).toContain('8.8.8.8');

    // Break WAN uplink (RTR-01 -> WJ-01)
    const noWan = createWiredTopology();
    noWan.links = noWan.links.filter((l) => l.toDevice !== 'wj-01');
    const haltedTrace = executeTerminalCommand('traceroute 8.8.8.8', emptyBuild, {
      topology: noWan,
    })
      .lines.map((l) => l.text)
      .join('\n');

    expect(haltedTrace).toContain('RTR-01');
    expect(haltedTrace).toContain('[HALTED — OSI LAYER 1]');
  });

  it('lists reachable Layer 2 neighbors with arp -a and handles unplugged state', () => {
    const wiredArp = executeTerminalCommand('arp -a', emptyBuild, {
      topology: createWiredTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');

    expect(wiredArp).toContain('SRV-RACK-A');
    expect(wiredArp).toContain('192.168.1.50');
    expect(wiredArp).toContain('RTR-01');
    expect(wiredArp).toContain('192.168.1.1');

    const downArp = executeTerminalCommand('arp -a', emptyBuild, {
      topology: createUnpluggedTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');

    expect(downArp).toMatch(/no ARP entries/i);
  });

  it('reads /etc/resolv.conf and resolves lab domains via nslookup only when DNS server is reachable', () => {
    const resolv = executeTerminalCommand('cat /etc/resolv.conf', emptyBuild, {
      topology: createWiredTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');
    expect(resolv).toContain('nameserver 192.168.1.50');

    const okLookup = executeTerminalCommand(
      'nslookup srv.devrig.local',
      emptyBuild,
      { topology: createWiredTopology() },
    )
      .lines.map((l) => l.text)
      .join('\n');
    expect(okLookup).toContain('Server:   192.168.1.50');
    expect(okLookup).toContain('Address:  192.168.1.50');

    const gwLookup = executeTerminalCommand(
      'nslookup gateway.local',
      emptyBuild,
      { topology: createWiredTopology() },
    )
      .lines.map((l) => l.text)
      .join('\n');
    expect(gwLookup).toContain('Address:  192.168.1.1');

    const failLookup = executeTerminalCommand(
      'nslookup srv.devrig.local',
      emptyBuild,
      { topology: createUnpluggedTopology() },
    )
      .lines.map((l) => l.text)
      .join('\n');
    expect(failLookup).toMatch(/connection timed out/i);
    expect(failLookup).toContain('[OSI LAYER 7 / DNS ERROR]');
    expect(failLookup).toContain('OSI LAYER 1');
    expect(failLookup).toContain('/etc/resolv.conf');

    // Misconfigured unreachable DNS (192.168.99.99) -> Layer 7 DNS error + resolv.conf hint
    const badDnsTopology = createWiredTopology();
    badDnsTopology.devices['pc-01'].interfaces.eth0.dns = '192.168.99.99';
    const badDnsOut = executeTerminalCommand(
      'nslookup srv.devrig.local',
      emptyBuild,
      { topology: badDnsTopology },
    )
      .lines.map((l) => l.text)
      .join('\n');
    expect(badDnsOut).toContain('[OSI LAYER 7 / DNS ERROR]');
    expect(badDnsOut).toContain('192.168.99.99');
    expect(badDnsOut).toContain('cat /etc/resolv.conf');

    // Public DNS 8.8.8.8 cannot resolve internal .local lab domain
    const publicDnsTopology = createWiredTopology();
    publicDnsTopology.devices['pc-01'].interfaces.eth0.dns = '8.8.8.8';
    const publicLocalOut = executeTerminalCommand(
      'nslookup srv.devrig.local',
      emptyBuild,
      { topology: publicDnsTopology },
    )
      .lines.map((l) => l.text)
      .join('\n');
    expect(publicLocalOut).toContain('NXDOMAIN');
    expect(publicLocalOut).toContain('[OSI LAYER 7 / DNS ERROR]');
    expect(publicLocalOut).toContain('192.168.1.50');
  });

  it('supports ANSI formatting and Tab autocomplete for networking and basic Linux commands', () => {
    const ansi = formatLineToAnsi({ text: 'LINK UP', tone: 'accent' });
    expect(ansi).toContain('\x1b[');
    expect(ansi).toContain('LINK UP');
    expect(autocompleteCommand('trace')).toBe('traceroute ');
    expect(autocompleteCommand('nsl')).toBe('nslookup ');
    expect(autocompleteCommand('arp')).toBe('arp -a');
    expect(autocompleteCommand('pw')).toBe('pwd');
    expect(autocompleteCommand('who')).toBe('whoami');
    expect(autocompleteCommand('ho')).toBe('hostname');
    expect(autocompleteCommand('un')).toBe('uname -a');
    expect(autocompleteCommand('cl')).toBe('clear');
  });

  it('supports simulated Linux shell basics (ls, pwd, whoami, hostname, uname -a, clear) and lists them in help', () => {
    const helpOut = executeTerminalCommand('help', emptyBuild)
      .lines.map((l) => l.text)
      .join('\n');
    expect(helpOut).toContain('ls [-la] [path]');
    expect(helpOut).toContain('pwd');
    expect(helpOut).toContain('whoami');
    expect(helpOut).toContain('hostname');
    expect(helpOut).toContain('uname -a');
    expect(helpOut).toContain('clear');

    const lsOut = executeTerminalCommand('ls', emptyBuild)
      .lines.map((l) => l.text)
      .join('\n');
    expect(lsOut).toContain('README.txt');
    expect(lsOut).toContain('lab-notes.md');
    expect(lsOut).not.toContain('.bashrc');

    const lsAllOut = executeTerminalCommand('ls -la /etc', emptyBuild)
      .lines.map((l) => l.text)
      .join('\n');
    expect(lsAllOut).toContain('resolv.conf');
    expect(lsAllOut).toContain('hosts');

    const pwdOut = executeTerminalCommand('pwd', emptyBuild)
      .lines.map((l) => l.text)
      .join('\n');
    expect(pwdOut).toBe('/home/devrig');

    const whoamiOut = executeTerminalCommand('whoami', emptyBuild)
      .lines.map((l) => l.text)
      .join('\n');
    expect(whoamiOut).toBe('devrig');

    const hostOut = executeTerminalCommand('hostname', emptyBuild, {
      topology: createWiredTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');
    expect(hostOut).toBe('pc-01');

    const unameOut = executeTerminalCommand('uname -a', emptyBuild, {
      topology: createWiredTopology(),
    })
      .lines.map((l) => l.text)
      .join('\n');
    expect(unameOut).toContain('Linux pc-01 6.12.0-devrig');
    expect(unameOut).toContain('x86_64 GNU/Linux');

    const clearRes = executeTerminalCommand('clear', emptyBuild);
    expect(clearRes.action).toBe('clear');
    expect(clearRes.lines).toEqual([]);
  });
});
