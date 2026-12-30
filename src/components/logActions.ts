// What clicking an event log entry does: show where it happened on the map, or open the panel
// it belongs to when it has no place (research, diplomacy), or show the capital for the treasury.
import type { LogEntry } from '../game/types'

export type LogAction = 'map' | 'research' | 'diplomacy' | 'capital'

/** Entries about research. */
const RESEARCH = ['log.techResearched', 'log.techLevelResearched', 'log.event.breakthrough']
/** Entries about the treasury, shown at the capital. */
const TREASURY = ['log.event.tradeWindfall', 'log.event.alloyCache', 'log.event.embezzlement', 'log.bankrupt', 'log.solvent']
/** Entries about other empires (prefixes end in "."), in the diplomacy panel. */
const DIPLOMACY = [
  'log.warDeclared',
  'log.consideringWar',
  'log.warEased',
  'log.peace',
  'log.trade',
  'log.gift',
  'log.alliance',
  'log.callToArms',
  'log.surrender',
  'log.dominance',
  'log.callRefused',
  'log.allyJoinedWar',
  'log.firstContact',
  'log.empireEliminated',
  'log.spiesUnpaid',
  'log.intelGained.',
  'log.mission.',
  'log.agentsStruck.',
  'log.spiesCaught',
  'log.ourSpiesCaught',
  'log.agentsSuspected',
]

/** What clicking the entry does, or null (nothing to show). `diplomacy`: the game has the diplomacy panel. */
export function logAction(entry: LogEntry, diplomacy: boolean): LogAction | null {
  if (entry.systemId) return 'map'
  const key = entry.message.key
  if (RESEARCH.includes(key)) return 'research'
  if (TREASURY.includes(key)) return 'capital'
  if (diplomacy && DIPLOMACY.some((prefix) => key.startsWith(prefix))) return 'diplomacy'
  return null
}
