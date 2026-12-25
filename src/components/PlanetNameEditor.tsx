import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { PLANET_NAME_MAX } from '../game/data/empires'
import type { GameState, Planet } from '../game/types'
import { planetName } from '../i18n/message'
import { useGameStore, useMe } from '../store/gameStore'
import Button from './ui/Button'

/**
 * The planet view's title: the planet's name, and for the owner a ✎ that turns it into a field to name the
 * colony (Enter or ✓ keeps it, Esc or ✕ cancels; left empty, it goes by its system's name again).
 */
export default function PlanetNameEditor({ game, planet }: { game: GameState; planet: Planet }) {
  const { t } = useTranslation()
  const me = useMe()
  const issue = useGameStore((s) => s.issue)
  const [draft, setDraft] = useState<string | null>(null)
  const mine = planet.colony?.owner === me && !game.outcome
  const systemName = game.systems[planet.systemId].name

  if (draft === null) {
    return (
      <h2 id="planet-title" className="flex items-center gap-2 text-xl font-semibold">
        <span className="truncate">{planetName(game, planet)}</span>
        {mine && (
          <Button variant="ghost" onClick={() => setDraft(planet.name ?? '')} aria-label={t('planet.rename')} title={t('planet.rename')} className="-m-1.5 p-1.5 text-base">
            <span aria-hidden="true">✎</span>
          </Button>
        )}
      </h2>
    )
  }

  const save = () => {
    // A refused name (unchanged) just closes the field.
    if ((draft.trim() || undefined) !== planet.name) issue({ type: 'renamePlanet', empireId: me, planetId: planet.id, name: draft })
    setDraft(null)
  }

  return (
    <form
      className="flex items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <input
        type="text"
        autoFocus
        value={draft}
        maxLength={PLANET_NAME_MAX}
        placeholder={systemName}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          // Esc cancels here (and doesn't open the menu).
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            setDraft(null)
          }
        }}
        aria-label={t('planet.renameField')}
        title={t('planet.renameHint', { system: systemName })}
        className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-lg font-semibold text-slate-100 focus:border-sky-400 focus:outline-none"
      />
      <Button type="submit" variant="outline" tone="sky" size="sm" aria-label={t('planet.renameSave')}>
        ✓
      </Button>
      <Button variant="ghost" onClick={() => setDraft(null)} aria-label={t('planet.renameCancel')} className="p-1.5">
        ✕
      </Button>
    </form>
  )
}
