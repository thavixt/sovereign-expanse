# Slower research that costs credits and alloys — design

## Intent
Research comes too fast from the start, and costs nothing but lab time. Each tech should be a
decision: slower, and paid for in credits and alloys with a mix that fits its topic. It also gives
rich empires something to spend on (AGENTS.md's known gap).

## Decided
- Every research cost ×2: tiers 120 / 300 / 600 / 1,000 / 1,600 / 2,400; shipbuilding 300 / 600 /
  1,000 / 1,600 / 3,000; superweapons 600 / 1,000 / 1,600; species 300 / 1,600.
- A price per tech, from its research cost × its branch's shares (`RESEARCH_PRICE` in
  `data/techs.ts`): economy 100% cr / 25% al, expansion 75 / 50, military 50 / 75, shipbuilding
  50 / 100, superweapons 100 / 100, species 75 / 75. Through `priceFor` (Cryptocurrency pays alloys).
- Paid upfront when the tech first becomes the project (`setResearch`, or from the queue). Switching
  away keeps progress and payment; coming back is free; nothing is refunded. A tech with an entry in
  `researchProgress` counts as paid (so stolen research, which writes one, is free to start).
- `setResearch` the player can't pay for is refused (`error.notEnoughCredits` / `Alloys`).
- Queue: the first startable queued tech waits while it can't be paid, retried every day (no
  skipping ahead); the panel says it waits.
- The AI pays the same way through `setResearch` (refused: it tries again the next day).
- Then: a balance run against HEAD, and campaign research goals/deadlines retuned if they break.

## Approaches
1. **Upfront price when a tech starts** (picked): matches buildings, ships and megaprojects.
2. A daily cost per research point: smoother, but a new kind of drain and stalls mid-tech.
3. Higher lab upkeep: not per topic, so not thematic.

## Left to the builder
Wording, where the price shows (detail card, tooltip, current-project section).
