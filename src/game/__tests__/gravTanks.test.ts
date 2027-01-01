import { describe, expect, it } from 'vitest'
import { validateCommand } from '../commands'
import { invasionTroops } from '../combat/combat'
import { GRAV, TROOPS_PER_TRANSPORT } from '../data/combat'
import { SHIPS } from '../data/ships'
import type { FleetId, GameState, ShipId, ShipType } from '../types'
import { edit, homeworld, newGame, run } from './helpers'

/** The player's fleet of these ships above the rival's homeworld, its defense down and its population set. */
function landing(types: ShipType[], population: number, species?: 'brood') {
  const base = newGame(species ? { species } : {})
  const rival = base.empireOrder[1]
  const s = edit(base, (d) => {
    d.fleets = {}
    const home = homeworld(d, rival)
    home.colony!.defense = 0
    home.colony!.population = population
    d.fleets['mine' as FleetId] = {
      id: 'mine' as FleetId,
      owner: d.playerId,
      ships: types.map((type, i) => ({ id: `mine-${i}` as ShipId, type, hull: SHIPS[type].hull })),
      systemId: home.systemId,
      path: [],
      progress: 0,
    }
  })
  return { s, rival, planetId: homeworld(s, rival).id, fleetId: 'mine' as FleetId }
}
const transports = (s: GameState, type: ShipType) => (s.fleets['mine' as FleetId]?.ships ?? []).filter((sh) => sh.type === type).length

describe('the Grav Transport', () => {
  it('needs the Grav Tanks research', () => {
    const s = edit(newGame(), (d) => {
      d.empires[d.playerId].credits = 5000
      d.empires[d.playerId].alloys = 5000
    })
    const order = { type: 'buildShip' as const, empireId: s.playerId, planetId: homeworld(s).id, ship: 'gravTransport' as const }
    expect(validateCommand(s, order)?.key).toBe('error.needsTech')
    const taught = edit(s, (d) => void (d.empires[d.playerId].techs = [...d.empires[d.playerId].techs, 'improvedDrives', 'gravTanks']))
    expect(validateCommand(taught, order)).toBeNull()
  })

  it('lands a share of a Troop Transport’s troops, for every species', () => {
    const { s } = landing(['troopTransport', 'gravTransport', 'gravTransport'], 4)
    expect(invasionTroops(s.fleets['mine' as FleetId], s.empires[s.playerId])).toBeCloseTo(TROOPS_PER_TRANSPORT * (1 + 2 * GRAV.troopsShare))
    const brood = landing(['gravTransport'], 4, 'brood')
    expect(invasionTroops(brood.s.fleets['mine' as FleetId], brood.s.empires[brood.s.playerId])).toBeCloseTo(8 * GRAV.troopsShare)
  })

  it('can invade on its own', () => {
    const { s, planetId, fleetId } = landing(['gravTransport', 'gravTransport'], 2)
    expect(validateCommand(s, { type: 'invade', empireId: s.playerId, fleetId, planetId })).toBeNull()
    const after = run(s, { type: 'invade', empireId: s.playerId, fleetId, planetId })
    expect(after.planets[planetId].colony!.owner).toBe(s.playerId)
  })

  it('is crewed again first by survivors, then Troop Transports', () => {
    // 2 troop transports (10) + 2 grav (8) = 18 troops against 2 defenders: 16 survive.
    const { s, planetId, fleetId } = landing(['troopTransport', 'troopTransport', 'gravTransport', 'gravTransport'], 2)
    const after = run(s, { type: 'invade', empireId: s.playerId, fleetId, planetId })
    // 16 survivors: two Grav Transports (4 each) then one Troop Transport (5); 3 left over.
    expect(transports(after, 'gravTransport')).toBe(2)
    expect(transports(after, 'troopTransport')).toBe(1)
  })
})
