export type NetworkDeviceId = 'pc-01' | 'sw-01' | 'rtr-01' | 'wj-01' | 'srv-01';

export type NetworkDeviceRole =
  | 'host'
  | 'switch'
  | 'router'
  | 'wan_demarc'
  | 'server';

export type CableType = 'cat6a';

export type LinkStatus = 'up' | 'down';

export interface PortSpec {
  id: string;
  label: string;
  kind: 'ethernet' | 'wan' | 'uplink';
  roleHint: string;
  speedMbps: number;
}

export interface InterfaceConfig {
  ip: string;
  subnetMask: string;
  gateway: string;
  dns: string;
  mac: string;
  dhcp: boolean;
}

export interface NetworkDevice {
  id: NetworkDeviceId;
  code: string;
  name: string;
  role: NetworkDeviceRole;
  ports: PortSpec[];
  interfaces: Record<string, InterfaceConfig>;
}

export interface CableLink {
  id: string;
  fromDevice: NetworkDeviceId;
  fromPort: string;
  toDevice: NetworkDeviceId;
  toPort: string;
  cableType: CableType;
  status: LinkStatus;
}

export interface NetworkTopology {
  devices: Record<NetworkDeviceId, NetworkDevice>;
  links: CableLink[];
  /** Whether the player's PC-01 hardware build in Workbench currently passes BIOS POST. */
  pcHardwareReady?: boolean;
}

export interface PingResult {
  success: boolean;
  sourceDevice: NetworkDeviceId;
  targetIp: string;
  hops: NetworkDeviceId[];
  latencyMs: number;
  ttl: number;
  reason: string;
  errorLayer: 1 | 2 | 3 | null;
  warnings: string[];
}

export interface DnsLookupResult {
  success: boolean;
  sourceDevice: NetworkDeviceId;
  domain: string;
  dnsServer: string;
  resolvedIp: string | null;
  authoritative: boolean;
  reason: string;
  errorLayer: 1 | 2 | 3 | 7 | null;
  underlyingErrorLayer: 1 | 2 | 3 | null;
}

export interface IpConflict {
  conflictingDevice: NetworkDevice;
  ip: string;
  path: NetworkDeviceId[];
}

export interface PendingPatchEndpoint {
  deviceId: NetworkDeviceId;
  portId: string;
}

export interface PingLogEntry {
  id: string;
  timestamp: string;
  command: string;
  result: PingResult;
}
