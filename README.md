# DevRig

**An open-source, interactive Computer Science learning game covering PC Hardware Assembly, BIOS POST & Benchmarking, Linux CLI, and 2D Top-Down Network Engineering Labs.**

<!-- Live Demo & Screenshots Placeholders -->
> **Live Demo:** _Coming soon — deploy your own via Vercel or self-host with `npm run build`_
>
> **Screenshots:** _Showcase captures coming soon: 2D PC Workbench · BIOS POST & Benchmark · XTerm.js DevRig OS · 2D Top-Down Network Lab · React Flow Live Topology_

---

## Full Learning Journey

1. **PC Hardware Assembly & Client Missions (`Missions` · `Shop` · `Workbench`)**
   - Build custom PCs within client budgets or troubleshoot broken rigs with real compatibility rules: CPU/Motherboard sockets (`AM4`, `AM5`, `LGA1700`), `DDR4` vs. `DDR5`, PSU wattage + 20% headroom, iGPU vs. dedicated GPU output, CPU cooler TDP ratings, and `ITX` / `mATX` / `ATX` chassis form factors.
   - Assemble components visually inside a 2D studio PC interior with live fan spin, wattage telemetry, and synthesized Web Audio SFX.
2. **BIOS POST, Benchmarking & DevRig OS (`BIOS POST` · `XTerm.js`)**
   - Power on your assembled rig to step through authentic BIOS POST hardware checks and beep codes.
   - Evaluate Gaming, Workstation/Compile, Value, and Bottleneck scores before booting into an interactive **XTerm.js** Linux shell (`neofetch`, `lscpu`, `free -h`, `df -h`, `lspci`, `benchmark`, `ls`, `pwd`, `whoami`, `hostname`, `uname -a`, `clear`).
3. **2D Top-Down Network Engineering Lab (`Phaser 3` · `React Flow` · `XTerm.js`)**
   - Walk an engineer around a 2D server room (`WASD` / Arrows + `E`), grab Cat6A patch cables from `CAB-BIN`, drag live Bezier patch cables across the floor, and wire `PC-01`, `SW-01`, `RTR-01`, `WJ-01`, and `SRV-RACK-A`.
   - Diagnose and repair **8 progressive Floor 01 Lab Tickets** spanning **OSI Layers 1, 2, 3, and 7 (DNS)**: unplugged workstations, dropped WAN uplinks, double-fault hop-by-hop triage, wrong subnets, narrow `/28` subnet mask traps, broken default gateways, duplicate IP conflicts, and broken Layer 7 DNS resolvers.
   - Switch seamlessly between the **2D Lab World**, the **React Flow Live Topology** view with animated packet traces, and the **PC-01 XTerm.js CLI** (`ip addr`, `ip route`, `ping`, `traceroute`, `arp -a`, `cat /etc/resolv.conf`, `nslookup`).

---

## Tech Stack & Architecture

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS v4
- **State Bridge:** Zustand (`useGameStore`, `useNetworkStore`) — single source of truth shared between React UI, Phaser, React Flow, and XTerm.js
- **Simulation Engines:** 100% pure TypeScript modules (`src/lib/`, `src/engine/network/`) with zero React/Phaser/DOM dependencies
- **Schema Validation:** Zod v4 (`src/schemas/`) validating all PR-driven JSON datasets (`parts.json`, `levels.json`, `networkLevels.json`)
- **Interactive Renderers:** Phaser (2D Top-Down Lab World), React Flow (`@xyflow/react` Live Topology), XTerm.js (`@xterm/xterm` + `@xterm/addon-fit` PTY Console)
- **Testing & CI:** Vitest (`npm test`) + GitHub Actions CI (`.github/workflows/ci.yml`)
- **Typography:** Crisp modern `Inter` (`font-sans`) & `JetBrains Mono` (`font-mono`)

```text
+-----------------------------------------------------------------------+
|                         Next.js App Router UI                         |
|   Missions | Shop | 2D Workbench | BIOS POST | DevRig OS | Net Lab    |
+-----------------------------------+-----------------------------------+
                                    |
                    +---------------+---------------+
                    |        Zustand Stores         |
                    |  useGameStore / useNetworkStore|
                    +-------+---------------+-------+
                            |               |
          +-----------------+               +------------------+
          v                                                    v
+----------------------------+                   +----------------------------+
|  Pure TypeScript Engines   |                   |   Interactive Renderers    |
|  - compatibility.ts        |                   |  - Phaser 2D LabScene      |
|  - benchmark.ts            |                   |  - React Flow Topology     |
|  - network/ipv4.ts         |                   |  - XTerm.js PTY Console    |
|  - network/simulator.ts    |                   +----------------------------+
|  - network/levelValidator  |
|  - terminalCommands.ts     |
+-------------+--------------+
              |
              v
+----------------------------+
| Zod-Validated JSON Data    |
|  - src/data/parts.json     |
|  - src/data/levels.json    |
|  - src/data/networkLevels  |
+----------------------------+
```

---

## Quickstart

### Prerequisites
- **Node.js 22 LTS** (Node 20+ supported)
- **npm 10+**

### Install & Run Locally

```bash
git clone https://github.com/<your-org>/devrig.git
cd devrig
npm install --legacy-peer-deps
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Verification Commands

```bash
npm test            # Run all Vitest simulation & JSON schema tests
npx tsc --noEmit    # Strict TypeScript typecheck
npm run lint        # ESLint check
npm run build       # Production SSR + Turbopack build
```

---

## Floor 01–04 Roadmap

- [x] **Floor 01 (v0.4 Flagship Release):** PC Hardware Assembly + BIOS POST + Benchmark + 2D Network Lab with 8 OSI L1/L2/L3/L7 Lab Tickets (Cablings, WAN Uplink, Double-Fault Triage, Wrong Subnet, Narrow `/28` Mask Trap, Broken Gateway, IP Conflict, Local DNS Resolution), XTerm.js CLI, React Flow Topology & GitHub Actions CI.
- [ ] **Floor 02 — Managed Switching & VLANs:** Interactive `SW-01` managed switch CLI, 802.1Q VLAN tagging, trunk vs. access ports, and STP loop prevention.
- [ ] **Floor 03 — Routing, Subnets & Security:** Multi-router static routes, NAT/PAT port forwarding, firewall ACLs, and live packet capture inspection.
- [ ] **Floor 04 — Enterprise Datacenter & Automation:** Multi-rack failover, BGP/OSPF lab scenarios, custom community Lab Packs, and collaborative troubleshooting.

---

## Repository Structure

```text
devrig/
├── .github/workflows/ci.yml       # Automated Typecheck, Lint, Test & Build CI
├── src/
│   ├── app/                       # Next.js App Router layout, fonts & entry page
│   ├── components/                # React UI (Header, Shop, Workbench, Missions, NetworkLab, Topology)
│   │   └── terminal/              # Reusable XTerm.js console (SSR-safe dynamic import)
│   ├── data/                      # PR-driven JSON catalogs
│   │   ├── parts.json             # Hardware catalog (CPU, Cooler, Mobo, RAM, GPU, Storage, PSU, Case)
│   │   ├── levels.json            # Hardware Build & Troubleshooting missions
│   │   └── networkLevels.json     # 8 Floor 01 Network Lab tickets (OSI L1/L2/L3/L7)
│   ├── engine/network/            # Pure IPv4 math, L1–L3/L7 simulator & ticket validator + tests
│   ├── game/                      # Phaser 2D Top-Down Network Lab scene, procedural textures & config
│   ├── lib/                       # Pure hardware compatibility, benchmark, CLI & Web Audio SFX + tests
│   ├── schemas/                   # Strict Zod schemas & data integrity test suite
│   ├── store/                     # Zustand stores (useGameStore, useNetworkStore)
│   └── types/                     # Shared hardware & mission TypeScript interfaces
├── CONTRIBUTING.md                # Step-by-step PR guide for adding parts, missions & lab tickets
└── AGENTS.md                      # Architecture rules & conventions
```

---

## Contributing

Contributions are warmly welcome! Add new PC hardware parts, client build missions, or Floor 01 networking tickets simply by editing JSON files validated by Zod + Vitest.

Read [CONTRIBUTING.md](./CONTRIBUTING.md) for the exact schemas, examples, and pre-PR checklist.

## License

MIT
