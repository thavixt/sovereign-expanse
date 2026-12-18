import type { TFunction } from 'i18next'
import type { MissionNames } from '../../game/campaign/missions'

/** A mission's empire names in the player's language: its own, the rival's, and a second rival's if it has one. */
export function missionNames(t: TFunction, missionId: string): MissionNames {
  const other = t(`campaign.${missionId}.other`, { defaultValue: '' })
  return { empire: t(`campaign.${missionId}.empire`), rival: t(`campaign.${missionId}.rival`), ...(other ? { other } : {}) }
}
