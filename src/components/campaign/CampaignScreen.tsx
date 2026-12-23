import { useEffect, useState } from 'react'
import { missionNames } from './missionNames'
import { useTranslation } from 'react-i18next'
import { CAMPAIGN_IDS, CAMPAIGNS, MISSION_ORDER, MISSIONS } from '../../game/campaign/missions'
import { DIFFICULTIES, type Difficulty } from '../../game/types'
import { loadCampaignProgress } from '../../persistence'
import { useGameStore } from '../../store/gameStore'
import { SPECIES_ICON } from '../icons'
import CloseButton from '../ui/CloseButton'
import SegmentedControl from '../ui/SegmentedControl'
import Button from '../ui/Button'
import clsx from 'clsx'

/**
 * The campaign, from the start screen: the five campaigns in playing order, each with its
 * missions (done, next or locked; those not built yet say so), and a difficulty to play at.
 */
export default function CampaignScreen() {
  const { t } = useTranslation()
  const { setCampaignScreenOpen, startMission } = useGameStore.getState()
  const [progress] = useState(loadCampaignProgress)
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const close = () => setCampaignScreenOpen(false)
  // The first mission not done yet is the one to play next (strictly in order).
  const next = MISSION_ORDER.find((m) => !progress.done[m.id])?.id

  // Space closes it, as it does every panel (Esc opens the menu over it).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || useGameStore.getState().optionsOpen) return
      e.preventDefault()
      useGameStore.getState().setCampaignScreenOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const play = (missionId: string) => startMission(missionId, difficulty, missionNames(t, missionId))

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 pad-safe-0 sm:pad-safe-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-title"
        className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden border-slate-700 bg-slate-900 shadow-2xl sm:rounded-2xl sm:border"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div>
            <h2 id="campaign-title" className="text-xl font-semibold text-sky-300">
              {t('campaign.title')}
            </h2>
            <p className="mt-1 text-sm text-slate-400">{t('campaign.intro')}</p>
          </div>
          <CloseButton onClick={close} label={t('campaign.close')} />
        </header>

        <div className="border-b border-slate-800 px-5 py-3">
          <span className="mb-1.5 block text-xs font-semibold tracking-wider text-slate-400 uppercase">{t('campaign.difficulty')}</span>
          <SegmentedControl value={difficulty} options={DIFFICULTIES.map((d) => ({ value: d, label: t(`difficulty.${d}`) }))} onChange={setDifficulty} />
        </div>

        <ol className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {CAMPAIGN_IDS.map((id, campaignIndex) => (
            <li key={id}>
              <h3 className="flex items-baseline gap-2 text-base font-semibold text-slate-100">
                <span aria-hidden="true">{SPECIES_ICON[CAMPAIGNS[id].species]}</span>
                <span>
                  {campaignIndex + 1}. {t(`campaign.names.${id}`)}
                </span>
                <span className="text-xs font-normal text-slate-500">{t(`species.name.${CAMPAIGNS[id].species}`)}</span>
              </h3>
              <p className="mb-2 text-sm text-slate-400">{t(`campaign.blurbs.${id}`)}</p>
              <ol className="space-y-1">
                {CAMPAIGNS[id].missions.map((missionId, missionIndex) => {
                  const index = campaignIndex * 5 + missionIndex;
                  const built = missionId in MISSIONS
                  const done = progress.done[missionId]
                  // In dev builds every built mission is open, whatever the progress, for testing.
                  const open = built && (import.meta.env.DEV || done !== undefined || missionId === next)
                  return (
                    <li
                      key={missionId}
                      className={clsx('flex items-center gap-3 rounded-lg border px-3 py-2', missionId === next && built ? 'border-sky-500/60 bg-sky-500/10' : 'border-slate-800')}
                    >
                      <span className="w-20 shrink-0 text-xs text-slate-500">{t('campaign.missionNumber', { number: index + 1 })}</span>
                      <span className="min-w-0 flex-1">
                        <span className={clsx('block text-sm font-medium', open ? 'text-slate-100' : 'text-slate-500')}>{t(`campaign.missions.${missionId}`)}</span>
                        {built && <span className="block text-xs text-slate-400">{t(`campaign.${missionId}.summary`)}</span>}
                      </span>
                      {done && <span className="text-xs text-emerald-300">✓ {t('campaign.done', { difficulty: t(`difficulty.${done}`) })}</span>}
                      {open ? (
                        <Button
                          onClick={() => play(missionId)}
                          className={clsx('rounded-lg px-3 py-1.5 text-sm font-semibold', done ? 'border border-slate-600 text-slate-200 hover:border-slate-400' : 'bg-sky-500 text-slate-950 hover:bg-sky-400')}
                        >
                          {done ? t('campaign.playAgain') : t('campaign.play')}
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-500">{built ? `🔒 ${t('campaign.locked')}` : t('campaign.comingSoon')}</span>
                      )}
                    </li>
                  )
                })}
              </ol>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
