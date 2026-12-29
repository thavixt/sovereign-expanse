import { useTranslation } from 'react-i18next'

/**
 * Every control, by screen: `rules.controls.<id>` names the action, `<id>How` says how.
 * Keep it complete: a new key binding or gesture belongs here (and in the README's table).
 */
const SECTIONS = {
  start: ['campaign', 'newGame', 'online'],
  galaxy: ['pan', 'view', 'minimap', 'select', 'selectSeveral', 'cycle', 'move', 'home', 'rename'],
  time: ['pause', 'speed'],
  panels: ['planet', 'research', 'diplomacy', 'fleets', 'overview', 'events', 'goal', 'tooltip', 'close', 'popups', 'menu', 'exitToMenu', 'mute'],
  planets: ['build', 'ships', 'nameColony'],
  battles: ['battleSelect', 'battleOrders', 'battlePause', 'battleSpeed', 'battleAutoResolve', 'battleWithdraw'],
} as const

export default function ControlsRules() {
  const { t } = useTranslation()
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-slate-500">
        <tr>
          <th className="py-1 pr-3 font-medium">{t('rules.controls.action')}</th>
          <th className="py-1 font-medium">{t('rules.controls.how')}</th>
        </tr>
      </thead>
      {Object.entries(SECTIONS).map(([section, ids]) => (
        <tbody key={section}>
          <tr>
            <th colSpan={2} scope="colgroup" className="pt-4 pb-1 text-xs font-semibold tracking-wider text-slate-500 uppercase">
              {t(`rules.controls.section.${section}`)}
            </th>
          </tr>
          {ids.map((id) => (
            <tr key={id} className="border-t border-slate-800 align-top">
              <td className="py-1.5 pr-3 text-slate-200">{t(`rules.controls.${id}`)}</td>
              <td className="py-1.5 text-slate-400">{t(`rules.controls.${id}How`)}</td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  )
}
