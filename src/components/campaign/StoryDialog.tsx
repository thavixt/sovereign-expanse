import { useTranslation } from 'react-i18next'
import { CAMPAIGN_IDS, MISSIONS } from '../../game/campaign/missions'
import { useGameStore } from '../../store/gameStore'
import { SPECIES_ICON } from '../icons'
import Kbd from '../ui/Kbd'
import { sceneFor } from '../../render/cinematics/cinematic'
import NarratedStory from './NarratedStory'

/**
 * A campaign story beat: the prologue that opens a species' campaign or the epilogue that closes it
 * (told by a narrator under the campaign's name), or the briefing and the debriefing (the speaker and their
 * words), with Continue (or Space). The game waits until it is read; after the debriefing the mission
 * is won.
 */
export default function StoryDialog() {
  const { t } = useTranslation()
  const missionId = useGameStore((s) => s.game?.campaign?.mission)
  const story = useGameStore((s) => s.game?.campaign?.story)
  // The answer to the mission's choice, if it has one: it picks the debriefing.
  const chosen = useGameStore((s) => s.game?.campaign?.refs?.choice)
  const mission = missionId ? MISSIONS[missionId] : undefined
  if (!mission || !story) return null
  const { issue } = useGameStore.getState()
  const read = () => {
    const game = useGameStore.getState().game
    if (game) issue({ type: 'campaignContinue', empireId: game.playerId })
  }
  const choose = (choice: string) => {
    const game = useGameStore.getState().game
    if (game) issue({ type: 'campaignChoose', empireId: game.playerId, choice })
  }
  const choosing = story === 'choice' && mission.choice
  // The prologue and the epilogue are the narrator's, under the campaign's name.
  const narrated = story === 'intro' || story === 'outro'
  const beat = story === 'debriefing' && mission.choice && chosen ? `debriefing_${chosen}` : story
  const textKey =
    story === 'intro' ? `campaign.prologue.${mission.campaign}` : story === 'outro' ? `campaign.epilogue.${mission.campaign}` : `campaign.${mission.id}.story.${beat}`
  const paragraphs = t(textKey).split('\n\n')
  // A prologue or epilogue with a cinematic plays it beside the text.
  const scene = narrated ? sceneFor(mission.campaign, story === 'intro' ? 'prologue' : 'epilogue') : undefined

  return (
    <div className="pointer-events-auto fixed inset-x-0 bottom-0 top-(--top-bar-h) z-35 flex items-center justify-center bg-slate-950/60 pad-safe-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="story-title"
        className={`flex max-h-full w-full flex-col rounded-2xl border border-amber-400/40 bg-slate-900 p-6 shadow-2xl ${scene ? 'max-w-5xl' : narrated ? 'max-w-xl' : 'max-w-lg'}`}
      >
        <p className="text-xs font-semibold tracking-wider text-amber-300/80 uppercase">
          {narrated
            ? t(`campaign.story.${story === 'intro' ? 'prologue' : 'epilogue'}`, { number: CAMPAIGN_IDS.indexOf(mission.campaign) + 1 })
            : `${t(`campaign.missions.${mission.id}`)} · ${t(`campaign.story.${story === 'debriefing' || story === 'briefing' || story === 'choice' ? story : 'interlude'}`)}`}
        </p>
        <h2 id="story-title" className="mt-2 flex items-center gap-2 text-lg font-semibold text-slate-100">
          <span aria-hidden="true">{SPECIES_ICON[mission.species]}</span>
          {narrated ? t(`campaign.names.${mission.campaign}`) : t(`campaign.speaker.${mission.speaker}`)}
        </h2>
        {/* The narrator's words are upright; the speakers' are in italics. A long text scrolls. */}
        {scene ? (
          <NarratedStory key={textKey} scene={scene} textKey={textKey} paragraphs={paragraphs} />
        ) : (
          <div className={`mt-3 min-h-0 space-y-3 overflow-y-auto text-[15px] leading-relaxed text-slate-300 ${narrated ? '' : 'italic'}`}>
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        )}
        <div className="mt-6 flex shrink-0 flex-wrap justify-end gap-2">
          {choosing ? (
            // A choice has no Continue: one of its answers must be picked.
            mission.choice!.map((answer) => (
              <button
                key={answer}
                type="button"
                onClick={() => choose(answer)}
                className="rounded-lg border border-amber-400/70 px-4 py-2 font-semibold text-amber-100 hover:bg-amber-400 hover:text-slate-950"
              >
                {t(`campaign.${mission.id}.choice.${answer}`)}
              </button>
            ))
          ) : (
            <button
              type="button"
              autoFocus
              aria-keyshortcuts="Space"
              onClick={read}
              className="flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-300"
            >
              {t('campaign.story.continue')}
              <Kbd k="Space" colors="border-slate-900/50 bg-amber-100 text-slate-950" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
