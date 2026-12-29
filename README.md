# DevRig

**An open-source, interactive Computer Science learning game covering PC Hardware Assembly, BIOS POST & Benchmarking, Linux CLI, and 2D Top-Down Network Engineering Labs.**

<!-- Live Demo & Media Placeholders -->
> **Live Demo:** _Coming soon — deploy your own via Vercel or self-host with `npm run build`_
>
> **Screenshots:** _Add Workbench 2D Rig, BIOS/XTerm OS, 2D Top-Down Network Lab, and Live Topology View captures here._

---

## What You Learn & Play

1. **PC Hardware Assembly & Missions (`Missions` · `Shop` · `Workbench`)**
   - Build custom PCs within client budgets or troubleshoot broken rigs with real compatibility rules: CPU/Motherboard sockets (`AM4`, `AM5`, `LGA1700`), `DDR4` vs. `DDR5`, PSU wattage + 20% headroom, iGPU vs. dedicated GPU output, CPU cooler TDP ratings, and `ITX` / `mATX` / `ATX` chassis form factors.
   - Assemble parts visually inside a detailed 2D PC interior with live fan spin, power telemetry, and Web Audio SFX.
2. **BIOS POST, Benchmarking & DevRig OS (`BIOS POST` · `XTerm.js`)**
   - Power on your rig to step through authentic BIOS POST checks and beep codes.
   - Run the Gaming, Workstation/Compile, Value, and Bottleneck Analyzer.
   - Boot into an interactive **XTerm.js** Linux shell supporting hardware (`neofetch`, `lscpu`, `free -h`, `df -h`, `lspci`, `benchmark`), networking (`ip addr`, `ip route`, `ping`, `traceroute`, `arp -a`, `nslookup`), and Linux basics (`ls`, `pwd`, `whoami`, `hostname`, `uname -a`, `clear`).
3. **2D Top-Down Network Engineering Lab (`Phaser 3` · `React Flow` · `XTerm.js`)**
   - Walk an engineer around a 2D server room (`WASD` / Arrows + `E`), grab Cat6A patch cables from `CAB-BIN`, drag live Bezier cables across the floor, and patch `PC-01`, `SW-01`, `RTR-01`, `WJ-01`, and `SRV-RACK-A`.
   - Solve **data-driven Lab Tickets** covering OSI Layers 1–3 (unplugged links, broken WAN uplinks, wrong subnets, misconfigured default gateways, and duplicate IP conflicts).
   - Toggle seamlessly between the **2D Lab World** and the **Live Topology View** (`@xyflow/react`) with animated packet traces.

---

## Tech Stack & Architecture

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS v4
- **State Bridge:** Zustand (`useGameStore`, `useNetworkStore`) — shared zero-overhead bridge between React UI, Phaser 3, React Flow, and XTerm.js
- **Simulation Engines:** 100% pure TypeScript modules (`src/lib/`, `src/engine/network/`) with zero DOM/React dependencies
- **Schema Validation:** Zod v4 (`src/schemas/`) validating all PR-driven JSON catalogs (`parts.json`, `levels.json`, `networkLevels.json`)
- **2D World & Visualizations:** Phaser 3/4 (WebGL/Canvas), React Flow (`@xyflow/react`), XTerm.js (`@xterm/xterm` + `@xterm/addon-fit`)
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
|  - compatibility.ts        |                   |  - Phaser 3/4 LabScene     |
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
- **Node.js 20+** (Node 22 LTS recommended)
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
npx tsc --noEmit    # Strict TypeScript check
npm run lint        # ESLint check
npm run build       # Production SSR + Turbopack build
```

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
│   │   └── networkLevels.json     # OSI Layer 1–3 Network Lab tickets
│   ├── engine/network/            # Pure IPv4 math, L1–L3 ping simulator & ticket validator + tests
│   ├── game/                      # Phaser 2D Top-Down Network Lab scene, procedural textures & config
│   ├── lib/                       # Pure hardware compatibility, benchmark, CLI & Web Audio SFX + tests
│   ├── schemas/                   # Strict Zod schemas & data integrity test suite
│   ├── store/                     # Zustand stores (useGameStore, useNetworkStore)
│   └── types/                     # Shared hardware & mission TypeScript interfaces
├── CONTRIBUTING.md                # Step-by-step PR guide for adding parts, missions & lab tickets
└── AGENTS.md                      # Architecture rules & conventions
```

---

## Roadmap

- [x] **v0.1–v0.3:** Hardware Shop, 2D Vector Workbench, BIOS POST, Benchmark/Bottleneck Analyzer, Build & Repair Missions
- [x] **v0.4:** Zustand + Zod + Vitest Foundation, Phaser 2D Network Lab, Live Cat6A Cabling, Pure L1–L3 Simulator, React Flow Topology, XTerm.js Unified CLI, Data-Driven Network Tickets & GitHub Actions CI
- [ ] **Next:** VLANs & Managed Switch CLI (`SW-01`), DHCP/DNS Packet Inspection, Custom User-Submitted Lab Packs, and Multiplayer Co-op Labs

---

## Contributing

Contributions are warmly welcome! You can add new PC hardware parts, client build orders, or networking troubleshooting tickets simply by editing JSON files validated by Zod + Vitest.

Read [CONTRIBUTING.md](./CONTRIBUTING.md) for the exact schemas, examples, and pre-PR checklist.

## License

MIT
