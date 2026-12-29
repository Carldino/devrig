import { z } from 'zod';
import rawNetworkLevelsData from '@/data/networkLevels.json';
import { isValidIp } from '@/engine/network/ipv4';
import type { NetworkDeviceId } from '@/engine/network/types';

export const NetworkDeviceIdSchema = z.enum([
  'pc-01',
  'sw-01',
  'rtr-01',
  'wj-01',
  'srv-01',
]);

export const NetworkLevelDifficultySchema = z.enum([
  'beginner',
  'intermediate',
  'advanced',
]);

export const OsiLayerSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(7),
]);

const VALID_PORTS_BY_DEVICE: Record<NetworkDeviceId, readonly string[]> = {
  'pc-01': ['eth0'],
  'sw-01': ['lan1', 'lan2', 'lan3', 'lan4', 'lan5', 'lan6', 'lan7', 'lan8'],
  'rtr-01': ['lan0', 'wan0'],
  'wj-01': ['drop0'],
  'srv-01': ['eth0'],
};

const CONFIGURABLE_INTERFACES_BY_DEVICE: Record<
  NetworkDeviceId,
  readonly string[]
> = {
  'pc-01': ['eth0'],
  'sw-01': [],
  'rtr-01': ['lan0', 'wan0'],
  'wj-01': [],
  'srv-01': ['eth0'],
};

export const InitialCableSpecSchema = z
  .object({
    fromDevice: NetworkDeviceIdSchema,
    fromPort: z.string().min(1),
    toDevice: NetworkDeviceIdSchema,
    toPort: z.string().min(1),
    status: z.enum(['up', 'down']).optional(),
  })
  .strict()
  .superRefine((cable, ctx) => {
    if (cable.fromDevice === cable.toDevice) {
      ctx.addIssue({
        code: 'custom',
        path: ['toDevice'],
        message: `Cable cannot connect "${cable.fromDevice}" to itself`,
      });
    }
    if (!VALID_PORTS_BY_DEVICE[cable.fromDevice].includes(cable.fromPort)) {
      ctx.addIssue({
        code: 'custom',
        path: ['fromPort'],
        message: `Unknown port "${cable.fromPort}" on device "${cable.fromDevice}"`,
      });
    }
    if (!VALID_PORTS_BY_DEVICE[cable.toDevice].includes(cable.toPort)) {
      ctx.addIssue({
        code: 'custom',
        path: ['toPort'],
        message: `Unknown port "${cable.toPort}" on device "${cable.toDevice}"`,
      });
    }
  });

export const InitialInterfaceOverrideSchema = z
  .object({
    ip: z.string().optional(),
    subnetMask: z.string().optional(),
    gateway: z.string().optional(),
    dns: z.string().optional(),
    dhcp: z.boolean().optional(),
  })
  .strict();

const DeviceInterfaceOverridesSchema = z.record(
  z.string().min(1),
  InitialInterfaceOverrideSchema,
);

export const InitialConfigsMapSchema = z
  .object({
    'pc-01': DeviceInterfaceOverridesSchema.optional(),
    'sw-01': DeviceInterfaceOverridesSchema.optional(),
    'rtr-01': DeviceInterfaceOverridesSchema.optional(),
    'wj-01': DeviceInterfaceOverridesSchema.optional(),
    'srv-01': DeviceInterfaceOverridesSchema.optional(),
  })
  .strict()
  .superRefine((configs, ctx) => {
    for (const [devId, portMap] of Object.entries(configs) as Array<
      [NetworkDeviceId, Record<string, unknown> | undefined]
    >) {
      if (!portMap) continue;
      for (const portId of Object.keys(portMap)) {
        if (!CONFIGURABLE_INTERFACES_BY_DEVICE[devId].includes(portId)) {
          ctx.addIssue({
            code: 'custom',
            path: [devId, portId],
            message: `Device "${devId}" has no configurable IPv4 interface "${portId}"`,
          });
        }
      }
    }
  });

const CableLinkedObjectiveSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('cable_linked'),
    label: z.string().min(1),
    fromDevice: NetworkDeviceIdSchema,
    fromPort: z.string().min(1).optional(),
    toDevice: NetworkDeviceIdSchema,
    toPort: z.string().min(1).optional(),
  })
  .strict()
  .superRefine((obj, ctx) => {
    if (obj.fromDevice === obj.toDevice) {
      ctx.addIssue({
        code: 'custom',
        path: ['toDevice'],
        message: 'cable_linked objective must connect two different devices',
      });
    }
    if (
      obj.fromPort &&
      !VALID_PORTS_BY_DEVICE[obj.fromDevice].includes(obj.fromPort)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['fromPort'],
        message: `Unknown port "${obj.fromPort}" on "${obj.fromDevice}"`,
      });
    }
    if (
      obj.toPort &&
      !VALID_PORTS_BY_DEVICE[obj.toDevice].includes(obj.toPort)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['toPort'],
        message: `Unknown port "${obj.toPort}" on "${obj.toDevice}"`,
      });
    }
  });

const PingSuccessObjectiveSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('ping_success'),
    label: z.string().min(1),
    sourceDevice: NetworkDeviceIdSchema.optional(),
    targetIp: z
      .string()
      .min(1)
      .refine((ip) => isValidIp(ip), 'targetIp must be a valid IPv4 address'),
  })
  .strict();

const NoIpConflictObjectiveSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('no_ip_conflict'),
    label: z.string().min(1),
    deviceId: NetworkDeviceIdSchema.optional(),
  })
  .strict();

const DnsResolvesObjectiveSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('dns_resolves'),
    label: z.string().min(1),
    sourceDevice: NetworkDeviceIdSchema.optional(),
    domain: z.string().min(1),
    expectedIp: z
      .string()
      .refine((ip) => isValidIp(ip), 'expectedIp must be a valid IPv4 address')
      .optional(),
  })
  .strict();

export const NetworkObjectiveSchema = z.discriminatedUnion('type', [
  CableLinkedObjectiveSchema,
  PingSuccessObjectiveSchema,
  NoIpConflictObjectiveSchema,
  DnsResolvesObjectiveSchema,
]);

export const NetworkLevelSchema = z
  .object({
    id: z.string().min(1),
    order: z.number().int().positive(),
    title: z.string().min(1),
    difficulty: NetworkLevelDifficultySchema,
    ticketFrom: z.string().min(1),
    briefing: z.string().min(1),
    hint: z.string().min(1),
    osiLayerFocus: z.array(OsiLayerSchema).min(1),
    initialCables: z.array(InitialCableSpecSchema),
    initialConfigs: InitialConfigsMapSchema,
    objectives: z.array(NetworkObjectiveSchema).min(1),
  })
  .strict()
  .superRefine((level, ctx) => {
    const seenObjIds = new Set<string>();
    level.objectives.forEach((obj, idx) => {
      if (seenObjIds.has(obj.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['objectives', idx, 'id'],
          message: `Duplicate objective id "${obj.id}" in level "${level.id}"`,
        });
      }
      seenObjIds.add(obj.id);
    });

    // Ensure no port is double-plugged in initialCables
    const occupiedPorts = new Set<string>();
    level.initialCables.forEach((cable, idx) => {
      const keyA = `${cable.fromDevice}:${cable.fromPort}`;
      const keyB = `${cable.toDevice}:${cable.toPort}`;
      if (occupiedPorts.has(keyA)) {
        ctx.addIssue({
          code: 'custom',
          path: ['initialCables', idx, 'fromPort'],
          message: `Port ${keyA} is plugged multiple times in level "${level.id}"`,
        });
      }
      if (occupiedPorts.has(keyB)) {
        ctx.addIssue({
          code: 'custom',
          path: ['initialCables', idx, 'toPort'],
          message: `Port ${keyB} is plugged multiple times in level "${level.id}"`,
        });
      }
      occupiedPorts.add(keyA);
      occupiedPorts.add(keyB);
    });
  });

export const NetworkLevelsCatalogSchema = z
  .array(NetworkLevelSchema)
  .min(1)
  .superRefine((levels, ctx) => {
    const seenIds = new Set<string>();
    const seenOrders = new Set<number>();
    levels.forEach((level, idx) => {
      if (seenIds.has(level.id)) {
        ctx.addIssue({
          code: 'custom',
          path: [idx, 'id'],
          message: `Duplicate network level id "${level.id}"`,
        });
      }
      seenIds.add(level.id);

      if (seenOrders.has(level.order)) {
        ctx.addIssue({
          code: 'custom',
          path: [idx, 'order'],
          message: `Duplicate network level order "${level.order}"`,
        });
      }
      seenOrders.add(level.order);
    });
  });

export type NetworkLevelDifficulty = z.infer<
  typeof NetworkLevelDifficultySchema
>;
export type OsiLayerFocus = z.infer<typeof OsiLayerSchema>;
export type InitialCableSpec = z.infer<typeof InitialCableSpecSchema>;
export type InitialInterfaceOverride = z.infer<
  typeof InitialInterfaceOverrideSchema
>;
export type InitialConfigsMap = z.infer<typeof InitialConfigsMapSchema>;
export type NetworkObjective = z.infer<typeof NetworkObjectiveSchema>;
export type NetworkLevel = z.infer<typeof NetworkLevelSchema>;

export function parseNetworkLevelsCatalog(data: unknown): NetworkLevel[] {
  return NetworkLevelsCatalogSchema.parse(data).sort(
    (a, b) => a.order - b.order,
  );
}

/** Validated Floor 01 Network Lab tickets parsed from src/data/networkLevels.json at load time. */
export const VALIDATED_NETWORK_LEVELS: NetworkLevel[] =
  parseNetworkLevelsCatalog(rawNetworkLevelsData);
