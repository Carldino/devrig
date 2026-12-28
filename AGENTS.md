# DevRig — Architecture & Coding Guidelines

## Project Overview
DevRig is an open-source, web-based Computer Science learning game.
In v0.1 (MVP), players start with a $1,000 budget, buy PC parts from a Shop, assemble them on a 2D Workbench, and power on the rig to pass a BIOS POST check.

## Tech Stack
- Next.js (App Router), TypeScript (strict), Tailwind CSS
- No 3D libraries (Three.js, etc.) in v0.1. Keep the UI clean, 2D, and responsive (dark matte studio/hardware aesthetic).

## Architecture Rules (Strict)
1. **Data-Driven Parts:** Never hardcode PC parts inside UI components. All hardware data must live in `src/data/parts.json` so open-source contributors can easily add parts via PRs.
2. **Separation of Logic:** All hardware compatibility rules (CPU socket vs Motherboard socket, RAM DDR type, PSU wattage vs total TDP, required parts check) must be pure TypeScript functions inside `src/lib/compatibility.ts`.
3. **Types:** Define all hardware and build interfaces in `src/types/hardware.ts`.
4. **State Management:** Use clean React state / Context (or Zustand if needed) to track budget, owned parts, and installed workbench parts.

## v0.1 MVP Scope
- **Phase 1:** Types, `parts.json` (CPU, Motherboard, RAM, GPU, Storage, PSU, Case), and `compatibility.ts` engine.
- **Phase 2:** PC Parts Shop UI with $1,000 budget, category filters, and cart/inventory.
- **Phase 3:** 2D Workbench UI (install/remove parts) + Power On button -> BIOS POST terminal screen (shows pass/fail boot sequence and realistic error messages/beep codes).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
