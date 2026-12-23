import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { validateCommand } from '../game/commands'
import { EMPIRE_NAME_MAX, RENAME_COST } from '../game/data/empires'
import { creditPrice } from '../game/economy/money'
import { renameCost } from '../game/rename'
import { empireName, formatMessage } from '../i18n/message'
import { useGameStore } from '../store/gameStore'
import Cost from './ui/Cost'
import Button from './ui/Button'

/** A new name for the player's empire (from the top bar), for credits by population (rename.ts). */
export default function RenameEmpireDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const game = useGameStore((s) => s.game)
  const { issue } = useGameStore.getState()
  const [name, setName] = useState(() => (game ? empireName(t, game.empires[game.playerId]) : ''))

  // Space closes it, as it does every panel, except while typing the name.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.target instanceof HTMLInputElement || useGameStore.getState().optionsOpen) return
      e.preventDefault()
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  if (!game) return null
  const empire = game.empires[game.playerId]
  const command = { type: 'renameEmpire', empireId: game.playerId, name } as const
  const problem = validateCommand(game, command)
  // A generated name (with its title) is only known here, translated: the same text is no change either.
  const unchanged = name.trim() === empireName(t, empire)
  // Nothing to complain about before the name is changed.
  const shown = problem && problem.key !== 'error.nameUnchanged' ? formatMessage(t, problem, game) : null
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!unchanged && issue(command)) onClose()
  }

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-30 flex items-center justify-center bg-slate-950/70 pad-safe-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-200 shadow-2xl"
      >
        <header className="mb-3 flex items-start gap-3">
          <h2 id="rename-title" className="flex-1 text-lg font-semibold">
            {t('rename.title')}
          </h2>
          <Button onClick={onClose} aria-label={t('rename.close')} className="text-slate-500 hover:text-white">
            ✕
          </Button>
        </header>
        <input
          type="text"
          autoFocus
          value={name}
          maxLength={EMPIRE_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.target.select()}
          aria-label={t('rename.name')}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-sky-400 focus:outline-none"
        />
        <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-slate-300">
          {t('rename.cost')} <Cost {...creditPrice(empire, renameCost(game, game.playerId))} have={empire} />
        </p>
        <p className="mt-1 text-xs text-slate-400">{t('rename.hint', { credits: RENAME_COST.perPopulation, min: RENAME_COST.min })}</p>
        {shown && <p className="mt-2 text-xs text-red-300">{shown}</p>}
        <Button
          type="submit"
          disabled={problem !== null || unchanged}
          className="mt-4 w-full rounded-lg bg-sky-500 py-2 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
        >
          {t('rename.confirm')}
        </Button>
      </form>
    </div>
  )
}
