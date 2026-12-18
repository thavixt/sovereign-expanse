import { useTranslation } from 'react-i18next'
import { MISSIONS } from '../../game/campaign/missions'
import { useGameStore } from '../../store/gameStore'
import { SPECIES_ICON } from '../icons'
import Kbd from '../ui/Kbd'

/**
 * A campaign story beat (the briefing, the debriefing): the speaker, their words, and Continue
 * (or Space). The game waits until it is read; after the debriefing the mission is won.
 */
export default function StoryDialog() {
  const { t } = useTranslation()
  const missionId = useGameStore((s) => s.game?.campaign?.mission)
  const story = useGameStore((s) => s.game?.campaign?.story)
  const mission = missionId ? MISSIONS[missionId] : undefined
  if (!mission || !story) return null
  const { issue } = useGameStore.getState()
  const read = () => {
    const game = useGameStore.getState().game
    if (game) issue({ type: 'campaignContinue', empireId: game.playerId })
  }
  const paragraphs = t(`campaign.${mission.id}.story.${story}`).split('\n\n')

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-35 flex items-center justify-center bg-slate-950/60 pad-safe-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="story-title"
        className="w-full max-w-lg rounded-2xl border border-amber-400/40 bg-slate-900 p-6 shadow-2xl"
      >
        <p className="text-xs font-semibold tracking-wider text-amber-300/80 uppercase">
          {t(`campaign.missions.${mission.id}`)} · {t(`campaign.story.${story === 'debriefing' ? 'debriefing' : 'briefing'}`)}
        </p>
        <h2 id="story-title" className="mt-2 flex items-center gap-2 text-lg font-semibold text-slate-100">
          <span aria-hidden="true">{SPECIES_ICON[mission.species]}</span>
          {t(`campaign.speaker.${mission.speaker}`)}
        </h2>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-slate-300 italic">
          {paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            autoFocus
            aria-keyshortcuts="Space"
            onClick={read}
            className="flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-300"
          >
            {t('campaign.story.continue')}
            <Kbd k="Space" className="border-slate-900/40 bg-amber-200/60 text-slate-900" />
          </button>
        </div>
      </div>
    </div>
  )
}
