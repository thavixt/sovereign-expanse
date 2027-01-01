# The endgame: plan

Late in a game, when two or three empires are left, the war is usually decided long before it is over. Winning still
means taking every last colony, and every fleet, siege and skirmish on every front still needs the player's hand at
the size where there are the most of them. It drains rather than entertains.

Three changes, each on its own:

1. **End it when it is decided:** a beaten rival can surrender, and an empire holding most of the galaxy's people for
   long enough wins.
2. **Command areas, not fleets:** a standing order to attack everything in an area, like Defend area.
3. **Fight only the big battles yourself:** small ship battles are simulated, by an option.

All numbers are starting points for balancing and live in `src/game/data/endgame.ts`.

## 1. End it when it is decided

### Surrender (capitulation)

A computer rival that has lost its war offers to surrender to the empire beating it. Accepted, it gives up everything:
every colony it holds goes to the victor (people, buildings and all), so it is out of the game at once, by the usual
rule (no colonies left), and its fleets disband. When it was the last rival, that is the victory.

- **When** (daily, `dailyCapitulation` in `diplomacy/capitulation.ts`, after the AI): only computer rivals (not dormant
  ones), not in campaign missions, and only late: with at most `CAPITULATION.maxEmpires` (3) empires left in the game.
- **Who to:** an empire it is at war with (with diplomacy off, every other), alive, not the pirates or sentinels.
- **Hopeless,** judged from what it knows (its AI memory, no cheating), all of:
  - its people at most `CAPITULATION.populationRatio` (0.25) × the people of that empire's colonies it has seen;
  - its fleets at most `CAPITULATION.strengthRatio` (0.5) × that empire's forces it has seen;
  - that empire has taken at least one of its colonies (`GameState.lostColonies`) and still holds it.
- **The offer:** to a computer empire, accepted at once; to a human, a `surrender` proposal (`log.surrenderOffered`),
  answered in the proposal dialog (Accept / Refuse / Later, Y / N / Space) and the Diplomacy panel, lapsing after the
  usual `PROPOSAL_DAYS` or once they are no longer at war. It pauses the game (the "A rival offers peace, trade or an
  alliance" auto-pause option).
- **Refused or lapsed:** the war goes on; it doesn't offer again for `CAPITULATION.cooldownDays` (60)
  (`Empire.surrenderOfferedAt`, optional).
- **Accepted** (`annex`): every colony of the loser changes owner as when a colony secedes (queues, orders, defense and
  unrest reset; the loser's orders remembered as for any lost colony); `log.surrendered` to every empire. Space bases
  left without a colony are scuttled as usual.
- **Not yet:** a human surrendering to a rival.

### Dominance victory

An empire holding most of the galaxy's people for long enough wins, so the end is a race to hold on rather than a
sweep of the last colonies.

- **Switch:** a new-game option, **Dominance victory** (`GameOptions.dominance`, on by default in the new game dialog and
  Play online; absent means off, so older saves and rule tests are unchanged). Never in campaign missions.
- **Dominant:** an empire with at least `DOMINANCE.share` (75%) of the people in every colony in the galaxy, with at
  least two empires left.
- **The countdown** (`dailyDominance` in `dominance.ts`, daily before victory is checked; `GameState.dominance`,
  optional: the empire and since when): it starts when an empire becomes dominant (`log.dominanceStarted` to everyone,
  with the days) and is dropped when it no longer is (`log.dominanceLost`). With `DOMINANCE.warningDays` (30) days left everyone is warned (`log.dominanceNear`). After `DOMINANCE.days` (180) days of it,
  that empire wins: victory for the player if it is theirs, defeat otherwise (with several humans, the winner is that
  empire).
- **Shown:** a 👑 chip in the top bar while a countdown runs, in the dominant empire's colour, with the days left and
  the share in its title. How to play → The game explains it.

## 2. Attack area

A standing order for a fleet to take everything in an area, the attacking counterpart of Defend area
(`docs/FLEETS.md`; `fleets/guard.ts`).

- **Command:** `setGuard` with `guard.attack: true` (`Guard.attack`, optional). The fleet panel's and the group panel's
  **Attack area** button sets it, its post being the fleet's destination, or where it is: send the fleet toward the
  enemy, then press it. Move, stop, patrol and bombard orders end it, as for Defend area.
- **What it does,** once a day, in this order (`goalOf`): the same as Defend area (fight or fall back from an armed
  enemy where it is, repairs, enemy fleets in the area it can beat, lost colonies), then **enemy colonies in the area**
  (within `GUARD_RANGE` (3) lanes of its post, in charted systems, of empires it is at war with) that it is strong
  enough to besiege (the colony's defense and the enemy fleets seen there at most `GUARD_ATTACK_RATIO` × its strength),
  nearest first. There it besieges the colony, and once the colony is besieged it invades if its own troops are enough,
  or else bombards it with the Orbital Lances (`takeColony`). With neither, it holds the siege: troops sent there invade
  with a click, or by themselves with "Invade when troops suffice". With nothing left to take it returns to its post.
- **Retaking** stays on (as Defend area's default).
- **Shown:** the map rings its post in red (Defend area's in amber); the fleet list and fleet panel say "Attacking an
  area".
- **The AI** doesn't use it.

## 3. Fight only the big battles yourself

- **Option:** **Fight in 2D from** (`settings.tacticalMinShips`: all battles, 10, 20 or 40 ships; default all), shown
  under Simulated fleet battles (and only with it off). A ship battle the player would fight in 2D is simulated instead
  when the ships there of every side in it (`battleShips`) are fewer than that.
- **In the simulation:** `step` and `dailyCombat` take the number (`tacticalMinShips`) beside the tactical empire; the
  store passes the option. Online play is unchanged (every battle simulated).
- A battle simulated one day may be fought in 2D on a later day, once reinforcements make it big enough.

## Checking

- **Tests:** surrender (when it is offered and when not, accepting annexes and ends the game, refusing waits the
  cooldown), dominance (the countdown starts, breaks and wins; off without the option), Attack area (goes for an enemy
  colony in its area it can beat, invades with troops enough, leaves alone what it can't beat), and the battle
  threshold (a small battle is simulated, a big one waits for 2D).
- **Balance:** `npm run simulate` before and after: games ending with a winner should become common, with dominance as
  the usual way.

## Tuning

8 AI games of 1,500 days (`npm run simulate`), with surrender and dominance: at a 70% share no game was won by
dominance (shares in stalemates stay between 20% and 75%), so it is 65%. At 65%, 2 of 8 games ended by dominance (a
tiny galaxy on day 390, a medium one on day 1,480) and 1 surrender happened (in a game of three, it left two). Games
of three or four empires still mostly stall; surrender only comes in once three or fewer are left. Later raised to 75%
for 120 days (`29ff787`), so dominance is a clear win rather than a stalemate's end, then to 180 days with a dialog when
the countdown starts and when 30 days are left.
