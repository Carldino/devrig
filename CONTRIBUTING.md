# Contributing to DevRig

Thank you for contributing to **DevRig**! Because DevRig is built on a **data-driven architecture** with strict Zod validation and Vitest unit tests, adding new hardware parts, PC building missions, or networking troubleshooting tickets is fast and safe.

---

## Architectural Guardrails

Before opening a PR, please keep these core rules from `AGENTS.md` in mind:

1. **Pure Simulation Engines (`src/lib/`, `src/engine/`):** Keep all hardware compatibility, benchmark, CLI parsing, and networking math 100% pure TypeScript with **zero** React, Phaser, XTerm, or DOM imports so Vitest runs them directly in Node.
2. **Data-Driven Content (`src/data/`):** Never hardcode parts, hardware missions, or network tickets inside React components. Add them to the JSON catalogs and validate with Zod.
3. **SSR Safety:** Browser-only libraries (`phaser`, `@xterm/xterm`) must always be loaded via `next/dynamic(..., { ssr: false })` and clean up listeners/observers safely on unmount.
4. **Typography:** Use only crisp modern fonts (`Inter` / `JetBrains Mono`). No pixel fonts.

---

## Local Setup

```bash
npm install --legacy-peer-deps
npm run dev
```

---

## 1. Adding New PC Hardware Parts (`src/data/parts.json`)

Schema: `src/schemas/hardwareSchema.ts`

1. Open `src/data/parts.json`.
2. Add a new object with a **unique `id`** and valid `category` (`cpu`, `cooler`, `motherboard`, `ram`, `gpu`, `storage`, `psu`, or `case`).
3. Include all category-required specs (enforced by Zod):
   - **`cpu`**: `socket`, `tdp`, `hasIntegratedGraphics`, `cores`, `clockSpeedGHz`, `performanceScore`
   - **`cooler`**: `maxTdpSupport`, `coolerType` (`"Air"` | `"Liquid AIO"`)
   - **`motherboard`**: `socket`, `ramType`, `formFactor` (`"ATX"` | `"mATX"` | `"ITX"`), `chipset`
   - **`ram`**: `ramType` (`"DDR4"` | `"DDR5"`), `ramCapacityGB`, `ramSpeedMHz`, `performanceScore`
   - **`gpu`**: `vramGB`, `tdp`, `performanceScore`
   - **`storage`**: `storageCapacityGB`, `storageInterface` (`"NVMe M.2"` | `"SATA SSD"`), `performanceScore`
   - **`psu`**: `wattage`, `efficiencyRating`
   - **`case`**: `supportedFormFactors` (array of `"ATX" | "mATX" | "ITX"`)

### Example CPU Entry

```json
{
  "id": "cpu-ryzen-5-7600",
  "name": "AMD Ryzen 5 7600",
  "brand": "AMD",
  "category": "cpu",
  "price": 199,
  "description": "6-core AM5 Zen 4 processor with integrated Radeon graphics and 65W efficiency.",
  "socket": "AM5",
  "tdp": 65,
  "cores": 6,
  "clockSpeedGHz": 3.8,
  "hasIntegratedGraphics": true,
  "performanceScore": 80
}
```

Run `npm test` — `src/schemas/__tests__/dataIntegrity.test.ts` automatically validates your JSON entry.

---

## 2. Adding PC Build / Repair Missions (`src/data/levels.json`)

Schema: `src/schemas/levelSchema.ts`

1. Open `src/data/levels.json`.
2. Add a new level with a unique `id`, `mode` (`"build"` or `"troubleshoot"`), `difficulty` (`"Beginner"` | `"Intermediate"` | `"Advanced"`), `startingBudget`, and `requirements`.
3. For `"troubleshoot"` missions, include `presetParts` referencing valid part IDs from `src/data/parts.json` (the Zod validator checks every part ID and slot category match!).

### Example Troubleshoot Mission

```json
{
  "id": "level-troubleshoot-thermal",
  "title": "Overheating Render Node",
  "client": "Indie VFX Studio",
  "mode": "troubleshoot",
  "difficulty": "Intermediate",
  "description": "This workstation shuts down under load. Diagnose the BIOS thermal alert and upgrade the cooler.",
  "startingBudget": 80,
  "presetParts": {
    "cpu": "cpu-i5-13400f",
    "cooler": "cooler-stock-budget",
    "motherboard": "mobo-b760-ddr5",
    "ram": "ram-32gb-ddr5",
    "gpu": "gpu-rtx-4060",
    "storage": "storage-1tb-nvme",
    "psu": "psu-650w-gold",
    "case": "case-mid-airflow"
  },
  "requirements": {
    "maxBudget": 80,
    "targetUseCase": "Fix thermal headroom and pass BIOS POST cleanly"
  },
  "hint": "Check the CPU TDP vs. the installed cooler's Max TDP rating."
}
```

---

## 3. Adding Network Lab Tickets (`src/data/networkLevels.json`)

Schema: `src/schemas/networkLevelSchema.ts`
Validator: `src/engine/network/levelValidator.ts`

1. Open `src/data/networkLevels.json`.
2. Add a new ticket with a unique `id`, `title`, `difficulty` (`"beginner"` | `"intermediate"` | `"advanced"`), `ticketFrom`, `briefing`, `hint`, and `osiLayerFocus` (subset of `[1, 2, 3]`).
3. Define starting cables (`initialCables`) and intentional IPv4/routing faults (`initialConfigs`) across the lab devices:
   - `pc-01` (`eth0`)
   - `sw-01` (`lan1`–`lan8`)
   - `rtr-01` (`lan0`, `wan0`)
   - `wj-01` (`drop0`)
   - `srv-01` (`eth0`)
4. Define verifiable `objectives` (`cable_linked`, `ping_success`, `valid_dns`).

### Example Network Lab Ticket

```json
{
  "id": "net-06-custom-ticket",
  "title": "Server Rack Disconnected",
  "difficulty": "beginner",
  "ticketFrom": "SRE On-Call — Sam",
  "briefing": "SRV-RACK-A went offline during rack maintenance. Reconnect it to SW-01 and verify reachability from PC-01.",
  "hint": "Patch SRV-RACK-A (eth0) into any open port on SW-01, then run 'ping 192.168.1.50' on PC-01.",
  "osiLayerFocus": [1, 2],
  "initialCables": [
    { "fromDevice": "pc-01", "fromPort": "eth0", "toDevice": "sw-01", "toPort": "lan1" },
    { "fromDevice": "rtr-01", "fromPort": "lan0", "toDevice": "sw-01", "toPort": "lan3" }
  ],
  "initialConfigs": {},
  "objectives": [
    {
      "id": "obj-srv-cable",
      "type": "cable_linked",
      "label": "Patch SRV-RACK-A (eth0) to SW-01",
      "fromDevice": "srv-01",
      "fromPort": "eth0",
      "toDevice": "sw-01"
    },
    {
      "id": "obj-srv-ping",
      "type": "ping_success",
      "label": "Ping SRV-RACK-A (192.168.1.50) from PC-01",
      "sourceDevice": "pc-01",
      "targetIp": "192.168.1.50"
    }
  ]
}
```

Make sure your ticket starts in an incomplete (broken) state and passes once fixed — `src/engine/network/__tests__/levelValidator.test.ts` checks that every ticket in `networkLevels.json` starts broken!

---

## Pre-PR Checklist

Run all four checks locally before submitting your Pull Request (GitHub Actions CI runs the exact same checks):

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
```

All checks must pass with **0 errors**.
