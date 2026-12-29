# DevRig — Flagship Open-Source Architecture & Guidelines

## Project Overview
DevRig is an open-source, web-based Computer Science learning game covering Hardware Assembly, BIOS/OS, and 2D Top-Down Network Engineering Labs.

## Tech Stack (Flagship)
- **Framework:** Next.js (App Router), TypeScript (strict), Tailwind CSS
- **State Management:** Zustand (`src/store/useGameStore. bvcx      `   w5e.ts`) — single source of truth shared between React UI and Phaser 3 Game World.
- **Data Validation:** Zod (`src/schemas/`) — validates all PR-driven JSON data (`parts.json`, `levels.json`, `networkLevels.json`).
- **Testing:** Vitest (`npm test`) — unit tests for all pure simulation engines.
- **2D Game World (Phase 2):** Phaser 3 (WebGL) for the Top-Down Network Lab.
- **Typography:** Crisp modern fonts ONLY (`Inter` / `Space Grotesk` for UI, `JetBrains Mono` for specs/terminal). NO pixel fonts.

## Architecture Rules (Strict)
1. **Pure Simulation Engines (`src/lib/` or `src/engine/`):** All hardware compatibility, benchmark, and network simulation logic must be pure TypeScript functions with zero React/DOM dependencies so they can be unit-tested with Vitest.
2. **Data-Driven Content (`src/data/`):** Never hardcode parts or levels inside components. Validate all JSON data with Zod schemas.
3. **Zustand Bridge:** Game components and Phaser scenes must read/write shared state via `useGameStore.getState()` or React hooks.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
