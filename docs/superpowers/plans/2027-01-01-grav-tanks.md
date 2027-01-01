# Anti-Gravity Tanks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Grav Transport ship (after the Grav Tanks research) landing one fast anti-gravity tank that ignores rough ground and buildings.

**Architecture:** A ship type like the Troop Transport; `invasionTroops` and reboarding count both kinds; the ground battle gains a unit kind `'gravTank'` whose movement skips rough slowdown and building avoidance.

**Tech Stack:** TypeScript, vitest, Canvas 2D.

**Spec:** `docs/superpowers/specs/2027-01-01-grav-tanks-design.md`

## Global Constraints

- Numbers in `src/game/data/`: `SHIPS.gravTransport` (70 / 60, 12 days, hull 30, speed 0.25, upkeep 0.6, light); `GRAV` = { troopsShare 0.8, speed 1.3, toughness 0.7 }.
- `PROTOCOL_VERSION` 6; texts in `en-us.json`; the research tree stays five columns, two lanes a branch.
- The AI doesn't build Grav Transports.

## Review Focus

- A fleet of Grav Transports only can invade (test in Task 1).
- Mixed landing: troop total = troop transports × T + grav × 0.8 T, for the Brood too (test in Task 1).
- Survivors reboard Grav Transports first, then Troop Transports (test in Task 1).
- Grav tank crosses a building and rough ground without slowing (test in Task 2).
- A 2D result can't claim more troops than both kinds landed (covered by `invasionTroops` in validation; test in Task 2).

---

### Task 1: The research, the ship, the troops

**Files:** `types.ts` (ship type, tech id), `data/ships.ts`, `data/techs.ts`, `data/combat.ts` (`GRAV`), `combat/combat.ts` (`invasionTroops`, reboarding), `commands.ts` (`invade` check), `fleets/autoInvade.ts` if it counts transports, every Record the compiler flags (icons, ship shapes, texts), `protocol.ts`. Tests: `src/game/__tests__/gravTanks.test.ts`.

- [ ] Failing tests, implement, `npx vitest run src/game`, `npx tsc -b`. Commit `feat: the Grav Transport (rules)`.

### Task 2: The grav tank in 2D

**Files:** `tactical/ground.ts` (kind, landing, movement, toughness), `tactical/groundUnits.ts` (hover tank per species), `groundDraw.ts`, sounds' kind. Tests in `tactical/__tests__/ground.test.ts`.

- [ ] Failing tests, implement, screenshot a mixed landing. Commit `feat: anti-gravity tanks in ground battles`.

### Task 3: Docs

**Files:** How to play texts, AGENTS.md (ships table, invasion rules), README ships table, `docs/_TODO.md` if relevant.

- [ ] Commit `docs: anti-gravity tanks`.
