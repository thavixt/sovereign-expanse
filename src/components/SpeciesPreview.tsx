import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { SHIPS } from '../game/data/ships'
import type { SpeciesId } from '../game/data/species'
import type { ShipType } from '../game/types'
import { drawShip, SHIP_SIZE } from '../tactical/shipShapes'

/** The ships shown, smallest first, side by side at the same zoom. */
const SHOWN: ShipType[] = ['frigate', 'destroyer', 'cruiser', 'battleship']
const HEIGHT = 64
const ZOOM = 0.95

/** A few of a species' warships as its 2D battles draw them, in the empire's colour. */
export default function SpeciesPreview({ species, color }: { species: SpeciesId; color: number }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLCanvasElement>(null)
  const width = SHOWN.reduce((w, type) => w + SHIP_SIZE[type] * 2.6 * ZOOM, 8)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.ceil(width * dpr)
    canvas.height = HEIGHT * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, HEIGHT)
    let x = 4
    for (const type of SHOWN) {
      const r = SHIP_SIZE[type] * 1.3 * ZOOM
      ctx.save()
      ctx.translate(x + r, HEIGHT / 2)
      // Facing up and to the right, as if setting out.
      ctx.rotate(-Math.PI / 2)
      drawShip(ctx, type, SHIP_SIZE[type] * ZOOM, color, SHIPS[type].attack > 0, species)
      ctx.restore()
      x += r * 2
    }
  }, [species, color, width])

  return <canvas ref={ref} role="img" aria-label={t('species.preview', { species: t(`species.name.${species}`) })} style={{ width, height: HEIGHT }} className="shrink-0" />
}
