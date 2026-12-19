import type { TFunction } from 'i18next'
import type { MissionNames } from '../../game/campaign/missions'

/** A mission's empire names in the player's language: its own, the rival's, and more rivals' if it has them. */
export function missionNames(t: TFunction, missionId: string): MissionNames {
  const extra = (key: 'other' | 'third' | 'fourth' | 'fifth') => {
    const name = t(`campaign.${missionId}.${key}`, { defaultValue: '' })
    return name ? { [key]: name } : {}
  }
  return { empire: t(`campaign.${missionId}.empire`), rival: t(`campaign.${missionId}.rival`), ...extra('other'), ...extra('third'), ...extra('fourth'), ...extra('fifth') }
}
