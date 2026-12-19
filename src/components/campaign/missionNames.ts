import type { TFunction } from 'i18next'
import type { MissionNames } from '../../game/campaign/missions'

/** A mission's empire names in the player's language: its own, the rival's, and a second and third rival's if it has them. */
export function missionNames(t: TFunction, missionId: string): MissionNames {
  const other = t(`campaign.${missionId}.other`, { defaultValue: '' })
  const third = t(`campaign.${missionId}.third`, { defaultValue: '' })
  return { empire: t(`campaign.${missionId}.empire`), rival: t(`campaign.${missionId}.rival`), ...(other ? { other } : {}), ...(third ? { third } : {}) }
}
