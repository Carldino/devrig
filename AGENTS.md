# DevRig — Flagship Open-Source Architecture & Guidelines

## Project Overview
DevRig is an open-source, web-based Computer Science learning game covering Hardware Assembly, BIOS/OS, and 2D Top-Down Network Engineering Labs.

## Tech Stack (Flagship)
- **Framework:** Next.js (App Router), TypeScript (strict), Tailwind CSS
- **State Management:** Zustand (`src/store/useGameStore.ts`) — single source of truth shared between React UI and Phaser 3 Game World.
- **Data Validation:** Zod (`src/schemas/`) — validates all PR-driven JSON data (`parts.json`, `levels.json`, `networkLevels.json`).
- **Testing:** Vitest (`npm test`) — unit tests for all pure simulation engines.
- **2D Game World (Phase 2):** Phaser 3 (WebGL) for the Top-Down Network Lab.
- **Typography:** Crisp modern fonts ONLY (`Inter` / `Space Grotesk` for UI, `JetBrains Mono` for specs/terminal). NO pixel fonts.

## Architecture Rules (Strict)
1. **Pure Simulation Engines (`src/lib/` or `src/engine/`):** All hardware compatibility, benchmark, and network simulation logic must be pure TypeScript functions with zero React/DOM dependencies so they can be unit-tested with Vitest.
2. **Data-Driven Content (`src/data/`):** Never hardcode parts or levels inside components. Validate all JSON data with Zod schemas.
3. **Zustand Bridge:** Game components and Phaser scenes must read/write shared state via `useGameStore.getState()` or React hooks.