import { useTranslation } from 'react-i18next'
import { RESUME_COUNTDOWN_MS, RESUME_WITHOUT_THEM_MS } from '../../multiplayer/host'
import { ORDER_DELAY_SECONDS } from '../../multiplayer/lockstep'
import { CONNECT_TIMEOUT_MS } from '../../multiplayer/netStore'
import RulesSection from './RulesSection'

/** How to play → Playing online (docs/MULTIPLAYER.md): its numbers come from the code, so they stay in step. */
export default function OnlineRules() {
  const { t } = useTranslation()
  return (
    <div className="space-y-6">
      <RulesSection title={t('rules.online.startTitle')}>
        <p>{t('rules.online.start')}</p>
      </RulesSection>
      <RulesSection title={t('rules.online.lobbyTitle')}>
        <p>{t('rules.online.lobby')}</p>
      </RulesSection>
      <RulesSection title={t('rules.online.timeTitle')}>
        <p>{t('rules.online.time', { delay: ORDER_DELAY_SECONDS })}</p>
      </RulesSection>
      <RulesSection title={t('rules.online.pauseTitle')}>
        <p>{t('rules.online.pause', { countdown: RESUME_COUNTDOWN_MS / 1000, minutes: RESUME_WITHOUT_THEM_MS / 60_000 })}</p>
      </RulesSection>
      <RulesSection title={t('rules.online.dropsTitle')}>
        <p>{t('rules.online.drops', { timeout: CONNECT_TIMEOUT_MS / 1000 })}</p>
      </RulesSection>
      <RulesSection title={t('rules.online.endTitle')}>
        <p>{t('rules.online.end')}</p>
      </RulesSection>
    </div>
  )
}
