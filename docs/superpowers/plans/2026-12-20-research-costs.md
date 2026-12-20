# Research costs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Double research costs and charge credits and alloys (by branch) when a tech first becomes the project.

**Architecture:** `researchPrice(empire, tech)` in `economy/research.ts` from `RESEARCH_PRICE` in `data/techs.ts`; `setResearch` and the queue's `startNext` charge it unless the tech is already paid (an entry in `researchProgress`). The daily economy retries a waiting queue. No save shape change.

**Tech Stack:** TypeScript, vitest.

**Spec:** `docs/superpowers/specs/2026-12-20-research-costs-design.md`

## Global Constraints
- Money goes through `money.ts` (`priceFor`, `cantPay`, `charge`), never `empire.credits` directly.
- Numbers in `src/game/data/`; user text in `en-us.json`; How to play reads the data.

## Review Focus
- Switching back to a paid tech costs nothing; stolen research makes a tech free to start.
- A queue whose next tech can't be paid waits (researching null) and starts the day funds allow.
- Cryptocurrency holder pays alloys only.
- AI keeps researching (balance run) and campaign research goals still finish in time.
- `setResearch(null)` and re-choosing the current project never charge.

---

### Task 1: Rules
**Files:** `data/techs.ts`, `economy/research.ts`, `commands.ts`, `economy/economy.ts`, tests in `game/__tests__/research.test.ts`.
- `RESEARCH_PRICE: Record<TechBranch | 'species', { credits: number; alloys: number }>` (shares).
- `researchPrice(empire, tech): Price`, `researchPaid(empire, tech): boolean`.
- `setResearch` charges; validation refuses unaffordable; `startNext(state, empireId)` charges or waits; `retryResearchQueue(state, empireId)` daily before `addResearch`.
- [ ] Tests: price per branch (Efficient Mining 120/30, Battleship Design 1500/3000), charge once, free return, refused when poor, queue waits then starts, crypto alloys only. Run `npx vitest run src/game/__tests__/research.test.ts`.
- [ ] Full `npm test`: fix fixtures that assumed free research.

### Task 2: Interface
- TechCard shows the price (or "paid"), node tooltip includes it, the current-project section says when the queue waits for funds. How to play research text and AGENTS/README numbers.

### Task 3: Balance and campaign
- `npm run simulate` before/after; check missions with research goals (Low Tide, Pages in the Deep, Waking, The Loyal, Silver Tongues, No Shots Fired) and retune deadlines or starting funds.
