import {
  cidrFromMask,
  getBroadcastAddress,
  getNetworkAddress,
  isPrivateOrLocalIp,
  isValidIp,
  isValidSubnetMask,
  sameSubnet,
} from '@/engine/network/ipv4';
import type {
  CableLink,
  InterfaceConfig,
  NetworkDevice,
  NetworkDeviceId,
  NetworkTopology,
  PingResult,
} from '@/engine/network/types';

function getPrimaryInterface(
  device: NetworkDevice,
): { portId: string; config: InterfaceConfig } | null {
  const preferredOrder = ['eth0', 'lan0'];
  for (const key of preferredOrder) {
    if (device.interfaces[key]) {
      return { portId: key, config: device.interfaces[key] };
    }
  }
  const firstEntry = Object.entries(device.interfaces)[0];
  return firstEntry ? { portId: firstEntry[0], config: firstEntry[1] } : null;
}

export function getActiveLinks(links: readonly CableLink[]): CableLink[] {
  return links.filter((link) => link.status === 'up');
}

export function getLinksForDevice(
  links: readonly CableLink[],
  deviceId: NetworkDeviceId,
  portId?: string,
): CableLink[] {
  return getActiveLinks(links).filter((link) => {
    const matchesFrom =
      link.fromDevice === deviceId && (!portId || link.fromPort === portId);
    const matchesTo =
      link.toDevice === deviceId && (!portId || link.toPort === portId);
    return matchesFrom || matchesTo;
  });
}

function getLinkPeer(
  link: CableLink,
  deviceId: NetworkDeviceId,
): { deviceId: NetworkDeviceId; portId: string } | null {
  if (link.fromDevice === deviceId) {
    return { deviceId: link.toDevice, portId: link.toPort };
  }
  if (link.toDevice === deviceId) {
    return { deviceId: link.fromDevice, portId: link.fromPort };
  }
  return null;
}

/**
 * Finds the shortest Layer 2 switching path between two devices using active cables.
 * Intermediate hops may only pass through Layer 2 switches (`role === 'switch'`).
 * Router WAN ports are excluded from LAN L2 broadcast domains.
 */
export function findLayer2Path(
  topology: NetworkTopology,
  fromDevice: NetworkDeviceId,
  toDevice: NetworkDeviceId,
): NetworkDeviceId[] | null {
  if (fromDevice === toDevice) {
    return [fromDevice];
  }

  const visited = new Set<NetworkDeviceId>([fromDevice]);
  const queue: Array<{ deviceId: NetworkDeviceId; path: NetworkDeviceId[] }> = [
    { deviceId: fromDevice, path: [fromDevice] },
  ];

  const activeLinks = getActiveLinks(topology.links);

  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const link of activeLinks) {
      const peer = getLinkPeer(link, current.deviceId);
      if (!peer) continue;

      // Keep WAN port isolated from the internal LAN L2 switching domain
      const localPort =
        link.fromDevice === current.deviceId ? link.fromPort : link.toPort;
      const currentDev = topology.devices[current.deviceId];
      const peerDev = topology.devices[peer.deviceId];
      if (!currentDev || !peerDev) continue;

      if (currentDev.role === 'router' && localPort === 'wan0') continue;
      if (peerDev.role === 'router' && peer.portId === 'wan0') continue;
      if (peerDev.role === 'wan_demarc') continue;

      if (peer.deviceId === toDevice) {
        return [...current.path, peer.deviceId];
      }

      if (!visited.has(peer.deviceId) && peerDev.role === 'switch') {
        visited.add(peer.deviceId);
        queue.push({
          deviceId: peer.deviceId,
          path: [...current.path, peer.deviceId],
        });
      }
    }
  }

  return null;
}

/**
 * Finds all devices in the same Layer 2 broadcast domain as `sourceDeviceId`.
 */
export function getBroadcastDomainPeers(
  topology: NetworkTopology,
  sourceDeviceId: NetworkDeviceId,
): Array<{ device: NetworkDevice; path: NetworkDeviceId[] }> {
  const peers: Array<{ device: NetworkDevice; path: NetworkDeviceId[] }> = [];
  for (const candidate of Object.values(topology.devices)) {
    if (candidate.id === sourceDeviceId) continue;
    const path = findLayer2Path(topology, sourceDeviceId, candidate.id);
    if (path) {
      peers.push({ device: candidate, path });
    }
  }
  return peers;
}

/**
 * Returns the L2 path to the local switch when the source host is physically
 * patched to a switch, so halted packet traces reflect where forwarding stops.
 */
function getLocalSwitchHops(
  topology: NetworkTopology,
  sourceDeviceId: NetworkDeviceId,
): NetworkDeviceId[] {
  for (const dev of Object.values(topology.devices)) {
    if (dev.role === 'switch') {
      const swPath = findLayer2Path(topology, sourceDeviceId, dev.id);
      if (swPath && swPath.length > 1) {
        return swPath;
      }
    }
  }
  return [sourceDeviceId];
}

/**
 * Checks whether a router has a physical active cable from its WAN port (`wan0`)
 * to a WAN demarcation point (`role === 'wan_demarc'`, e.g. `wj-01`).
 */
export function findRouterWanDemarc(
  topology: NetworkTopology,
  routerId: NetworkDeviceId,
): NetworkDevice | null {
  const wanLinks = getLinksForDevice(topology.links, routerId, 'wan0');
  for (const link of wanLinks) {
    const peer = getLinkPeer(link, routerId);
    if (!peer) continue;
    const peerDevice = topology.devices[peer.deviceId];
    if (peerDevice && peerDevice.role === 'wan_demarc') {
      return peerDevice;
    }
  }
  return null;
}

/**
 * Simulates an ICMP Echo Request (ping) across OSI Layers 1, 2, and 3.
 * Pure TypeScript function with zero React, Phaser, or DOM dependencies.
 */
export function simulatePing(
  topology: NetworkTopology,
  sourceDeviceId: NetworkDeviceId,
  rawTargetIp: string,
): PingResult {
  const targetIp = rawTargetIp.trim();
  const warnings: string[] = [];

  const sourceDevice = topology.devices[sourceDeviceId];
  if (!sourceDevice) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [],
      latencyMs: 0,
      ttl: 0,
      reason: `Source device "${sourceDeviceId}" was not found in the lab topology.`,
      errorLayer: 1,
      warnings,
    };
  }

  if (sourceDeviceId === 'pc-01' && topology.pcHardwareReady === false) {
    warnings.push(
      'Workbench rig PC-01 is incomplete — simulating via lab test NIC override. Complete your build on the Workbench for full hardware realism.',
    );
  }

  if (!isValidIp(targetIp)) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 3 Syntax Error: "${targetIp || '(empty)'}" is not a valid IPv4 address (expected four 0–255 octets, e.g., 192.168.1.1 or 8.8.8.8).`,
      errorLayer: 3,
      warnings,
    };
  }

  const primary = getPrimaryInterface(sourceDevice);
  if (!primary) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 3 Error: ${sourceDevice.code} has no configurable IPv4 network interface.`,
      errorLayer: 3,
      warnings,
    };
  }

  // Loopback self-test works on the local TCP/IP stack without physical cable
  if (targetIp === '127.0.0.1') {
    return {
      success: true,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0.4,
      ttl: 64,
      reason: `Loopback interface (127.0.0.1) responded locally on ${sourceDevice.code}. TCP/IP stack is healthy.`,
      errorLayer: null,
      warnings,
    };
  }

  // --- LAYER 1: Physical Cable Carrier Check ---
  const sourceLinks = getLinksForDevice(
    topology.links,
    sourceDeviceId,
    primary.portId,
  );
  if (sourceLinks.length === 0) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 1 Physical Fault (No Carrier): ${sourceDevice.code} (${primary.portId}) is unplugged. Pick up a Cat6A cable from CAB-BIN and patch ${sourceDevice.code} (${primary.portId}) to Core Switch SW-01.`,
      errorLayer: 1,
      warnings,
    };
  }

  // --- LAYER 3: Source IPv4 & Subnet Mask Validation ---
  const { ip: sourceIp, subnetMask: sourceMask, gateway: sourceGateway } =
    primary.config;

  if (!isValidIp(sourceIp)) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 3 Configuration Error: ${sourceDevice.code} (${primary.portId}) has no valid IPv4 address ("${sourceIp || 'unassigned'}"). Assign a static IP (e.g., 192.168.1.10) or enable DHCP once connected to RTR-01.`,
      errorLayer: 3,
      warnings,
    };
  }

  if (!isValidSubnetMask(sourceMask)) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 3 Subnet Mask Error: "${sourceMask || 'empty'}" on ${sourceDevice.code} is not a valid contiguous subnet mask (use e.g. 255.255.255.0).`,
      errorLayer: 3,
      warnings,
    };
  }

  const sourceNetwork = getNetworkAddress(sourceIp, sourceMask);
  const sourceBroadcast = getBroadcastAddress(sourceIp, sourceMask);
  const sourceCidr = cidrFromMask(sourceMask);

  if (sourceIp === sourceNetwork || sourceIp === sourceBroadcast) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 3 Host Address Error: ${sourceIp} is the reserved ${
        sourceIp === sourceNetwork ? 'network' : 'broadcast'
      } address for ${sourceNetwork}/${sourceCidr}. Pick a usable host IP (e.g., 192.168.1.10).`,
      errorLayer: 3,
      warnings,
    };
  }

  // Self-interface ping
  if (targetIp === sourceIp) {
    return {
      success: true,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0.6,
      ttl: 64,
      reason: `Local interface ${sourceDevice.code} (${sourceIp}/${sourceCidr}) replied to echo request.`,
      errorLayer: null,
      warnings,
    };
  }

  // --- LAYER 3 / ARP: Duplicate IP Conflict Detection on L2 Broadcast Domain ---
  const l2Peers = getBroadcastDomainPeers(topology, sourceDeviceId);
  for (const { device: peer, path } of l2Peers) {
    for (const iface of Object.values(peer.interfaces)) {
      if (isValidIp(iface.ip) && iface.ip === sourceIp) {
        return {
          success: false,
          sourceDevice: sourceDeviceId,
          targetIp,
          hops: path,
          latencyMs: 0,
          ttl: 0,
          reason: `Layer 3 Duplicate IP Conflict: ${sourceDevice.code} and ${peer.code} (${peer.name}) are both configured with ${sourceIp} on the same LAN segment. Change ${sourceDevice.code}'s IP to a unique host address (e.g., 192.168.1.10).`,
          errorLayer: 3,
          warnings,
        };
      }
    }
  }

  // --- SAME-SUBNET DIRECT LAN DELIVERY ---
  if (sameSubnet(sourceIp, targetIp, sourceMask)) {
    // Locate any device configured with targetIp
    const matchingDevices: Array<{
      device: NetworkDevice;
      portId: string;
      iface: InterfaceConfig;
    }> = [];
    for (const dev of Object.values(topology.devices)) {
      if (dev.id === sourceDeviceId) continue;
      for (const [portId, iface] of Object.entries(dev.interfaces)) {
        if (iface.ip === targetIp) {
          matchingDevices.push({ device: dev, portId, iface });
        }
      }
    }

    if (matchingDevices.length === 0) {
      return {
        success: false,
        sourceDevice: sourceDeviceId,
        targetIp,
        hops: [sourceDeviceId],
        latencyMs: 0,
        ttl: 0,
        reason: `Layer 2 ARP Timeout (Destination Host Unreachable): No device on ${sourceNetwork}/${sourceCidr} owns ${targetIp}. Check the target host IP (e.g., RTR-01 is 192.168.1.1, SRV-RACK-A is 192.168.1.50).`,
        errorLayer: 2,
        warnings,
      };
    }

    // Check if any matching target device is physically/L2 reachable
    let bestTarget = matchingDevices[0];
    let l2Path: NetworkDeviceId[] | null = null;
    for (const candidate of matchingDevices) {
      const path = findLayer2Path(topology, sourceDeviceId, candidate.device.id);
      if (path) {
        bestTarget = candidate;
        l2Path = path;
        break;
      }
    }

    if (!l2Path) {
      const haltedHops = getLocalSwitchHops(topology, sourceDeviceId);
      const targetLinks = getLinksForDevice(
        topology.links,
        bestTarget.device.id,
        bestTarget.portId,
      );
      if (targetLinks.length === 0) {
        return {
          success: false,
          sourceDevice: sourceDeviceId,
          targetIp,
          hops: haltedHops,
          latencyMs: 0,
          ttl: 0,
          reason: `Layer 1 Physical Fault: Target ${bestTarget.device.code} (${targetIp}) has no Ethernet cable plugged into ${bestTarget.portId}. Patch ${bestTarget.device.code} (${bestTarget.portId}) into Core Switch SW-01.`,
          errorLayer: 1,
          warnings,
        };
      }

      return {
        success: false,
        sourceDevice: sourceDeviceId,
        targetIp,
        hops: haltedHops,
        latencyMs: 0,
        ttl: 0,
        reason: `Layer 2 Switching Fault: ${sourceDevice.code} and ${bestTarget.device.code} (${targetIp}) are both cabled, but no Layer 2 switch path connects them. Patch both devices to SW-01.`,
        errorLayer: 2,
        warnings,
      };
    }

    // Verify return-path subnet compatibility on target host
    if (
      !isValidSubnetMask(bestTarget.iface.subnetMask) ||
      !sameSubnet(bestTarget.iface.ip, sourceIp, bestTarget.iface.subnetMask)
    ) {
      return {
        success: false,
        sourceDevice: sourceDeviceId,
        targetIp,
        hops: l2Path,
        latencyMs: 0,
        ttl: 0,
        reason: `Layer 3 Asymmetric Subnet Error: ${bestTarget.device.code} (${bestTarget.iface.ip}/${
          isValidSubnetMask(bestTarget.iface.subnetMask)
            ? cidrFromMask(bestTarget.iface.subnetMask)
            : '?'
        }) does not see ${sourceIp} on its local subnet and cannot return the ICMP Echo Reply.`,
        errorLayer: 3,
        warnings,
      };
    }

    const latencyMs = Number((0.8 + (l2Path.length - 1) * 1.1).toFixed(1));
    return {
      success: true,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: l2Path,
      latencyMs,
      ttl: 64,
      reason: `LAN Echo Reply from ${bestTarget.device.code} (${targetIp}) via ${l2Path.join(
        ' -> ',
      )} (same subnet ${sourceNetwork}/${sourceCidr}).`,
      errorLayer: null,
      warnings,
    };
  }

  // --- OFF-SUBNET / EXTERNAL ROUTING VIA DEFAULT GATEWAY ---
  if (!isValidIp(sourceGateway)) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 3 Routing Error (No Default Gateway): ${targetIp} is outside ${sourceDevice.code}'s local subnet (${sourceNetwork}/${sourceCidr}), and no valid Default Gateway is configured. Set Gateway to 192.168.1.1.`,
      errorLayer: 3,
      warnings,
    };
  }

  if (!sameSubnet(sourceIp, sourceGateway, sourceMask)) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 3 Misconfigured Gateway: Default Gateway ${sourceGateway} is not reachable on ${sourceDevice.code}'s local subnet (${sourceNetwork}/${sourceCidr}). Align IP/subnet or update Gateway.`,
      errorLayer: 3,
      warnings,
    };
  }

  // Locate the router owning sourceGateway
  const gatewayRouter = Object.values(topology.devices).find(
    (dev) =>
      dev.role === 'router' &&
      Object.values(dev.interfaces).some((iface) => iface.ip === sourceGateway),
  );

  if (!gatewayRouter) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: [sourceDeviceId],
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 3 Gateway Not Found: No Layer 3 router owns ${sourceGateway}. Set ${sourceDevice.code}'s Default Gateway to RTR-01 (192.168.1.1).`,
      errorLayer: 3,
      warnings,
    };
  }

  const pathToGateway = findLayer2Path(
    topology,
    sourceDeviceId,
    gatewayRouter.id,
  );
  if (!pathToGateway) {
    const haltedHops = getLocalSwitchHops(topology, sourceDeviceId);
    const routerLanLinks = getLinksForDevice(
      topology.links,
      gatewayRouter.id,
      'lan0',
    );
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: haltedHops,
      latencyMs: 0,
      ttl: 0,
      reason:
        routerLanLinks.length === 0
          ? `Layer 1 Physical Fault: Default Gateway ${gatewayRouter.code} (${sourceGateway}) has no cable in LAN0. Patch SW-01 to ${gatewayRouter.code} (lan0).`
          : `Layer 2 Switching Fault: ${sourceDevice.code} cannot reach Default Gateway ${gatewayRouter.code} (${sourceGateway}) at Layer 2. Verify SW-01 cabling.`,
      errorLayer: routerLanLinks.length === 0 ? 1 : 2,
      warnings,
    };
  }

  // Check if targetIp is a public/external internet destination vs unroutable private IP
  const wanDemarc = findRouterWanDemarc(topology, gatewayRouter.id);

  // Check if targetIp matches the router's own WAN public IP
  const routerWanIp = gatewayRouter.interfaces.wan0?.ip;
  if (routerWanIp && targetIp === routerWanIp) {
    const latencyMs = Number((1.2 + (pathToGateway.length - 1) * 1.1).toFixed(1));
    return {
      success: true,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: pathToGateway,
      latencyMs,
      ttl: 63,
      reason: `Reply from ${gatewayRouter.code} WAN interface (${routerWanIp}) via ${pathToGateway.join(
        ' -> ',
      )}.`,
      errorLayer: null,
      warnings,
    };
  }

  if (isPrivateOrLocalIp(targetIp)) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: pathToGateway,
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 3 Destination Net Unreachable: ${gatewayRouter.code} (${sourceGateway}) has no route to private address ${targetIp}. Check that both source and target share the 192.168.1.0/24 subnet.`,
      errorLayer: 3,
      warnings,
    };
  }

  if (!wanDemarc) {
    return {
      success: false,
      sourceDevice: sourceDeviceId,
      targetIp,
      hops: pathToGateway,
      latencyMs: 0,
      ttl: 0,
      reason: `Layer 1 WAN Uplink Down: Packet reached ${gatewayRouter.code} (${sourceGateway}), but its WAN0 port is not patched to Wall Patch Drop (WJ-01). Connect RTR-01 (wan0) -> WJ-01 (drop0) to reach ${targetIp}.`,
      errorLayer: 1,
      warnings,
    };
  }

  const fullHops: NetworkDeviceId[] = [...pathToGateway, wanDemarc.id];
  const latencyMs = Number((11.4 + (fullHops.length - 1) * 1.3).toFixed(1));
  return {
    success: true,
    sourceDevice: sourceDeviceId,
    targetIp,
    hops: fullHops,
    latencyMs,
    ttl: 56,
    reason: `External ICMP Echo Reply from ${targetIp} via NAT on ${gatewayRouter.code} (${sourceGateway}) -> ${wanDemarc.code} ISP Fiber Uplink.`,
    errorLayer: null,
    warnings,
  };
}
