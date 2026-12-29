import { usePanelGame } from '../../store/panelGame'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MEGAPROJECTS } from '../../game/data/megaprojects'
import { REPEATABLE_TECHS, SPECIES_TECHS, TECH_TREE, TECHS } from '../../game/data/techs'
import { empireReport } from '../../game/economy/economy'
import { hasTech, repeatLevel } from '../../game/economy/modifiers'
import { missingRequirement, researchBlocker, researchDaysLeft, researchPaid, researchPrice, researchProgress, techCost, waitingResearch } from '../../game/economy/research'
import { levelsReached, shownLevel } from './techLevels'
import Cost from '../ui/Cost'
import { activeSite, siteShare } from '../../game/megaprojects/sites'
import type { TechId } from '../../game/types'
import { useGameStore, useMe } from '../../store/gameStore'
import { RESEARCH_ICON } from '../icons'
import MegaprojectSection from './MegaprojectSection'
import TechCard, { type TechStatus } from './TechCard'
import TechTree from './TechTree'
import { TREE_ROWS } from './techTreeLayout'
import CloseButton from '../ui/CloseButton'
import { speciesLabel } from '../speciesText'
import Button from '../ui/Button'
import { cn } from '../ui/cn'

/** The tech tree: the current project, its progress and the queue, then the tree as a graph, a tech's card opening beside its node. */
export default function ResearchPanel() {
  const { t } = useTranslation()
  const game = usePanelGame()
  const me = useMe()
  const [picked, setPicked] = useState<TechId | null>(null)
  // Space closes an open card first, then (as usual) the panel.
  useEffect(() => {
    if (picked === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || useGameStore.getState().optionsOpen) return
      e.preventDefault()
      e.stopImmediatePropagation()
      setPicked(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [picked])
  const { setResearchOpen, setBombTargetingOpen, issue } = useGameStore.getState()
  if (!game) return null

  const empire = game.empires[me]
  const perDay = empireReport(game, empire.id).research
  const current = empire.researching
  const site = activeSite(game, empire.id)
  const daysLeft = researchDaysLeft(empire, perDay)
  const waiting = waitingResearch(empire)
  const editable = !game.outcome
  // The five branches, each but the superweapons ending with its repeatable, and the empire's own species' two techs last.
  const rows: { id: string; title: string; techs: readonly TechId[] }[] = [
    ...TREE_ROWS.map((branch) => ({
      id: branch,
      title: t(`researchBranch.${branch}`),
      techs: branch === 'superweapons' ? TECH_TREE[branch] : [...TECH_TREE[branch], REPEATABLE_TECHS[branch].id],
    })),
    ...(empire.species ? [{ id: 'species', title: t('researchBranch.species', { species: speciesLabel(t, empire.species) }), techs: SPECIES_TECHS[empire.species] }] : []),
  ]
  const close = () => setResearchOpen(false)
  const choose = (tech: TechId | null) => issue({ type: 'setResearch', empireId: empire.id, tech })
  const queue = (tech: TechId) => issue({ type: 'queueResearch', empireId: empire.id, tech })
  const unqueue = (tech: TechId) => issue({ type: 'unqueueResearch', empireId: empire.id, tech })
  const queuePosition = (tech: TechId) => {
    const i = empire.researchQueue.indexOf(tech)
    return i < 0 ? undefined : i + 1
  }

  const statusOf = (tech: TechId): TechStatus =>
    hasTech(empire, tech) ? 'researched' : tech === current ? 'researching' : researchBlocker(empire, tech) ? 'locked' : 'available'
  const shownAs = (tech: TechId) => shownLevel(empire, tech)
  const repeatLevelOf = (tech: TechId) => (TECHS[tech].repeatable ? repeatLevel(empire, tech) : null)
  // The first tech that can be started or queued: a campaign hint to queue research rings its node.
  const hintTech = rows.flatMap((row) => row.techs).map(shownAs).find((tech) => statusOf(tech) === 'available' && queuePosition(tech) === undefined) ?? null
  // The node whose card is open: it stays open as researching a level moves the node on to the next.
  const selected = picked
  const card = (tech: TechId) => {
    const levels = levelsReached(empire, tech)
    return (
      <TechCard
        tech={tech}
        status={statusOf(tech)}
        progress={researchProgress(empire, tech)}
        onResearch={editable ? () => choose(tech) : undefined}
        onStop={editable ? () => choose(null) : undefined}
        queuePosition={queuePosition(tech)}
        price={researchPaid(empire, tech) ? null : researchPrice(empire, tech)}
        have={empire}
        cost={techCost(empire, tech)}
        needs={missingRequirement(empire, tech)}
        levels={levels ? { level: TECHS[tech].level ?? 1, max: levels.max } : undefined}
        repeatLevel={repeatLevelOf(tech) ?? undefined}
        onQueue={editable ? () => queue(tech) : undefined}
        onUnqueue={editable ? () => unqueue(tech) : undefined}
      />
    )
  }

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-20 flex items-center justify-center bg-slate-950/70 pad-safe-0 sm:pad-safe-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="research-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col overflow-hidden border-slate-700 bg-slate-900 text-slate-200 shadow-2xl sm:h-auto sm:max-h-[90dvh] sm:max-w-7xl sm:rounded-2xl sm:border"
      >
        <header className="flex items-start gap-3 border-b border-slate-700/70 px-5 py-4">
          <div className="flex-1">
            <h2 id="research-title" className="text-xl font-semibold">
              <span className="text-violet-300">{RESEARCH_ICON}</span> {t('research.title')}
            </h2>
            <p className="text-sm text-slate-400">{t('research.perDay', { value: Math.round(perDay * 10) / 10 })}</p>
          </div>
          {empire.atomicBombs > 0 && editable && (
            <Button
              onClick={() => {
                setResearchOpen(false)
                setBombTargetingOpen(true)
              }}
              variant="solid" tone="red" size="sm" className="rounded-md"
            >
              ☢ {t('bomb.open', { count: empire.atomicBombs })}
            </Button>
          )}
          <CloseButton onClick={close} label={t('research.close')} />
        </header>

        <section className="border-b border-slate-700/70 px-5 py-3" aria-label={t('research.current')}>
          <h3 className="mb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('research.current')}</h3>
          {site ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-amber-300">{t(`megaproject.${site.project}`)}</span>
              <div className="h-2 min-w-40 flex-1 rounded-full bg-slate-950">
                <div className="h-full rounded-full bg-amber-400" style={{ width: `${siteShare(site) * 100}%` }} />
              </div>
              <span className="text-sm text-slate-400 tabular-nums">
                {t('research.progress', { points: Math.floor(site.progress), cost: MEGAPROJECTS[site.project].cost })}
                {current && ` · ${t('megaprojects.techWaits', { tech: t(`tech.${current}`) })}`}
              </span>
            </div>
          ) : waiting ? (
            <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-amber-300">
              {t('research.waiting', { tech: t(`tech.${waiting}`) })}
              <Cost credits={researchPrice(empire, waiting).credits} alloys={researchPrice(empire, waiting).alloys} have={empire} />
            </p>
          ) : current ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-semibold text-sky-200">{t(`tech.${current}`)}</span>
              <div className="h-2 min-w-40 flex-1 rounded-full bg-slate-950">
                <div
                  className="h-full rounded-full bg-sky-400"
                  style={{ width: `${Math.min(1, researchProgress(empire, current) / techCost(empire, current)) * 100}%` }}
                />
              </div>
              <span className="text-sm text-slate-400 tabular-nums">
                {t('research.progress', { points: Math.floor(researchProgress(empire, current)), cost: techCost(empire, current) })}
                {' · '}
                {daysLeft !== null ? t('research.daysLeft', { count: daysLeft }) : t('research.stalled')}
              </span>
            </div>
          ) : (
            <p className={cn('text-sm', perDay > 0 ? 'text-amber-300' : 'text-slate-400')}>
              {t('research.none')}. {perDay > 0 ? t('research.noneWarning') : t('research.noLabs')}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
            <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">{t('research.queueTitle')}</span>
            {empire.researchQueue.length === 0 ? (
              <span className="text-xs text-slate-500">{t('research.queueEmpty')}</span>
            ) : (
              <ol className="flex flex-wrap items-center gap-1.5">
                {empire.researchQueue.map((tech, i) => (
                  <li key={tech} className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/60 py-0.5 pr-1 pl-2">
                    <span className="text-slate-500 tabular-nums">{i + 1}.</span>
                    <span>{t(`tech.${tech}`)}</span>
                    {editable && (
                      <Button
                        onClick={() => unqueue(tech)}
                        aria-label={t('research.unqueue', { tech: t(`tech.${tech}`) })}
                        variant="ghost" className="px-1"
                      >
                        ✕
                      </Button>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <p className="text-sm text-slate-400">{t('research.treeHint')}</p>
          <TechTree
            rows={rows}
            statusOf={statusOf}
            progressOf={(tech) => researchProgress(empire, tech)}
            costOf={(tech) => techCost(empire, tech)}
            queuePositionOf={queuePosition}
            shownAs={shownAs}
            levelsOf={(tech) => levelsReached(empire, tech)}
            repeatLevelOf={repeatLevelOf}
            selected={selected}
            onSelect={setPicked}
            renderCard={card}
            hintTech={hintTech}
          />
          {game.options.megaprojects && <MegaprojectSection game={game} />}
        </div>
      </div>
    </div>
  )
}
