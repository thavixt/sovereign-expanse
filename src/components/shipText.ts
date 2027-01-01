import type { TFunction } from 'i18next'
import { SHIPS } from '../game/data/ships'
import { maxHull, shipAttack, shipSensorRange, shipSpeed, shipUpkeep } from '../game/economy/modifiers'
import type { Empire, ShipType } from '../game/types'

const round = (n: number, places = 1) => Math.round(n * 10 ** places) / 10 ** places

/**
 * A ship type described for its tooltip (the shipyard list): what it is for, what it is good and bad at, then its
 * numbers for this empire (its techs raise hull, attack, speed and sight, and lower upkeep).
 */
export function shipTooltip(t: TFunction, ship: ShipType, empire: Empire): string {
  const def = SHIPS[ship]
  const stats = t('shipInfo.stats', {
    hull: round(maxHull(ship, empire), 0),
    attack: round(shipAttack(ship, empire)),
    speed: def.stationary ? t('shipInfo.neverMoves') : t('shipInfo.speed', { value: round(shipSpeed(ship, empire), 2) }),
    sight: t('shipInfo.sight', { count: shipSensorRange(ship, empire) }),
    upkeep: round(shipUpkeep(ship, empire), 2),
  })
  return [
    `${t(`ship.${ship}`)}: ${t(`shipInfo.${ship}.role`)}`,
    `${t('shipInfo.strong')} ${t(`shipInfo.${ship}.strong`)}`,
    `${t('shipInfo.weak')} ${t(`shipInfo.${ship}.weak`)}`,
    stats,
  ].join('\n')
}
