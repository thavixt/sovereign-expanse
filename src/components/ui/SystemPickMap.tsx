import type { GameState, SystemId } from '../../game/types'
import { cssColor, systemName } from '../../i18n/message'

const PADDING = 40

interface Props {
  game: GameState
  /** The systems drawn (those the player knows). */
  known: (id: SystemId) => boolean
  /** Systems that can be picked: drawn larger, and clickable. */
  pickable: ReadonlySet<SystemId>
  /** The picked system, ringed. */
  selected: SystemId | null
  onPick: (id: SystemId) => void
  /** Accessible name of the map. */
  label: string
  /** Systems to mark with an amber diamond (megaproject sites). */
  marked?: ReadonlySet<SystemId>
  /** Colour of the ring around the picked system. */
  ringColor?: string
}

/**
 * A small map of the known galaxy for picking a system: lanes, systems in the colour of whoever
 * holds them, and the pickable ones larger and clickable (atomic bomb targets, megaproject sites).
 */
export default function SystemPickMap({ game, known, pickable, selected, onPick, label, marked, ringColor = '#facc15' }: Props) {
  const systems = Object.values(game.systems).filter((s) => known(s.id))
  const xs = systems.map((s) => s.x)
  const ys = systems.map((s) => s.y)
  const minX = Math.min(...xs) - PADDING
  const minY = Math.min(...ys) - PADDING
  const width = Math.max(...xs) - minX + PADDING
  const height = Math.max(...ys) - minY + PADDING
  const ownerColor = (id: SystemId) => {
    const colony = game.systems[id].planetIds.map((pid) => game.planets[pid].colony).find((c) => c)
    return colony ? cssColor(game.empires[colony.owner].color) : '#64748b'
  }

  return (
    <svg viewBox={`${minX} ${minY} ${width} ${height}`} className="aspect-square w-full rounded-lg bg-slate-950 md:w-auto md:flex-1" role="img" aria-label={label}>
      {game.lanes
        .filter(([a, b]) => known(a) && known(b))
        .map(([a, b]) => (
          <line key={`${a}|${b}`} x1={game.systems[a].x} y1={game.systems[a].y} x2={game.systems[b].x} y2={game.systems[b].y} stroke="#334155" strokeWidth={3} />
        ))}
      {systems.map((s) => {
        const canPick = pickable.has(s.id)
        return (
          <g key={s.id} onClick={() => canPick && onPick(s.id)} className={canPick ? 'cursor-pointer' : ''}>
            {selected === s.id && <circle cx={s.x} cy={s.y} r={26} fill="none" stroke={ringColor} strokeWidth={4} />}
            {marked?.has(s.id) && <rect x={s.x - 9} y={s.y - 32} width={14} height={14} transform={`rotate(45 ${s.x} ${s.y - 25})`} fill="#fbbf24" />}
            <circle cx={s.x} cy={s.y} r={canPick ? 14 : 8} fill={ownerColor(s.id)} opacity={canPick ? 1 : 0.6} />
            <text x={s.x} y={s.y + 34} textAnchor="middle" fontSize={18} fill={canPick ? '#e2e8f0' : '#64748b'}>
              {systemName(game, s.id)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
