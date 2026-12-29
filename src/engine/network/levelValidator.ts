import { isValidIp } from '@/engine/network/ipv4';
import {
  findIpConflicts,
  getActiveLinks,
  simulateDnsLookup,
  simulatePing,
} from '@/engine/network/simulator';
import type { CableLink, NetworkTopology } from '@/engine/network/types';
import type {
  NetworkLevel,
  NetworkObjective,
} from '@/schemas/networkLevelSchema';

export interface NetworkObjectiveCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface NetworkLevelValidationResult {
  levelId: string;
  isComplete: boolean;
  completedCount: number;
  totalCount: number;
  checks: NetworkObjectiveCheck[];
}

function matchesCableObjective(
  link: CableLink,
  obj: Extract<NetworkObjective, { type: 'cable_linked' }>,
): boolean {
  const forwardMatch =
    link.fromDevice === obj.fromDevice &&
    link.toDevice === obj.toDevice &&
    (!obj.fromPort || link.fromPort === obj.fromPort) &&
    (!obj.toPort || link.toPort === obj.toPort);

  const reverseMatch =
    link.fromDevice === obj.toDevice &&
    link.toDevice === obj.fromDevice &&
    (!obj.fromPort || link.toPort === obj.fromPort) &&
    (!obj.toPort || link.fromPort === obj.toPort);

  return forwardMatch || reverseMatch;
}

function evaluateObjective(
  objective: NetworkObjective,
  topology: NetworkTopology,
): NetworkObjectiveCheck {
  switch (objective.type) {
    case 'cable_linked': {
      const activeLinks = getActiveLinks(topology.links);
      const matched = activeLinks.find((link) =>
        matchesCableObjective(link, objective),
      );
      if (matched) {
        return {
          id: objective.id,
          label: objective.label,
          passed: true,
          detail: `Link UP (${matched.fromDevice}:${matched.fromPort} <-> ${matched.toDevice}:${matched.toPort})`,
        };
      }
      return {
        id: objective.id,
        label: objective.label,
        passed: false,
        detail: 'Required Cat6A link not patched yet',
      };
    }

    case 'ping_success': {
      const source = objective.sourceDevice ?? 'pc-01';
      const res = simulatePing(topology, source, objective.targetIp);
      return {
        id: objective.id,
        label: objective.label,
        passed: res.success,
        detail: res.success
          ? `Reply from ${res.targetIp} (${res.latencyMs}ms, TTL=${res.ttl})`
          : `OSI Layer ${res.errorLayer ?? '?'} fault: ${res.reason}`,
      };
    }

    case 'no_ip_conflict': {
      const deviceId = objective.deviceId ?? 'pc-01';
      const device = topology.devices[deviceId];
      const iface = device?.interfaces.eth0 ?? device?.interfaces.lan0;
      const ip = iface?.ip?.trim() ?? '';

      if (!isValidIp(ip)) {
        return {
          id: objective.id,
          label: objective.label,
          passed: false,
          detail: `${device?.code ?? deviceId} does not have a valid IPv4 address configured`,
        };
      }

      const conflicts = findIpConflicts(topology, deviceId);
      if (conflicts.length > 0) {
        const peerNames = conflicts
          .map((c) => `${c.conflictingDevice.code} (${c.ip})`)
          .join(', ');
        return {
          id: objective.id,
          label: objective.label,
          passed: false,
          detail: `Duplicate IP conflict with ${peerNames}`,
        };
      }

      return {
        id: objective.id,
        label: objective.label,
        passed: true,
        detail: `${device?.code ?? deviceId} holds unique IPv4 ${ip} on LAN`,
      };
    }

    case 'dns_resolves': {
      const source = objective.sourceDevice ?? 'pc-01';
      const res = simulateDnsLookup(topology, source, objective.domain);

      if (!res.success) {
        return {
          id: objective.id,
          label: objective.label,
          passed: false,
          detail: res.reason,
        };
      }

      if (objective.expectedIp && res.resolvedIp !== objective.expectedIp) {
        return {
          id: objective.id,
          label: objective.label,
          passed: false,
          detail: `Resolved ${res.domain} to ${res.resolvedIp}, expected ${objective.expectedIp}`,
        };
      }

      return {
        id: objective.id,
        label: objective.label,
        passed: true,
        detail: `${res.domain} -> ${res.resolvedIp} via DNS ${res.dnsServer}`,
      };
    }
  }
}

/**
 * Pure validator checking whether the live lab topology satisfies every
 * objective of a data-driven Network Lab ticket.
 */
export function validateNetworkLevel(
  level: NetworkLevel,
  topology: NetworkTopology,
): NetworkLevelValidationResult {
  const checks = level.objectives.map((objective) =>
    evaluateObjective(objective, topology),
  );
  const completedCount = checks.filter((c) => c.passed).length;

  return {
    levelId: level.id,
    isComplete: checks.length > 0 && completedCount === checks.length,
    completedCount,
    totalCount: checks.length,
    checks,
  };
}
