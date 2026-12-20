# Research panel as a tech tree graph — design

## Intent
The research panel's five lists of cards become a tech tree like other strategy games have: techs as
nodes with an icon each, lines showing what unlocks what, so progression reads at a glance.

## Goals
- Branches as rows, tiers left to right; the species' pair as a last row.
- Lines from each tech to the one it needs; the two cross-branch links (Hardened Hulls → Destroyer
  Design, Targeting Computers → Suicide Bombers) curve between rows. Lines into researched techs are
  green, into the current project lit.
- Nodes: an emoji icon (new `TECH_ICON` in `icons.ts`), name, cost or progress bar, ✓ when
  researched, a queue badge; four looks (researched / researching / available / locked).
- Clicking a node selects it; a detail strip under the graph shows its effect, cost, what it needs
  and the Queue / Start / Pause / remove buttons (today's TechCard actions).
- The current-project and queue section on top and the megaprojects below stay as they are.
- Phones and tablets: the graph scrolls sideways.
- A Research tab in the dev gallery showing the same layout with every tech (all species' pairs).

## Non-goals
Panning/zooming canvas, changing the tree's rules, new techs.

## Approaches
1. **HTML nodes over an SVG line layer, positions from a shared pure layout module** (picked): DOM
   keeps buttons, focus and `data-hint` working; the layout module is reused by the dev gallery.
2. Everything on a canvas: loses accessibility and the hint rings.
3. CSS grid with connector pseudo-elements: can't draw the cross-row curves cleanly.

## Left to the builder
Exact node size, icon picks, colours (follow the panel's slate/sky/emerald palette).
