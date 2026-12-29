import { isValidIp } from '@/engine/network/ipv4';
import { getActiveLinks, simulatePing } from '@/engine/network/simulator';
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
        detail: `Required Cat6A link not patched yet`,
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

    case 'valid_dns': {
      const deviceId = objective.deviceId ?? 'pc-01';
      const portId = objective.portId ?? 'eth0';
      const iface = topology.devices[deviceId]?.interfaces[portId];
      const dnsIp = iface?.dns?.trim() ?? '';

      if (!isValidIp(dnsIp)) {
        return {
          id: objective.id,
          label: objective.label,
          passed: false,
          detail: `No valid IPv4 DNS nameserver configured on ${deviceId} (${portId})`,
        };
      }

      if (objective.requireReachable !== false) {
        const reach = simulatePing(topology, deviceId, dnsIp);
        if (!reach.success) {
          return {
            id: objective.id,
            label: objective.label,
            passed: false,
            detail: `DNS ${dnsIp} is unreachable (OSI Layer ${reach.errorLayer ?? '?'})`,
          };
        }
        return {
          id: objective.id,
          label: objective.label,
          passed: true,
          detail: `DNS ${dnsIp} reachable (${reach.latencyMs}ms)`,
        };
      }

      return {
        id: objective.id,
        label: objective.label,
        passed: true,
        detail: `DNS configured (${dnsIp})`,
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
