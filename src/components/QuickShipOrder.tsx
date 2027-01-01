import { usePanelGame } from '../store/panelGame'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { shipsLeft } from '../game/combat/superweapons'
import { baseLimitReached } from '../game/fleets/bases'
import { SHIPS, isBuildable } from '../game/data/ships'
import { priceFor } from '../game/economy/money'
import { SHIP_TYPES, type Empire, type Planet, type ShipType } from '../game/types'
import { planetName } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import { SHIP_ICON } from './icons'
import Button from './ui/Button'
import Select from './ui/Select'
import { cn } from './ui/cn'

interface Props {
  /** One of the empire's colonies with a Shipyard. */
  planet: Planet
  empire: Empire
  className?: string
}

/**
 * A quick shipyard order without opening the planet (the system panel and the colonies table): a select of the ships
 * it can build now, with their price, that queues one (an ordinary `buildShip`), and a ♾ toggle for continuous
 * production. Armed, the next ship picked is built continuously (`setRepeatShip`, and one queued if the queue is
 * empty, as the shipyard panel does); while a ship is built continuously, the toggle shows it and stops it.
 */
export default function QuickShipOrder({ planet, empire, className }: Props) {
  const { t } = useTranslation()
  const game = usePanelGame()
  const { issue } = useGameStore.getState()
  // The ♾ toggle is armed: the next pick starts continuous production.
  const [armed, setArmed] = useState(false)
  // The ✕ was clicked once: a second click clears the queue (losing the progress made, though everything is refunded).
  const [clearing, setClearing] = useState(false)
  if (!game) return null
  const colony = planet.colony!
  const repeat = colony.repeatShip
  const name = planetName(game, planet)
  const buildable = SHIP_TYPES.filter((ship) => isBuildable(ship) && (SHIPS[ship].requires === null || empire.techs.includes(SHIPS[ship].requires!)) && shipsLeft(empire, ship) > 0 && !baseLimitReached(game, planet, ship))

  // What it shows when nothing is being picked: the ship being built (♾ if continuously, its days left, and how many
  // more wait), or that the shipyard is idle.
  const head = colony.shipQueue[0]
  const current = head
    ? `${repeat ? '♾ ' : ''}${SHIP_ICON[head.ship]} ${t(`ship.${head.ship}`)} · ${t('planet.daysShort', { count: head.daysLeft })}${colony.shipQueue.length > 1 ? ` +${colony.shipQueue.length - 1}` : ''}`
    : t('quickShip.idle')

  const pick = (ship: ShipType) => {
    if (armed) {
      setArmed(false)
      if (issue({ type: 'setRepeatShip', empireId: empire.id, planetId: planet.id, ship }) && colony.shipQueue.length === 0) {
        issue({ type: 'buildShip', empireId: empire.id, planetId: planet.id, ship })
      }
      return
    }
    issue({ type: 'buildShip', empireId: empire.id, planetId: planet.id, ship })
  }
  /** Empties the queue (each ship cancelled and refunded, the last first) and stops continuous production, so it stays empty. */
  const clear = () => {
    setClearing(false)
    if (repeat) issue({ type: 'setRepeatShip', empireId: empire.id, planetId: planet.id, ship: null })
    for (let index = colony.shipQueue.length - 1; index >= 0; index--) issue({ type: 'cancelShip', empireId: empire.id, planetId: planet.id, index })
  }
  const toggle = () => {
    if (repeat) issue({ type: 'setRepeatShip', empireId: empire.id, planetId: planet.id, ship: null })
    else setArmed((a) => !a)
  }

  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)}>
      <Button
        variant="outline"
        tone="violet"
        size="xs"
        active={armed || repeat !== null}
        aria-pressed={armed || repeat !== null}
        title={repeat ? t('quickShip.stop', { ship: t(`ship.${repeat}`) }) : armed ? t('quickShip.disarm') : t('quickShip.arm')}
        aria-label={repeat ? t('quickShip.stop', { ship: t(`ship.${repeat}`) }) : armed ? t('quickShip.disarm') : t('quickShip.arm')}
        onClick={toggle}
        className="min-h-8 shrink-0 whitespace-nowrap"
      >
        ♾
      </Button>
      <Select
        value=""
        tone={armed ? 'violet' : 'neutral'}
        aria-label={t('quickShip.of', { planet: name })}
        title={t('quickShip.hint')}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => e.target.value && pick(e.target.value as ShipType)}
        className="flex-1"
      >
        <option value="">{armed ? t('quickShip.pickRepeat') : current}</option>
        {buildable.map((ship) => {
          const price = priceFor(empire, SHIPS[ship])
          return (
            <option key={ship} value={ship}>
              {SHIP_ICON[ship]} {t(`ship.${ship}`)} · {t('quickShip.price', { credits: price.credits, alloys: price.alloys })}
            </option>
          )
        })}
      </Select>
      <Button
        variant="outline"
        tone="red"
        size="xs"
        active={clearing}
        disabled={colony.shipQueue.length === 0 && !repeat}
        title={clearing ? t('quickShip.clearConfirm') : t('quickShip.clear', { count: colony.shipQueue.length })}
        aria-label={clearing ? t('quickShip.clearConfirm') : t('quickShip.clear', { count: colony.shipQueue.length })}
        onClick={() => (clearing ? clear() : setClearing(true))}
        onBlur={() => setClearing(false)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setClearing(false)}
        className="min-h-8 shrink-0 disabled:opacity-40"
      >
        {clearing ? t('quickShip.clearSure') : '✕'}
      </Button>
    </div>
  )
}
