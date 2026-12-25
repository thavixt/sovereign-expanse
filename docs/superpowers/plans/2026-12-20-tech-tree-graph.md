# Tech tree graph Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the research panel's techs as a graph (branch rows, nodes with icons, prerequisite lines), with a detail strip for the selected tech, and add a Research tab to the dev gallery.

**Architecture:** A pure layout module turns rows of techs into node positions and edges (column = depth in the prerequisite chain, so cross-branch links run left to right). `TechTree` draws HTML node buttons over an SVG edge layer from it; the existing `TechCard` becomes the detail strip. The dev gallery renders the same layout in plain DOM.

**Tech Stack:** React 19, Tailwind v4, SVG, vitest; vanilla TS in the dev gallery.

**Spec:** `docs/superpowers/specs/2026-12-20-tech-tree-graph-design.md`

## Global Constraints

- No hardcoded user-facing text: new strings in `src/i18n/en-us.json` via `t()`.
- No manual memoization; Tailwind only; one component per file.
- Same look on every device; the graph scrolls sideways on narrow screens.
- The `data-hint="tech-queue"` ring must still find a visible Queue button (Low Tide's goal).

## Review Focus

- Low Tide's "queue another" hint: the panel must open with a tech selected whose Queue button shows (default selection = first available tech that isn't the current project or queued, else the current project).
- An empire without a species (older saves): no species row, nothing crashes.
- Game over: nodes still selectable, no action buttons (TechCard gets no handlers).
- Phone width (390 px): the graph scrolls horizontally, the detail strip stays readable.
- Military → Superweapons link skips a row: the curve must not pass through a node.

---

### Task 1: Layout module

**Files:** Create `src/components/research/techTreeLayout.ts`, test `src/components/research/__tests__/techTreeLayout.test.ts`

**Interfaces — Produces:**

- `TREE_ROWS: readonly TechBranch[]` = `['economy','expansion','military','shipbuilding','superweapons']`
- `techTreeLayout(rows: { id: string; techs: readonly TechId[] }[]): TreeLayout`
- `TreeLayout = { nodes: TreeNode[]; edges: TreeEdge[]; columns: number }`, `TreeNode = { tech, row, col }`, `TreeEdge = { from: TechId; to: TechId }` (only when both are in the layout).
- `col` = number of `requires` steps back to a root (`TECHS[t].requires`).

- [ ] Tests: hardenedHulls col 0, destroyerDesign col 1, suicideBomber col 2, fieldRepairs col 5, columns 6; edge hardenedHulls→destroyerDesign present; a layout without species techs has no edges into them; row index follows input order.
- [ ] Implement, run `npx vitest run src/components/research`, pass.

### Task 2: Icons, TechTree component, panel wiring

**Files:** Modify `src/components/icons.ts` (`TECH_ICON: Record<TechId, string>`), create `src/components/research/TechTree.tsx`, modify `ResearchPanel.tsx`, `TechCard.tsx` (icon in the title), `en-us.json` (`research.treeHint`, `research.selected`).

- `TechTree({ rows, statusOf, progressOf, queuePositionOf, selected, onSelect, titles })`: fixed cell size (node 148×64, column gap 44, row gap 18, label column 116); SVG cubic curves from the right edge of `from` to the left edge of `to`; edge class by the target's status (researched emerald, researching sky, else slate; dashed when locked). Nodes are `button`s with `aria-pressed` for selection.
- Panel: `selected` state with the default from Review Focus; `TechCard` of the selected tech under the graph.
- [ ] `npm run build` and `npm run lint` pass; `npm test` passes (i18n key check).

### Task 3: Dev gallery Research tab

**Files:** Create `scripts/dev-docs/research.ts` (`mountResearch(bar, root)`), modify `main.ts`, `dev-pages.mjs` (section + CSS).

- Same layout with every branch plus one row per species; each node shows icon, name, cost, effect text; a table of every tech below (branch, tier, cost, needs, effect).
- [ ] `npm run dev:pages -- --file` builds without errors.

### Task 4: Docs

- AGENTS.md: research panel description, dev gallery tab lists, project structure; README if it describes the panel.
- [ ] Commit only when the user asks.
