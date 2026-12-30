// Which game happenings make which sound: the player's new log entries, their orders, and
// their fleets arriving. Pure functions of the game state, so they can be tested; the store
// plays what they return (see useAudio.ts).
import type { Command, EmpireId, GameState } from '../game/types'
import type { SoundId } from './sounds'

/**
 * The player's log entries behind each sound. A key ending in "." stands for all keys that
 * start with it. Entries in no list (gifts sent, retreats…) are silent. Earlier sounds win when one update brings several.
 */
export const EVENT_SOUNDS: [SoundId, readonly string[]][] = [
  // Superweapons (each with its effect on the map, render/effectLayer.ts).
  ['nuke', ['log.atomicBombDropped', 'log.colonyBombed']],
  ['shatter', ['log.planetShattered', 'log.colonyShattered']],
  ['bomberBlast', ['log.bomberDetonated']],
  ['loss', ['log.colonyLost', 'log.colonySeceded', 'log.battleLost', 'log.invasionFailed']],
  ['danger', [
    'log.colonyBesieged',
    'log.colonyBombarded',
    'log.invadersLanding',
    'log.bankrupt',
    'log.colonyUnrest',
    'log.piratesPlunder',
    'log.raidPlunder',
    'log.event.epidemic',
    'log.event.meteorStrike',
    'log.event.embezzlement',
    'log.event.solarFlare',
    'log.event.mutiny',
  ]],
  ['alert', ['log.consideringWar', 'log.allianceEnding', 'log.enemyFleetArrived', 'log.battleStarted', 'log.laneBattleStarted', 'log.warDeclared', 'log.fleetIntercepted', 'log.event.pirateRaid', 'log.raidSighted']],
  ['megaproject', ['log.megaproject.started', 'log.megaproject.halfway', 'log.megaproject.nearlyDone', 'log.megaproject.finished', 'log.megaproject.taken', 'log.megaproject.siteLost', 'log.megaproject.destroyed']],
  ['success', [
    'log.colonyFounded',
    'log.colonyCaptured',
    'log.colonyDefected',
    'log.colonySurrendered',
    'log.battleWon',
    'log.invasionRepelled',
    'log.peaceSigned',
    'log.tradeSigned',
    'log.solvent',
  ]],
  ['research', ['log.techResearched', 'log.techLevelResearched']],
  ['spy', ['log.mission.', 'log.agentsStruck.', 'log.spiesCaught', 'log.ourSpiesCaught', 'log.agentsSuspected', 'log.agentsSuspectedFrom', 'log.spiesUnpaid']],
  ['news', [
    'log.event.',
    'log.merchantDeal.',
    'log.firstContact',
    'log.warEased',
    'log.peaceProposed',
    'log.tradeProposed',
    'log.allianceProposed',
    'log.callToArms',
    'log.surrenderOffered',
    'log.surrendered',
    'log.dominanceStarted',
    'log.dominanceLost',
    'log.dominanceVictory',
    'log.allianceFormed',
    'log.allyJoinedWar',
    'log.allianceRefused',
    'log.allianceEnded',
    'log.callRefused',
    'log.peaceRefused',
    'log.tradeRefused',
    'log.tradeEnded',
    'log.giftReceived',
    'log.intelGained.',
    'log.siegeBegun',
    'log.ordersRestored',
    'log.pirateBounty',
    'log.empireEliminated',
    'log.megaproject.abandoned',
  ]],
]

/** At most this many event sounds at once. */
const MAX_EVENT_SOUNDS = 2

const matches = (key: string, pattern: string) => (pattern.endsWith('.') ? key.startsWith(pattern) : key === pattern)

/** The sound of one log entry's key, or null. */
export function soundOfEntry(key: string): SoundId | null {
  for (const [sound, keys] of EVENT_SOUNDS) if (keys.some((pattern) => matches(key, pattern))) return sound
  return null
}

/** The sounds of the log entries of `me` (the device's empire) added between `before` and `after`: one per kind, most important first. */
export function eventSounds(before: GameState, after: GameState, me: EmpireId): SoundId[] {
  const lastSeen = before.log.at(-1)?.id ?? -1
  const found = new Set<SoundId>()
  for (let i = after.log.length - 1; i >= 0 && after.log[i].id > lastSeen; i--) {
    const entry = after.log[i]
    if (entry.empireId !== me) continue
    const sound = soundOfEntry(entry.message.key)
    if (sound) found.add(sound)
  }
  const order = EVENT_SOUNDS.map(([sound]) => sound)
  return [...found].sort((a, b) => order.indexOf(a) - order.indexOf(b)).slice(0, MAX_EVENT_SOUNDS)
}

/** True if one of the player's fleets reached the end of its route (patrolling and defending fleets don't count: they come and go all the time). */
export function fleetArrived(before: GameState, after: GameState, me: EmpireId): boolean {
  return Object.values(after.fleets).some((fleet) => {
    if (fleet.owner !== me || fleet.path.length > 0 || fleet.patrol || fleet.guard) return false
    return (before.fleets[fleet.id]?.path.length ?? 0) > 0
  })
}

/** The sound of an order the player gave (applied), or null (the button's click is enough). */
export function commandSound(command: Command): SoundId | null {
  switch (command.type) {
    case 'moveFleet':
    case 'setPatrol':
    case 'setGuard':
      return 'engage'
    case 'build':
      return 'place'
    case 'buildShip':
    case 'startMegaproject':
      return 'build'
    case 'cancelConstruction':
    case 'cancelShip':
    case 'demolish':
    case 'disbandShips':
      return 'cancel'
    case 'rush':
      return 'rush'
    case 'invade':
    case 'bombard':
      return command.type === 'bombard' && command.planetId === null ? null : 'invade'
    case 'colonise':
      return 'success'
    default:
      return null
  }
}
