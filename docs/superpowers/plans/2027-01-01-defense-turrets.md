# Defense Turrets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Researchable turrets at the corners of buildings (up to 4, not on Fortresses) that fight invasions as immobile tanks.

**Architecture:** Turret state is a 4-bit corner mask on `Tile`; a turret order is a `ConstructionOrder` with `building: 'turret'` and a `corner`, so the queue, rush, cancel and refund machinery carries it. Rules in `src/game/economy/turrets.ts`; defenders in `combat.ts`; 2D in `tactical/ground.ts`.

**Tech Stack:** TypeScript, vitest, React 19, Canvas 2D.

**Spec:** `docs/superpowers/specs/2027-01-01-defense-turrets-design.md`

## Global Constraints

- `src/game/` pure; numbers in `src/game/data/` (`TURRET` in `data/buildings.ts`: credits 15, alloys 10, days 4, upkeep 0.1, troops 1).
- `Tile.turrets?`, `ConstructionOrder.corner?` optional: older saves load; no `SAVE_VERSION` bump; save validation checks both.
- Texts in `en-us.json`; `PROTOCOL_VERSION` 5 for the new `buildTurret` command.
- Corners: 0 north-west, 1 north-east, 2 south-west, 3 south-east (bit = 1 << corner).

## Review Focus

- A turret queued on a building that is demolished before it finishes: dropped, refunded? (Dropped without refund, like a building whose tile… — decided: refunded, since nothing was built; test in Task 1.)
- A queued turret order must not count as a building anywhere (limits, campaign goals, AI counts) (test in Task 1).
- A captured colony keeps its turrets; a razed/meteor-hit/sabotaged building loses them (test in Task 1).
- 2D result reporting more turrets lost than the colony has, or twice: refused (test in Task 2).
- Simulated invasion: turrets raise the defenders by 1 each and are destroyed on a win (test in Task 2).

---

### Task 1: Rules (research, order, queue, removal, upkeep)

**Files:** Create `src/game/economy/turrets.ts`, `src/game/__tests__/turrets.test.ts`. Modify `data/techs.ts` (`defenseTurrets` after `targetingComputers`, Military costs `[120, 300, 600, 600, 1000, 1600, 2400]`), `types.ts` (`TechId`, `Tile.turrets`, `ConstructionOrder.building: BuildingType | 'turret'`, `corner?`, command `buildTurret`), `data/buildings.ts` (`TURRET`), `commands.ts`, `economy.ts` (completion, rush price, upkeep), `save.ts`, every `building: null` site (via `clearTile`), `autoBuild.ts` and other queue readers the compiler flags, `protocol.ts`, `data/ai.ts` (research order), `icons.ts`, `techText.ts`, `en-us.json` (tech name and effect, errors).

**Interfaces (produced):** `turretCount(tile: Tile): number`, `hasTurret(tile, corner): boolean`, `validateBuildTurret(state, cmd)`, `buildTurret(state, cmd)`, `clearTile(tile: Tile): Tile` (building, builtAt and turrets gone), `orderPrice(empire, order)` for refunds and rush; `TURRET`.

- [ ] Failing tests: without the tech → `error.needsTech`; on a Fortress → `error.noTurretHere`; on an empty tile → `error.noBuilding`; a corner taken (built or queued) → `error.turretThere`; queued order charges 15/10, finishes after 4 days setting the bit; cancel refunds; rush works; demolishing the building drops its turrets (and a queued turret on it is refunded); upkeep +0.1 per turret; a queued turret doesn't count toward a building limit; save round trip keeps turrets, refuses corner 4.
- [ ] Implement; `npx vitest run src/game` and `npx tsc -b` pass. Commit `feat: defense turrets (rules)`.

### Task 2: Invasions (simulated and 2D)

**Files:** `combat.ts` (`defendingTroops` + turrets, settle: turrets destroyed), `tactical/ground.ts` (kind `'turret'`, units at corners, result `turretsLost`), `groundDraw.ts` (drawing), `types.ts` (`resolveInvasion.turretsLost?`), tests in `combat`/`ground` test files.

- [ ] Failing tests: defenders +1 per turret; a won simulated invasion clears every turret; ground battle setup has one immobile turret unit per turret at its corner; a turret never moves; `resolveInvasion` with unknown or duplicate turrets refused; turrets lost are removed.
- [ ] Implement; tests pass. Commit `feat: defense turrets fight invasions`.

### Task 3: Planet view, AI, docs

**Files:** `BuildPalette.tsx` (Turret tool), `SurfaceGrid.tsx`/`SurfaceTile.tsx` (corner picking, highlight), `tactical/surface/buildings.ts` (turrets drawn in the colony view), `ai/economy.ts` (2 per building at a threatened colony), How to play, AGENTS.md, README.

- [ ] Implement; screenshot planet view with turrets and a ground battle; `npm run simulate -- --games 16` for invasion success. Commit `feat: defense turrets in the planet view, for the AI and in How to play`.
