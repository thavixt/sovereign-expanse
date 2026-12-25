import type { TFunction } from 'i18next'
import type { Empire, EmpireId, Fleet, GameMessage, GameState, Planet, PlanetId, SystemId } from '../game/types'

/**
 * Translates a simulation message. Params are translated by name: `building`, `ship`, `tech`
 * and megaproject (`project`) ids become their display names, `planet`, `system` and `empire` ids their names. Any other
 * param holding an empire, system or planet id (`target`, `ally`, `other`, …) is shown by name too; the rest pass through.
 */
/** The parts of the state that names come from (they rarely change, unlike the whole state). */
export type NameSource = Pick<GameState, 'planets' | 'systems' | 'empires'>

export function formatMessage(t: TFunction, msg: GameMessage, game: NameSource): string {
  const params: Record<string, string | number> = {}
  for (const [name, value] of Object.entries(msg.params ?? {})) {
    if (name === 'building' || name === 'ship' || name === 'tech') params[name] = t(`${name}.${value}`)
    else if (name === 'project') params[name] = t(`megaproject.${value}`)
    else if (name === 'planet') params.planet = game.planets[value as PlanetId] ? planetName(game, game.planets[value as PlanetId]) : value
    else if (name === 'system') params.system = game.systems[value as SystemId] ? systemName(game, value as SystemId) : value
    else if (name === 'empire') params.empire = game.empires[value as EmpireId] ? empireName(t, game.empires[value as EmpireId]) : value
    else params[name] = nameOf(t, value, game)
  }
  return t(msg.key, params)
}

/** A param's value as shown: an empire's, system's or planet's name if it is the id of one, else the value itself. */
function nameOf(t: TFunction, value: string | number, game: NameSource): string | number {
  if (typeof value !== 'string') return value
  if (game.empires[value as EmpireId]) return empireName(t, game.empires[value as EmpireId])
  if (game.systems[value as SystemId]) return systemName(game, value as SystemId)
  if (game.planets[value as PlanetId]) return planetName(game, game.planets[value as PlanetId])
  return value
}

/** Display name of an empire: the typed name, or "<name> <title>" (the pirates and sentinels have their own). */
export const empireName = (t: TFunction, empire: Empire): string =>
  empire.pirate ? t('pirates.name') : empire.sentinel ? t('sentinels.name') : empire.title ? t(`empireTitle.${empire.title}`, { name: empire.name }) : empire.name

/** "Scout" for a single ship, "Frigate ×3" for one ship type, otherwise "Fleet of 5 ships". */
export function fleetLabel(t: TFunction, fleet: Fleet): string {
  const types = new Set(fleet.ships.map((s) => s.type))
  if (fleet.ships.length === 1) return t('fleet.single', { ship: t(`ship.${fleet.ships[0].type}`) })
  if (types.size === 1) return t('fleet.shipCount', { ship: t(`ship.${fleet.ships[0].type}`), count: fleet.ships.length })
  return t('fleet.group', { count: fleet.ships.length })
}

const ROMAN: [number, string][] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

export function romanNumeral(n: number): string {
  let out = ''
  for (const [value, digits] of ROMAN) {
    while (n >= value) {
      out += digits
      n -= value
    }
  }
  return out
}

/**
 * A planet's name (not translated): the one its owner gave it, else its system's ("Velorax"), with its orbit
 * as a numeral only where the system has more than one planet ("Velorax III").
 */
export function planetName(state: Pick<GameState, 'systems'>, planet: Planet): string {
  if (planet.name) return planet.name
  const system = state.systems[planet.systemId]
  return system.planetIds.length > 1 ? `${system.name} ${romanNumeral(planet.orbit + 1)}` : system.name
}

/**
 * A system's name as shown: one place, one name, so a system whose only planet was given a name of its own
 * goes by that name (on the map, in panels and messages).
 */
export function systemName(state: Pick<GameState, 'systems' | 'planets'>, systemId: SystemId): string {
  const system = state.systems[systemId]
  if (!system) return systemId
  const only = system.planetIds.length === 1 ? state.planets[system.planetIds[0]] : undefined
  return only?.name ?? system.name
}

/** A daily rate with its sign: "+3.2", "−0.5", "0". */
export function formatRate(value: number): string {
  const rounded = Math.round(value * 10) / 10
  if (rounded === 0) return '0'
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}`
}

/**
 * A stockpile for a counter, rounded down, thousands as "k" and millions as "M": 950, 1.2k, 12.3k,
 * 123k, 1.2M (one decimal below 100 of the unit, none from there; never rounded up past what there is).
 */
export function formatAmount(value: number): string {
  const sign = value < 0 ? '−' : ''
  const n = Math.floor(Math.abs(value))
  const short = (unit: number, suffix: string) => {
    const scaled = n / unit
    const digits = scaled < 100 ? 1 : 0
    const factor = 10 ** digits
    return `${sign}${Math.floor(scaled * factor) / factor}${suffix}`
  }
  if (n < 1000) return `${sign}${n}`
  if (n < 1_000_000) return short(1000, 'k')
  return short(1_000_000, 'M')
}

/** 0xRRGGBB → "#rrggbb" for CSS. */
export const cssColor = (color: number): string => `#${color.toString(16).padStart(6, '0')}`
