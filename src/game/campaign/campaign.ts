// A campaign mission while it is played: its goals, one after another, its story beats, and the
// features it locks. Checked after every tick and every command, like victory (victory.ts), whose
// own rule (take every rival's last colony) doesn't apply to a mission: its goals win it.
import { createGame } from '../galaxy/setup'
import { updateVisibility } from '../galaxy/visibility'
import { TICKS_PER_DAY } from '../data/time'
import type { CampaignLock, CampaignSignal, Difficulty, GameState } from '../types'
import { CAMPAIGNS, MISSIONS, type Mission, type MissionNames } from './missions'

/** The mission being played, if any. */
export const missionOf = (state: GameState): Mission | undefined => (state.campaign ? MISSIONS[state.campaign.mission] : undefined)

/** Whether a mission opens its campaign (its species' first): it starts with the campaign's prologue. */
export const opensCampaign = (mission: Mission): boolean => CAMPAIGNS[mission.campaign].missions[0] === mission.id

/** Whether a mission closes its campaign (its species' last): its debriefing is followed by the campaign's epilogue. */
export const closesCampaign = (mission: Mission): boolean => CAMPAIGNS[mission.campaign].missions.at(-1) === mission.id

/** Whether a mission keeps this feature out of the game. */
/** Alliances are locked in every mission without being listed in its locks (they would break its story). */
export const isLocked = (state: GameState, lock: CampaignLock): boolean =>
  lock === 'alliances' ? state.campaign !== undefined : (state.campaign?.locks.includes(lock) ?? false)

/**
 * A new game of a mission: its seed and size, its species and colour, no random events,
 * diplomacy or megaprojects (unless a mission brings them in), then its own setup. It starts with
 * its briefing, after the campaign's prologue (`intro`: the story so far) if it opens its campaign. `names`: the player's empire and the rivals', in the player's language.
 */
export function createMission(missionId: string, difficulty: Difficulty, names: MissionNames): GameState {
  const mission = MISSIONS[missionId]
  const game = createGame({
    seed: mission.seed,
    galaxySize: mission.galaxySize,
    rivals: mission.rivals,
    difficulty,
    empireName: names.empire,
    empireColor: mission.color,
    randomEvents: mission.options?.randomEvents ?? false,
    diplomacy: mission.options?.diplomacy ?? false,
    megaprojects: mission.options?.megaprojects ?? false,
    species: mission.species,
    ...(mission.options?.unrest !== undefined ? { unrest: mission.options.unrest } : {}),
  })
  const s = mission.setup(game, names)
  const refs = mission.refs?.(s)
  return updateVisibility({ ...s, campaign: { mission: mission.id, goal: 0, story: opensCampaign(mission) ? 'intro' : 'briefing', locks: [...mission.locks], ...(refs ? { refs } : {}) } })
}

/** Moves on past every goal already met; after the last, the debriefing. Nothing moves while a story beat waits. */
export function checkCampaign(given: GameState): GameState {
  const mission = missionOf(given)
  const before = given.campaign
  if (!mission || !before || given.outcome || before.story !== null || before.goal >= mission.goals.length) return given
  // The mission's own doings first (scripted arrivals, a story beat…), then its failure condition.
  const state = mission.update ? mission.update(given) : given
  const campaign = state.campaign!
  if (campaign.story) return state
  if (mission.fail?.(state)) return { ...state, outcome: { result: 'defeat', tick: state.tick } }
  let goal = campaign.goal
  while (goal < mission.goals.length && mission.goals[goal].done?.(state)) goal++
  // A goal still open past its deadline loses the mission (a later goal's too: it can't be met in time).
  if (mission.goals.slice(goal).some((g) => g.deadline !== undefined && dayOf(state.tick) > g.deadline)) return { ...state, campaign: { ...campaign, goal }, outcome: { result: 'defeat', tick: state.tick } }
  if (goal === campaign.goal) return state
  return { ...state, campaign: { ...campaign, goal, story: goal >= mission.goals.length ? afterGoals(mission) : null } }
}

/** The story beat after the last goal: the mission's choice if it has one, else the debriefing. */
const afterGoals = (mission: Mission): string => (mission.choice ? 'choice' : 'debriefing')

/** The player did something in the interface: the goal waiting for it is met. */
export function campaignSignal(state: GameState, signal: CampaignSignal): GameState {
  const mission = missionOf(state)
  const campaign = state.campaign
  if (!mission || !campaign || campaign.story !== null || mission.goals[campaign.goal]?.signal !== signal) return state
  const goal = campaign.goal + 1
  return checkCampaign({ ...state, campaign: { ...campaign, goal, story: goal >= mission.goals.length ? afterGoals(mission) : null } })
}

/**
 * The story beat was read: after the prologue comes the briefing; after the debriefing the mission is
 * won, once the campaign's epilogue (`outro`) is read too if the mission closes its campaign.
 */
export function campaignContinue(state: GameState): GameState {
  const campaign = state.campaign
  const mission = missionOf(state)
  if (!campaign?.story || !mission) return state
  if (campaign.story === 'intro') return { ...state, campaign: { ...campaign, story: 'briefing' } }
  // A choice is answered, not read past (campaignChoose).
  if (campaign.story === 'choice') return state
  if (campaign.story === 'debriefing' && closesCampaign(mission)) return { ...state, campaign: { ...campaign, story: 'outro' } }
  const read = { ...state, campaign: { ...campaign, story: null } }
  return campaign.story === 'debriefing' || campaign.story === 'outro' ? { ...read, outcome: { result: 'victory', tick: state.tick } } : checkCampaign(read)
}

/** 1-based day number of a tick (as step.ts's dayOf, which can't be imported here without a cycle). */
const dayOf = (tick: number) => Math.floor(tick / TICKS_PER_DAY) + 1

/** The answer to a mission's choice: kept in refs (`choice`), and the debriefing that goes with it follows. */
export function campaignChoose(state: GameState, choice: string): GameState {
  const campaign = state.campaign
  if (campaign?.story !== 'choice' || !missionOf(state)?.choice?.includes(choice)) return state
  return { ...state, campaign: { ...campaign, story: 'debriefing', refs: { ...campaign.refs, choice } } }
}
