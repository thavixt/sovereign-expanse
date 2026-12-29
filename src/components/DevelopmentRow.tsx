import { usePanelGame } from '../store/panelGame'
import { Trans, useTranslation } from 'react-i18next'
import { validateCommand } from '../game/commands'
import { DEVELOPMENT } from '../game/data/economy'
import { developmentCost, developmentOf } from '../game/economy/development'
import { creditPrice } from '../game/economy/money'
import type { Command, Planet } from '../game/types'
import { formatMessage } from '../i18n/message'
import { useGameStore, useMe } from '../store/gameStore'
import Cost from './ui/Cost'
import Button from './ui/Button'

/**
 * A colony's development level in its planet view (see development.ts), and for the player's own
 * colony a button buying the next level. A refused order says why in the button's tooltip.
 */
export default function DevelopmentRow({ planet, editable }: { planet: Planet; editable: boolean }) {
  const { t } = useTranslation()
  const game = usePanelGame()
  const me = useMe()
  const { issue } = useGameStore.getState()
  if (!game) return null
  const level = developmentOf(planet)
  const top = level >= DEVELOPMENT.maxLevel
  const empire = game.empires[me]
  const command: Command = { type: 'develop', empireId: me, planetId: planet.id }
  const problem = validateCommand(game, command)
  const price = creditPrice(empire, developmentCost(level))
  return (
    <div className="flex items-center justify-between gap-3 text-sm sm:col-span-2">
      <span className="text-slate-400">{t('planet.development')}</span>
      <span className="flex items-center gap-2">
        <span className="tabular-nums">
          <Trans
            i18nKey="planet.developmentValue"
            values={{
              level,
              max: DEVELOPMENT.maxLevel,
              morale: level * DEVELOPMENT.moralePerLevel,
              defense: level * DEVELOPMENT.defensePerLevel
            }}
          />
        </span>
        {editable && !top && (
          <Button
            disabled={problem !== null}
            onClick={() => issue(command)}
            title={problem ? formatMessage(t, problem, game) : t('planet.developHint', { morale: DEVELOPMENT.moralePerLevel, defense: DEVELOPMENT.defensePerLevel })}
            variant="outline" tone="emerald" size="xs" className="min-h-8 gap-1.5 py-0"
          >
            {t('planet.develop')}
            <Cost credits={price.credits} alloys={price.alloys} have={empire} />
          </Button>
        )}
      </span>
    </div>
  )
}
