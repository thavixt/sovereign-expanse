import { describe, expect, it } from 'vitest'
import { fleetsStrength } from '../ai/strength'
import { dailyCombat, battleShips } from '../combat/combat'
import { CAPITULATION, DOMINANCE } from '../data/endgame'
import { SHIPS } from '../data/ships'
import { TICKS_PER_DAY } from '../data/time'
import { annex, dailyCapitulation, hopeless } from '../diplomacy/capitulation'
import { dailyDominance, dominanceDaysLeft, dominantEmpire } from '../dominance'
import { dailyGuards } from '../fleets/guard'
import { hopDistances } from '../galaxy/graph'
import { updateVisibility } from '../galaxy/visibility'
import { deserializeGame, serializeGame } from '../save'
import { coloniesOf } from '../state'
import type { EmpireId, Fleet, FleetId, GameState, PlanetId, ShipId, ShipType, SystemId } from '../types'
import { edit, homeworld, newGame, run } from './helpers'

const DAY = TICKS_PER_DAY
const MINE = 'f-mine' as FleetId
const FOE = 'f-foe' as FleetId

const fleet = (id: FleetId, owner: EmpireId, types: ShipType[], systemId: SystemId): Fleet => ({
  id,
  owner,
  ships: types.map((type, i) => ({ id: `${id}-${i}` as ShipId, type, hull: SHIPS[type].hull })),
  systemId,
  path: [],
  progress: 0,
})
const frigates = (n: number): ShipType[] => Array.from({ length: n }, () => 'frigate')

/** The player and one rival; `near`: a free system next to home with a planet. */
function setup(rivals = 1) {
  const base = newGame({ rivals, galaxySize: 'small' })
  const home = homeworld(base).systemId
  const hops = hopDistances(base.systems, home)
  const free = (Object.keys(base.systems) as SystemId[]).filter((id) => base.systems[id].planetIds.every((p) => !base.planets[p].colony && base.planets[p].type !== 'gas'))
  const near = free.find((id) => hops.get(id) === 1)!
  return { base, home, near, rival: base.empireOrder[1], planet: base.systems[near].planetIds[0] }
}

/** A colony of `owner` at the planet. */
const colonyAt = (s: GameState, planet: PlanetId, owner: EmpireId, population: number, defense = 0) =>
  edit(s, (d) => void (d.planets[planet].colony = { ...structuredClone(homeworld(d).colony!), owner, population, defense, construction: [], shipQueue: [] }))

describe('attacking an area', () => {
  /** 4 Frigates of the player's attacking around home; a rival colony next door. */
  function attack(types: ShipType[] = frigates(4), defense = 0, attacking = true) {
    const { base, home, near, rival, planet } = setup()
    let s = colonyAt(base, planet, rival, 2, defense)
    s = updateVisibility(edit(s, (d) => void (d.fleets = { [MINE]: { ...fleet(MINE, d.playerId, types, home), guard: { post: home, retake: true, attack: attacking } } } as GameState['fleets'])))
    return { s, home, near, rival, planet }
  }
  const goal = (s: GameState) => {
    const f = dailyGuards(s).fleets[MINE]
    return f.path.at(-1) ?? f.systemId
  }

  it('goes for an enemy colony in its area that it can beat; defending leaves it alone', () => {
    const { s, near, home } = attack()
    expect(goal(s)).toBe(near)
    expect(goal(edit(s, (d) => void (d.fleets[MINE].guard!.attack = false)))).toBe(home)
  })

  it('leaves alone a colony it can’t beat', () => {
    const { s, home } = attack(frigates(1), 400)
    expect(goal(s)).toBe(home)
  })

  it('invades a besieged colony with its own troops, and holds the siege without', () => {
    const { s, near, planet } = attack([...frigates(4), 'troopTransport'])
    const there = updateVisibility(edit(s, (d) => void (d.fleets[MINE].systemId = near)))
    expect(dailyGuards(there).planets[planet].colony!.owner).toBe(s.playerId)
    const { s: bare } = attack()
    const sieging = updateVisibility(edit(bare, (d) => void (d.fleets[MINE].systemId = near)))
    const after = dailyGuards(sieging)
    expect(after.planets[planet].colony!.owner).not.toBe(s.playerId)
    expect(after.fleets[MINE]).toMatchObject({ systemId: near, path: [] })
  })

  it('is kept in saves', () => {
    const { s } = attack()
    expect(deserializeGame(serializeGame(s))!.fleets[MINE].guard).toEqual({ post: s.fleets[MINE].guard!.post, retake: true, attack: true })
  })
})

describe('dominance victory', () => {
  /** The player holds nearly everyone: the rival's homeworld down to 1 person. */
  function dominant(on = true) {
    const { base, rival } = setup()
    const s = edit({ ...base, options: { ...base.options, dominance: on } }, (d) => {
      homeworld(d).colony!.population = 20
      homeworld(d, rival).colony!.population = 1
    })
    return { s, rival }
  }

  it('starts a countdown for the empire holding most of the people, and wins when it runs out', () => {
    const { s } = dominant()
    expect(dominantEmpire(s)).toBe(s.playerId)
    const started = dailyDominance(s)
    expect(started.dominance).toEqual({ empireId: s.playerId, since: s.tick })
    expect(started.log.at(-1)!.message.key).toBe('log.dominanceStarted')
    expect(dominanceDaysLeft(started)).toBe(DOMINANCE.days)
    const nearly = dailyDominance({ ...started, tick: started.tick + (DOMINANCE.days - 1) * DAY })
    expect(nearly.outcome).toBeNull()
    const won = dailyDominance({ ...started, tick: started.tick + DOMINANCE.days * DAY })
    expect(won.outcome).toMatchObject({ result: 'victory' })
  })

  it('lasts 180 days, and warns everyone once when DOMINANCE.warningDays are left', () => {
    expect(DOMINANCE.days).toBe(180)
    const { s } = dominant()
    const started = dailyDominance(s)
    const near = (days: number) => dailyDominance({ ...started, tick: started.tick + (DOMINANCE.days - days) * DAY })
    const warned = near(DOMINANCE.warningDays)
    const entries = warned.log.filter((e) => e.message.key === 'log.dominanceNear')
    expect(entries.map((e) => e.empireId).sort()).toEqual([...warned.empireOrder].sort())
    expect(entries[0].message.params).toEqual({ empire: s.playerId, days: DOMINANCE.warningDays })
    // Not the day before, nor after.
    expect(near(DOMINANCE.warningDays + 1).log.some((e) => e.message.key === 'log.dominanceNear')).toBe(false)
    expect(near(DOMINANCE.warningDays - 1).log.some((e) => e.message.key === 'log.dominanceNear')).toBe(false)
  })

  it('is a defeat when a rival holds on', () => {
    const { s, rival } = dominant()
    const theirs = edit(s, (d) => {
      homeworld(d).colony!.population = 1
      homeworld(d, rival).colony!.population = 20
    })
    const started = dailyDominance(theirs)
    expect(started.dominance?.empireId).toBe(rival)
    expect(dailyDominance({ ...started, tick: started.tick + DOMINANCE.days * DAY }).outcome).toMatchObject({ result: 'defeat' })
  })

  it('drops the countdown when the share falls', () => {
    const { s, rival } = dominant()
    const started = dailyDominance(s)
    const even = edit(started, (d) => void (homeworld(d, rival).colony!.population = 20))
    const after = dailyDominance(even)
    expect(after.dominance).toBeNull()
    expect(after.log.at(-1)!.message.key).toBe('log.dominanceLost')
  })

  it('is off without the option, and in saves', () => {
    const { s } = dominant(false)
    expect(dailyDominance(s)).toBe(s)
    const started = dailyDominance(dominant().s)
    expect(deserializeGame(serializeGame(started))!.dominance).toEqual(started.dominance)
  })
})

describe('surrender', () => {
  /**
   * The rival beaten: the player took a colony of its (next door), the rival's homeworld down to 1 person, and its
   * memory knowing the player's people and a strong fleet of theirs.
   */
  function beaten(rivals = 1) {
    const { base, home, rival, planet } = setup(rivals)
    let s = colonyAt(base, planet, base.playerId, 4)
    s = edit(s, (d) => {
      d.lostColonies = { [planet]: { [rival]: d.playerId } }
      homeworld(d, rival).colony!.population = 1
      d.fleets = Object.fromEntries(Object.entries(d.fleets).filter(([, f]) => f.owner !== rival))
      const theirs = coloniesOf(d, d.playerId)
      d.ai[rival] = {
        colonies: Object.fromEntries(theirs.map((p) => [p.id, { systemId: p.systemId, owner: d.playerId, population: p.colony!.population, defense: 10, tick: d.tick }])),
        threats: { [home]: { owner: d.playerId, strength: fleetsStrength(d, [fleet(MINE, d.playerId, frigates(6), home)]), tick: d.tick } },
        target: null,
      } as GameState['ai'][EmpireId]
    })
    return { s, rival }
  }

  it('is offered to the player by a rival that has lost its war, and not by one that hasn’t', () => {
    const { s, rival } = beaten()
    expect(hopeless(s, rival, s.playerId)).toBe(true)
    const offered = dailyCapitulation(s)
    expect(offered.proposals).toEqual([expect.objectContaining({ from: rival, to: s.playerId, kind: 'surrender' })])
    expect(offered.log.at(-1)!.message.key).toBe('log.surrenderOffered')
    // Nothing taken from it: no surrender.
    expect(hopeless(edit(s, (d) => void (d.lostColonies = {})), rival, s.playerId)).toBe(false)
    // Still strong at home: no surrender.
    expect(hopeless(edit(s, (d) => void (homeworld(d, rival).colony!.population = 30)), rival, s.playerId)).toBe(false)
    // Too many empires left: not yet.
    const crowded = edit(s, (d) => {
      for (const id of ['x', 'y'] as EmpireId[]) {
        d.empires[id] = { ...structuredClone(d.empires[rival]), id }
        d.empireOrder.push(id)
      }
    })
    expect(crowded.empireOrder.length).toBeGreaterThan(CAPITULATION.maxEmpires)
    expect(dailyCapitulation(crowded).proposals).toEqual([])
  })

  it('accepted, hands over every colony and ends the game', () => {
    const { s, rival } = beaten()
    const offered = dailyCapitulation(s)
    const accepted = run(offered, { type: 'answerProposal', empireId: s.playerId, proposalId: offered.proposals[0].id, accept: true })
    expect(coloniesOf(accepted, rival)).toEqual([])
    expect(accepted.empires[rival].eliminatedAt).not.toBeNull()
    expect(accepted.outcome).toMatchObject({ result: 'victory' })
  })

  it('refused, isn’t offered again before the cooldown', () => {
    const { s } = beaten()
    const offered = dailyCapitulation(s)
    const refused = run(offered, { type: 'answerProposal', empireId: s.playerId, proposalId: offered.proposals[0].id, accept: false })
    expect(refused.outcome).toBeNull()
    expect(dailyCapitulation({ ...refused, tick: refused.tick + DAY }).proposals).toEqual([])
    expect(dailyCapitulation({ ...refused, tick: refused.tick + CAPITULATION.cooldownDays * DAY }).proposals).toHaveLength(1)
  })

  it('annexing keeps the people and buildings', () => {
    const { s, rival } = beaten()
    const home = homeworld(s, rival)
    const after = annex(s, rival, s.playerId)
    expect(after.planets[home.id].colony).toMatchObject({ owner: s.playerId, population: home.colony!.population })
    expect(after.planets[home.id].surface).toEqual(home.surface)
  })
})

describe('fighting only big battles in 2D', () => {
  it('simulates a battle with fewer ships than the threshold, and leaves a big one for 2D', () => {
    const { base, near, rival } = setup()
    const s = updateVisibility(edit(base, (d) => void (d.fleets = { [MINE]: fleet(MINE, d.playerId, frigates(2), near), [FOE]: fleet(FOE, rival, frigates(2), near) } as GameState['fleets'])))
    expect(battleShips(s, near)).toBe(4)
    expect(dailyCombat(s, s.playerId).pendingBattles).toEqual([near])
    expect(dailyCombat(s, s.playerId, 4).pendingBattles).toEqual([near])
    expect(dailyCombat(s, s.playerId, 10).pendingBattles).toEqual([])
  })
})
