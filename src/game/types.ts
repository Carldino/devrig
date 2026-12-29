export type LabDeviceId =
  | 'workstation'
  | 'switch'
  | 'router'
  | 'wall_jack'
  | 'cable_box'
  | 'server_rack';

export type FacingDirection = 'down' | 'up' | 'left' | 'right';

export type OsiLayerTag =
  | 'Layer 1 · Physical'
  | 'Layer 2 · Data Link'
  | 'Layer 3 · Network'
  | 'Layers 1–7 · Host Endpoint';

export interface LabDeviceInfo {
  id: LabDeviceId;
  code: string;
  name: string;
  subtitle: string;
  osiLayer: OsiLayerTag;
  accentHex: number;
  accentTone: 'emerald' | 'amber' | 'sky';
  summary: string;
  osiExplanation: string;
  specs: Array<{ label: string; value: string }>;
}

export interface LabBridgeCallbacks {
  onNearbyDeviceChange: (device: LabDeviceInfo | null) => void;
  onInspectDevice: (device: LabDeviceInfo) => void;
}

export const LAB_DEVICES: Record<LabDeviceId, LabDeviceInfo> = {
  workstation: {
    id: 'workstation',
    code: 'PC-01',
    name: 'Engineer Workstation',
    subtitle: 'Custom DevRig Host · eth0 Gigabit NIC',
    osiLayer: 'Layers 1–7 · Host Endpoint',
    accentHex: 0x34d399,
    accentTone: 'emerald',
    summary:
      'Your primary engineering desk connected directly to the Workbench build state. Once cabled in Step 3, this rig will originate ICMP, ARP, DNS, and HTTP packets across the lab.',
    osiExplanation:
      'End-host workstations implement the entire TCP/IP & OSI stack (Layers 1–7): applications generate payloads, the OS kernel encapsulates segments into IP packets and Ethernet frames, and the NIC transmits electrical pulses over Cat6.',
    specs: [
      { label: 'Interface', value: 'eth0 (1000BASE-T RJ45)' },
      { label: 'IPv4 Config', value: 'DHCP / Unassigned (Step 3)' },
      { label: 'MAC Address', value: '02:DE:71:00:01:0A' },
    ],
  },
  switch: {
    id: 'switch',
    code: 'SW-01',
    name: 'Core Managed Switch',
    subtitle: '8-Port Gigabit L2 Ethernet Switch',
    osiLayer: 'Layer 2 · Data Link',
    accentHex: 0x38bdf8,
    accentTone: 'sky',
    summary:
      'High-throughput 8-port rackmount Ethernet switch responsible for forwarding frames inside the local subnet using hardware MAC address tables.',
    osiExplanation:
      'Operates at OSI Layer 2 (Data Link). Unlike an old Layer 1 hub that blindly broadcasts bits everywhere, a switch inspects source/destination MAC headers, learns which host lives on each RJ45 port, and isolates collision domains.',
    specs: [
      { label: 'Switchports', value: '8 × 1GbE RJ45 (Gi0/1 – Gi0/8)' },
      { label: 'Forwarding', value: 'Store-and-Forward CAM Table' },
      { label: 'Default VLAN', value: 'VLAN 1 (Untagged Access)' },
    ],
  },
  router: {
    id: 'router',
    code: 'RTR-01',
    name: 'ISP Edge Router',
    subtitle: 'Dual-Interface L3 Gateway & NAT Appliance',
    osiLayer: 'Layer 3 · Network',
    accentHex: 0xf59e0b,
    accentTone: 'amber',
    summary:
      'Boundary gateway linking the private 192.168.1.0/24 lab LAN to the simulated upstream ISP fiber uplink.',
    osiExplanation:
      'Operates at OSI Layer 3 (Network). Routers strip Layer 2 Ethernet frames, inspect destination IPv4/IPv6 headers against their routing table, decrement TTL, perform NAT on outbound WAN traffic, and re-encapsulate frames for the next hop.',
    specs: [
      { label: 'LAN Gateway', value: '192.168.1.1 / 24' },
      { label: 'WAN Uplink', value: '203.0.113.14 (Fiber ONT)' },
      { label: 'Services', value: 'Static Routing · NAT44 · DHCPv4' },
    ],
  },
  wall_jack: {
    id: 'wall_jack',
    code: 'WJ-01',
    name: 'Cat6A Wall Patch Drop',
    subtitle: 'Structured Horizontal Cabling Keystone',
    osiLayer: 'Layer 1 · Physical',
    accentHex: 0x38bdf8,
    accentTone: 'sky',
    summary:
      'Dual-port shielded RJ45 wall plate terminating solid-core horizontal Cat6A cable routed behind the studio drywalls back to the patch panel.',
    osiExplanation:
      'Operates strictly at OSI Layer 1 (Physical). Wall jacks, patch panels, and copper twisted-pair runs carry differential voltage signals without inspecting MAC addresses or IP headers. Poor terminations cause physical CRC errors and link drops.',
    specs: [
      { label: 'Wiring Pinout', value: 'TIA/EIA-568B (8P8C)' },
      { label: 'Cable Rating', value: 'Cat6A 500 MHz Shielded' },
      { label: 'Drop Run', value: '18.4 m -> Patch Bay Port 01' },
    ],
  },
  cable_box: {
    id: 'cable_box',
    code: 'CAB-BIN',
    name: 'RJ45 Patch Cable Bin',
    subtitle: 'Cat6 Snagless UTP Patch Cords',
    osiLayer: 'Layer 1 · Physical',
    accentHex: 0xf59e0b,
    accentTone: 'amber',
    summary:
      'Supply crate stocked with color-coded Cat6 twisted-pair patch leads (emerald LAN, sky uplink, amber crossover/console) ready for Step 3 physical wiring.',
    osiExplanation:
      'Operates at OSI Layer 1 (Physical). Inside each Cat6 jacket, four tightly twisted copper pairs cancel electromagnetic crosstalk (NEXT/FEXT) so 1000BASE-T transceivers can transmit full-duplex gigabit symbols across all 8 pins.',
    specs: [
      { label: 'Connector', value: '8P8C Gold-Plated RJ45' },
      { label: 'Pairs', value: '4 × 24 AWG Twisted Copper Pairs' },
      { label: 'Max Segment', value: '100 meters (IEEE 802.3ab)' },
    ],
  },
  server_rack: {
    id: 'server_rack',
    code: 'SRV-RACK-A',
    name: 'Production Server Cabinets',
    subtitle: '42U Perforated Steel Enclosures · Local Services',
    osiLayer: 'Layers 1–7 · Host Endpoint',
    accentHex: 0x34d399,
    accentTone: 'emerald',
    summary:
      'Twin 42U studio racks housing internal DNS (`192.168.1.53`), HTTP lab documentation (`192.168.1.80`), and redundant PDU power rails.',
    osiExplanation:
      'Rack servers act as target endpoints across Layers 1–7. Once you crimp and patch the physical Layer 1–3 path in Step 3, you will ping and query these rack hosts from your terminal to verify end-to-end reachability.',
    specs: [
      { label: 'Local DNS Host', value: '192.168.1.53 (ns1.devrig.lan)' },
      { label: 'Web App Host', value: '192.168.1.80 (intranet:443)' },
      { label: 'Airflow', value: 'Cold-Aisle Front -> Rear Exhaust' },
    ],
  },
};
