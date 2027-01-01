// Player and AI orders. validateCommand explains why an order can't be carried out;
// applyCommand carries it out, or returns the state unchanged if it is invalid.
import { batteryTroops, isTransport, defendingTroops, groundBatteries, groundTurrets, invade, invasionTroops, resolveInvasion, resolveShipBattle, startGroundBattle } from './combat/combat'
import { renameEmpire, renamePlanet, validateRename, validateRenamePlanet } from './rename'
import { handToAi, validateHandToAi } from './players'
import { develop, validateDevelop } from './economy/development'
import { setTaxRate } from './economy/taxes'
import { clearTile, orderDef, validateBuildTurret } from './economy/turrets'
import { TURRET } from './data/buildings'
import { bombardBlocker, orderBombard } from './combat/bombard'
import { BUILDINGS } from './data/buildings'
import { BASE_DEFENSE } from './data/combat'
import { TECHS } from './data/techs'
import {
  answerProposal,
  cancelTrade,
  declareWar,
  diplomaticTarget,
  giveCredits,
  proposePeace,
  proposeTrade,
  validateAnswerProposal,
  validateCancelTrade,
  validateDeclareWar,
  validateGiveCredits,
  validateProposePeace,
  validateProposeTrade,
} from './diplomacy/diplomacy'
import { endAlliance, proposeAlliance, validateEndAlliance, validateProposeAlliance } from './diplomacy/alliances'
import { fundCounterIntel, fundNetwork } from './espionage/espionage'
import { spyMission, validateSpyMission } from './espionage/missions'
import { focusMegaproject, startMegaproject, syncMegaprojects, validateStartMegaproject } from './megaprojects/megaprojects'
import { acceptOffer, declineOffer, offerCost } from './events/merchants'
import { atWar, diplomacyOn } from './diplomacy/relations'
import { cantPay, charge, creditPrice, paysInAlloys, priceFor, refund, type Price } from './economy/money'
import { modifiersOf } from './economy/modifiers'
import { cantStart, missingRequirement, queueResearch, researchBlocker, setResearch, unqueueResearch } from './economy/research'
import { COLONISABLE } from './data/planets'
import { rushCost } from './economy/economy'
import { isBuildable, isStationary, SHIPS } from './data/ships'
import { routeTo } from './fleets/movement'
import { startPatrol } from './fleets/patrol'
import { baseLimitReached, basesDefend, isBase, scuttleOrphanBases } from './fleets/bases'
import { countLimitedShip, dropAtomicBomb, firePlanetLaser, shipLimitReached } from './combat/superweapons'
import { addFleet, fleetAttack, fleetsAt, hostileArmedFleetAt, isBesieged, isDocked, logEvent, withFleet, withoutFleet, withPlanet } from './state'
import { TAX_LEVELS, type BuildingType, type Colony, type Command, type Empire, type Fleet, type GameMessage, type GameState, type Planet, type ShipId } from './types'
import { checkVictory } from './victory'
import { campaignChoose, campaignContinue, campaignSignal, checkCampaign, isLocked, missionOf } from './campaign/campaign'
import { updateVisibility, visibilityInputsChanged } from './galaxy/visibility'

const err = (code: string, params?: GameMessage['params']): GameMessage => ({ key: `error.${code}`, ...(params ? { params } : {}) })

function ownColony(state: GameState, cmd: { empireId: Empire['id']; planetId: Planet['id'] }): Planet | GameMessage {
  const planet = state.planets[cmd.planetId]
  if (!planet) return err('notFound')
  if (planet.colony?.owner !== cmd.empireId) return err('notYourColony')
  return planet
}

function ownFleet(state: GameState, cmd: { empireId: Empire['id']; fleetId: Fleet['id'] }): Fleet | GameMessage {
  const fleet = state.fleets[cmd.fleetId]
  if (!fleet) return err('notFound')
  if (fleet.owner !== cmd.empireId) return err('notYourFleet')
  // A battle waiting to be fought in 2D holds every fleet stopped in its system.
  if (isDocked(fleet) && state.pendingBattles.includes(fleet.systemId)) return err('fleetInBattle')
  // So does a ground battle its landing fleet.
  if (state.pendingInvasions.some((p) => p.fleetId === fleet.id)) return err('fleetInBattle')
  return fleet
}

const isMessage = (x: object): x is GameMessage => 'key' in x

/** Orders note what they cost if it isn't the usual price, as that is what cancelling gives back. */
const paidFor = (empire: Empire, price: Price): { paid?: Price } => (paysInAlloys(empire) ? { paid: price } : {})

const withColony = (state: GameState, planet: Planet, colony: Colony) => withPlanet(state, { ...planet, colony })

/** Whether a colony already has (built or queued) as many of a building as it may (BUILDINGS[…].maxPerColony: one Shipyard). */
export function atBuildingLimit(planet: Planet, building: BuildingType): boolean {
  const count = planet.surface.filter((t) => t.building === building).length + (planet.colony?.construction ?? []).filter((o) => o.building === building).length
  return count >= BUILDINGS[building].maxPerColony
}

export function validateCommand(state: GameState, cmd: Command): GameMessage | null {
  const empire = state.empires[cmd.empireId]
  if (!empire) return err('notFound')
  if (state.outcome) return err('gameOver')
  if (empire.eliminatedAt !== null) return err('eliminated')
  switch (cmd.type) {
    case 'build': {
      const planet = ownColony(state, cmd)
      if (isMessage(planet)) return planet
      const tile = planet.surface[cmd.tile]
      if (!tile) return err('notFound')
      if (tile.terrain === 'rough') return err('roughTerrain')
      if (tile.building) return err('tileOccupied')
      if (cmd.building === 'researchLab' && isLocked(state, 'research')) return err('locked')
      const queue = planet.colony!.construction
      if (queue.some((o) => o.tile === cmd.tile)) return err('tileQueued')
      const def = BUILDINGS[cmd.building]
      if (atBuildingLimit(planet, cmd.building)) return err('maxPerColony', { building: cmd.building })
      return cantPay(empire, priceFor(empire, def))
    }
    case 'buildTurret':
      return validateBuildTurret(state, cmd)
    case 'cancelConstruction': {
      const planet = ownColony(state, cmd)
      if (isMessage(planet)) return planet
      return planet.colony!.construction[cmd.index] ? null : err('notFound')
    }
    case 'rush': {
      const planet = ownColony(state, cmd)
      if (isMessage(planet)) return planet
      const cost = rushCost(planet.colony!, cmd.queue)
      if (cost === null) return err('nothingToRush')
      return cantPay(empire, creditPrice(empire, cost))
    }
    case 'demolish': {
      const planet = ownColony(state, cmd)
      if (isMessage(planet)) return planet
      return planet.surface[cmd.tile]?.building ? null : err('noBuilding')
    }
    case 'buildShip': {
      const planet = ownColony(state, cmd)
      if (isMessage(planet)) return planet
      if (!isBuildable(cmd.ship)) return err('notBuildable')
      if (!planet.surface.some((t) => t.building === 'shipyard')) return err('noShipyard')
      const def = SHIPS[cmd.ship]
      if (def.requires && !empire.techs.includes(def.requires)) return err('needsTech', { tech: def.requires })
      return shipLimitReached(empire, cmd.ship) ?? baseLimitReached(state, planet, cmd.ship) ?? cantPay(empire, priceFor(empire, def))
    }
    case 'cancelShip': {
      const planet = ownColony(state, cmd)
      if (isMessage(planet)) return planet
      return planet.colony!.shipQueue[cmd.index] ? null : err('notFound')
    }
    case 'setRepeatShip': {
      const planet = ownColony(state, cmd)
      if (isMessage(planet)) return planet
      if (cmd.ship === null) return null
      if (!isBuildable(cmd.ship)) return err('notBuildable')
      if (!planet.surface.some((t) => t.building === 'shipyard')) return err('noShipyard')
      const def = SHIPS[cmd.ship]
      if (def.requires && !empire.techs.includes(def.requires)) return err('needsTech', { tech: def.requires })
      return isStationary(cmd.ship) ? err('noRepeatBase') : null
    }
    case 'setBuildMode': {
      if (isLocked(state, 'buildModes')) return err('locked')
      const planet = ownColony(state, cmd)
      return isMessage(planet) ? planet : null
    }
    case 'setRallyPoint': {
      const planet = ownColony(state, cmd)
      if (isMessage(planet)) return planet
      if (cmd.target === null) return null
      if (!planet.surface.some((t) => t.building === 'shipyard')) return err('noShipyard')
      const target = state.planets[cmd.target]
      if (!target) return err('notFound')
      if (!empire.knowledge[target.systemId]) return err('systemUnknown')
      if (target.systemId === planet.systemId) return err('rallyHere')
      return null
    }
    case 'moveFleet': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      if (isBase(fleet)) return err('stationary')
      if (!state.systems[cmd.to]) return err('notFound')
      if (isDocked(fleet) && fleet.systemId === cmd.to) return err('alreadyThere')
      return routeTo(state, fleet, cmd.to) ? null : err('noRoute')
    }
    case 'stopFleet': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      return isDocked(fleet) ? err('notMoving') : null
    }
    case 'setPatrol': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      if (isBase(fleet)) return err('stationary')
      if (!cmd.systems) return fleet.patrol ? null : err('notPatrolling')
      const [a, b] = cmd.systems
      if (!state.systems[a] || !state.systems[b]) return err('notFound')
      if (a === b) return err('patrolSameSystem')
      return startPatrol(state, fleet, cmd.systems) ? null : err('noRoute')
    }
    case 'setGuard': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      if (isBase(fleet)) return err('stationary')
      if (!cmd.guard) return fleet.guard ? null : err('notDefending')
      if (!state.systems[cmd.guard.post]) return err('notFound')
      if (!empire.knowledge[cmd.guard.post]) return err('systemUnknown')
      return fleetAttack(fleet) > 0 ? null : err('noWarships')
    }
    case 'colonise': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      const planet = state.planets[cmd.planetId]
      if (!planet) return err('notFound')
      if (!isDocked(fleet) || fleet.systemId !== planet.systemId) return err('notInSystem')
      if (!fleet.ships.some((s) => s.type === 'colonyShip')) return err('noColonyShip')
      if (!COLONISABLE[planet.type]) return err('notColonisable')
      if (planet.ruin) return err('planetRuined')
      if (planet.colony) return err('alreadyColonised')
      if (hostileArmedFleetAt(state, planet.systemId, cmd.empireId)) return err('hostilesPresent')
      return null
    }
    case 'setResearch': {
      if (isLocked(state, 'research')) return err('locked')
      if (cmd.tech === null) return null
      if (TECHS[cmd.tech]?.branch === 'superweapons' && isLocked(state, 'superweapons')) return err('locked')
      const blocker = researchBlocker(empire, cmd.tech)
      if (blocker) return err(blocker, blocker === 'techLocked' ? { tech: missingRequirement(empire, cmd.tech)! } : { tech: cmd.tech })
      return cantStart(empire, cmd.tech)
    }
    case 'queueResearch': {
      if (isLocked(state, 'research')) return err('locked')
      if (TECHS[cmd.tech]?.branch === 'superweapons' && isLocked(state, 'superweapons')) return err('locked')
      if (!TECHS[cmd.tech]) return err('unknownTech')
      if (empire.techs.includes(cmd.tech)) return err('techResearched', { tech: cmd.tech })
      if (empire.researching === cmd.tech || empire.researchQueue.includes(cmd.tech)) return err('techQueued', { tech: cmd.tech })
      return null
    }
    case 'unqueueResearch':
      return empire.researchQueue.includes(cmd.tech) ? null : err('notFound')
    case 'resolveBattle': {
      if (!state.pendingBattles.includes(cmd.systemId)) return err('noPendingBattle')
      const there = new Map(fleetsAt(state, cmd.systemId).flatMap((f) => f.ships.map((sh) => [sh.id, sh.hull] as const)))
      for (const [id, hull] of Object.entries(cmd.hulls)) {
        if (!there.has(id as ShipId) || !Number.isFinite(hull) || hull > there.get(id as ShipId)! + 1e-6) return err('invalidBattleResult')
      }
      return null
    }
    case 'invade': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      const planet = state.planets[cmd.planetId]
      if (!planet) return err('notFound')
      if (!isDocked(fleet) || fleet.systemId !== planet.systemId) return err('notInSystem')
      if (!fleet.ships.some((s) => isTransport(s.type))) return err('noTroopTransports')
      if (!planet.colony || planet.colony.owner === cmd.empireId) return err('notEnemyColony')
      if (!atWar(state, cmd.empireId, planet.colony.owner)) return err('notAtWar')
      if (!isBesieged(state, planet)) return err('notBesieged')
      if (basesDefend(state, planet)) return err('basesDefend')
      if (state.pendingInvasions.some((p) => p.planetId === planet.id)) return err('invasionUnderway')
      return null
    }
    case 'resolveInvasion': {
      const pending = state.pendingInvasions.find((p) => p.planetId === cmd.planetId)
      if (!pending) return err('noPendingBattle')
      const fleet = state.fleets[pending.fleetId]
      const planet = state.planets[cmd.planetId]
      // Either side may report it (the player fights it, as invader or defender).
      if (cmd.empireId !== fleet.owner && cmd.empireId !== planet.colony!.owner) return err('noPendingBattle')
      const within = (n: number, max: number) => Number.isFinite(n) && n >= 0 && n <= max + 1e-6
      if (!within(cmd.troopsLeft, invasionTroops(fleet, state.empires[fleet.owner])) || !within(cmd.defendersLeft, defendingTroops(state, planet))) return err('invalidBattleResult')
      // Buildings destroyed: the colony's own, each once; the batteries still standing are part of the defenders left.
      const lost = cmd.buildingsLost ?? []
      if (!Array.isArray(lost) || new Set(lost).size !== lost.length || lost.some((i) => !planet.surface[i]?.building)) return err('invalidBattleResult')
      // Turrets destroyed: the colony's own (tile × TURRET.corners + corner), each once; those standing are defenders left too.
      const turretsLost = cmd.turretsLost ?? []
      const turrets = groundTurrets(planet)
      if (!Array.isArray(turretsLost) || new Set(turretsLost).size !== turretsLost.length || turretsLost.some((t) => !turrets.includes(t))) return err('invalidBattleResult')
      const standing = groundBatteries(state, planet).filter((i) => !lost.includes(i)).length
      const turretsStanding = turrets.filter((t) => !turretsLost.includes(t) && !lost.includes(Math.floor(t / TURRET.corners))).length
      if (cmd.defendersLeft < standing * batteryTroops(state, planet) + turretsStanding * TURRET.troops - 1e-6) return err('invalidBattleResult')
      return null
    }
    case 'bombard': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      if (cmd.planetId === null) return fleet.bombarding ? null : err('notBombarding')
      const planet = state.planets[cmd.planetId]
      return planet ? bombardBlocker(state, fleet, planet) : err('notFound')
    }
    case 'firePlanetLaser': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      const planet = state.planets[cmd.planetId]
      if (!planet) return err('notFound')
      if (!isDocked(fleet) || fleet.systemId !== planet.systemId) return err('notInSystem')
      if (!fleet.ships.some((s) => s.type === 'planetCracker')) return err('noPlanetCracker')
      if (planet.ruin === 'shattered') return err('planetShattered')
      if (planet.colony?.owner === cmd.empireId) return err('ownColony')
      if (planet.colony && !atWar(state, cmd.empireId, planet.colony.owner)) return err('notAtWar')
      return null
    }
    case 'dropAtomicBomb': {
      if (empire.atomicBombs <= 0) return err('noAtomicBombs')
      const planet = state.planets[cmd.planetId]
      if (!planet) return err('notFound')
      if (!planet.colony || planet.colony.owner === cmd.empireId) return err('notBombTarget')
      if (!atWar(state, cmd.empireId, planet.colony.owner)) return err('notAtWar')
      if (!empire.knowledge[planet.systemId]) return err('systemUnknown')
      return null
    }
    case 'splitFleet': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      if (!isDocked(fleet)) return err('fleetMoving')
      const ids = new Set(cmd.shipIds)
      const moving = fleet.ships.filter((s) => ids.has(s.id)).length
      if (moving === 0 || moving !== ids.size || moving === fleet.ships.length) return err('invalidSplit')
      return null
    }
    case 'disbandShips': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      const fighting = isDocked(fleet) ? state.battles[fleet.systemId] : state.laneBattles.some((b) => b.lane.fleetIds.includes(fleet.id))
      if (fighting) return err('fleetInBattle')
      const ids = new Set(cmd.shipIds)
      if (ids.size === 0 || fleet.ships.filter((s) => ids.has(s.id)).length !== ids.size) return err('invalidDisband')
      return null
    }
    case 'mergeFleets': {
      const fleet = ownFleet(state, cmd)
      if (isMessage(fleet)) return fleet
      const other = ownFleet(state, { empireId: cmd.empireId, fleetId: cmd.otherFleetId })
      if (isMessage(other)) return other
      if (fleet.id === other.id) return err('invalidMerge')
      if (!isDocked(fleet) || !isDocked(other) || fleet.systemId !== other.systemId) return err('notTogether')
      // Space bases keep a fleet of their own: a ship that moves would be stuck with them.
      return isBase(fleet) !== isBase(other) ? err('stationary') : null
    }
    case 'acceptOffer':
    case 'declineOffer': {
      const offer = state.offers.find((o) => o.id === cmd.offerId)
      if (!offer || offer.empireId !== cmd.empireId || state.planets[offer.planetId].colony?.owner !== cmd.empireId) return err('offerGone')
      if (cmd.type === 'declineOffer') return null
      // Only ships can be had for alloys.
      if (paysInAlloys(empire) && offer.kind !== 'ship') return err('treasuryFrozen')
      return cantPay(empire, offerCost(offer, empire))
    }
    case 'declareWar':
      return validateDeclareWar(state, cmd.empireId, cmd.target)
    case 'proposePeace':
      return validateProposePeace(state, cmd.empireId, cmd.target)
    case 'answerProposal':
      return validateAnswerProposal(state, cmd.empireId, cmd.proposalId)
    case 'proposeTrade':
      return validateProposeTrade(state, cmd.empireId, cmd.target)
    case 'cancelTrade':
      return validateCancelTrade(state, cmd.empireId, cmd.target)
    case 'proposeAlliance':
      return validateProposeAlliance(state, cmd.empireId, cmd.target)
    case 'endAlliance':
      return validateEndAlliance(state, cmd.empireId, cmd.target)
    case 'giveCredits':
      return validateGiveCredits(state, cmd.empireId, cmd.target, cmd.credits)
    case 'develop':
      return validateDevelop(state, cmd.empireId, cmd.planetId)
    case 'setTaxRate': {
      const planet = ownColony(state, cmd)
      if (isMessage(planet)) return planet
      return (TAX_LEVELS as readonly string[]).includes(cmd.rate) ? null : err('badOrder')
    }
    case 'renameEmpire':
      return validateRename(state, cmd.empireId, cmd.name)
    case 'renamePlanet':
      return validateRenamePlanet(state, cmd.empireId, cmd.planetId, cmd.name)
    case 'handToAi':
      return validateHandToAi(state, cmd.empireId, cmd.difficulty)
    case 'campaignSignal':
    case 'campaignContinue':
      return state.campaign && empire.isPlayer ? null : err('notFound')
    case 'campaignChoose':
      return state.campaign?.story === 'choice' && empire.isPlayer && missionOf(state)?.choice?.includes(cmd.choice) ? null : err('notFound')
    case 'fundNetwork':
      if (isLocked(state, 'espionage')) return err('locked')
      return diplomaticTarget(state, cmd.empireId, cmd.target)
    case 'startMegaproject':
      return validateStartMegaproject(state, cmd.empireId, cmd.project, cmd.planetId)
    case 'focusMegaproject':
      return state.options.megaprojects ? null : err('noMegaprojects')
    case 'fundCounterIntel':
      if (isLocked(state, 'espionage')) return err('locked')
      return diplomacyOn(state) ? null : err('noDiplomacy')
    case 'spyMission':
      if (isLocked(state, 'espionage')) return err('locked')
      return validateSpyMission(state, cmd.empireId, cmd.target, cmd.mission, cmd.planetId)
  }
}

function apply(state: GameState, cmd: Command): GameState {
  const empire = state.empires[cmd.empireId]
  switch (cmd.type) {
    case 'build': {
      const planet = state.planets[cmd.planetId]
      const def = BUILDINGS[cmd.building]
      const colony = planet.colony!
      const price = priceFor(empire, def)
      const order = { tile: cmd.tile, building: cmd.building, daysLeft: def.days, ...paidFor(empire, price) }
      return withColony(charge(state, empire.id, price), planet, { ...colony, construction: [...colony.construction, order] })
    }
    case 'buildTurret': {
      const planet = state.planets[cmd.planetId]
      const colony = planet.colony!
      const price = priceFor(empire, TURRET)
      const order = { tile: cmd.tile, building: 'turret' as const, corner: cmd.corner, daysLeft: TURRET.days, ...paidFor(empire, price) }
      return withColony(charge(state, empire.id, price), planet, { ...colony, construction: [...colony.construction, order] })
    }
    case 'cancelConstruction': {
      const planet = state.planets[cmd.planetId]
      const colony = planet.colony!
      const order = colony.construction[cmd.index]
      const construction = colony.construction.filter((_, i) => i !== cmd.index)
      return withColony(refund(state, empire.id, order.paid ?? orderDef(order)), planet, { ...colony, construction })
    }
    case 'rush': {
      const planet = state.planets[cmd.planetId]
      const colony = planet.colony!
      const paid = charge(state, empire.id, creditPrice(empire, rushCost(colony, cmd.queue)!))
      const rushed =
        cmd.queue === 'construction'
          ? { ...colony, construction: [{ ...colony.construction[0], daysLeft: 1 }, ...colony.construction.slice(1)] }
          : { ...colony, shipQueue: [{ ...colony.shipQueue[0], daysLeft: 1 }, ...colony.shipQueue.slice(1)] }
      return withColony(paid, planet, rushed)
    }
    case 'demolish': {
      const planet = state.planets[cmd.planetId]
      const surface = planet.surface.map((t, i) => (i === cmd.tile ? clearTile(t) : t))
      // Turrets queued on it are cancelled (and refunded): there is nothing left to put them on.
      const colony = planet.colony!
      const orphans = colony.construction.filter((o) => o.building === 'turret' && o.tile === cmd.tile)
      const construction = colony.construction.filter((o) => !orphans.includes(o))
      const refunded = orphans.reduce((acc, o) => refund(acc, empire.id, o.paid ?? orderDef(o)), state)
      // Reclamation gives part of the price back (none otherwise).
      const share = modifiersOf(empire).reclaimShare
      const building = BUILDINGS[planet.surface[cmd.tile].building!]
      const s = withPlanet(refunded, { ...planet, surface, colony: { ...colony, construction } })
      if (share === 0) return s
      const price = priceFor(empire, building)
      return refund(s, empire.id, { credits: Math.floor(price.credits * share), alloys: Math.floor(price.alloys * share) })
    }
    case 'buildShip': {
      const planet = state.planets[cmd.planetId]
      const colony = planet.colony!
      const def = SHIPS[cmd.ship]
      const price = priceFor(empire, def)
      const order = { ship: cmd.ship, daysLeft: def.days, ...paidFor(empire, price) }
      const s = withColony(charge(state, empire.id, price), planet, { ...colony, shipQueue: [...colony.shipQueue, order] })
      return countLimitedShip(s, cmd.empireId, cmd.ship, 1)
    }
    case 'cancelShip': {
      const planet = state.planets[cmd.planetId]
      const colony = planet.colony!
      const order = colony.shipQueue[cmd.index]
      const shipQueue = colony.shipQueue.filter((_, i) => i !== cmd.index)
      const s = withColony(refund(state, empire.id, order.paid ?? SHIPS[order.ship]), planet, { ...colony, shipQueue })
      return countLimitedShip(s, cmd.empireId, order.ship, -1)
    }
    case 'setRepeatShip': {
      const planet = state.planets[cmd.planetId]
      return withColony(state, planet, { ...planet.colony!, repeatShip: cmd.ship })
    }
    case 'setBuildMode': {
      const planet = state.planets[cmd.planetId]
      return withColony(state, planet, { ...planet.colony!, buildMode: cmd.mode })
    }
    case 'setRallyPoint': {
      const planet = state.planets[cmd.planetId]
      return withColony(state, planet, { ...planet.colony!, rallyPoint: cmd.target })
    }
    case 'moveFleet': {
      const fleet = state.fleets[cmd.fleetId]
      // A new destination ends any standing order or bombardment.
      return withFleet(state, { ...fleet, ...routeTo(state, fleet, cmd.to)!, patrol: null, guard: null, bombarding: null })
    }
    case 'stopFleet': {
      // Finish the current lane, then stop (ending any standing order).
      const fleet = { ...state.fleets[cmd.fleetId], patrol: null, guard: null }
      return withFleet(state, fleet.progress > 0 ? { ...fleet, path: [fleet.path[0]] } : { ...fleet, path: [] })
    }
    case 'setPatrol': {
      const fleet = state.fleets[cmd.fleetId]
      // Ending a patrol: the fleet goes on to where it was heading and stops there.
      return withFleet(state, cmd.systems ? { ...startPatrol(state, fleet, cmd.systems)!, guard: null, bombarding: null } : { ...fleet, patrol: null })
    }
    case 'setGuard': {
      const fleet = state.fleets[cmd.fleetId]
      return withFleet(state, { ...fleet, guard: cmd.guard, ...(cmd.guard ? { patrol: null } : {}) })
    }
    case 'colonise': {
      const fleet = state.fleets[cmd.fleetId]
      const planet = state.planets[cmd.planetId]
      const index = fleet.ships.findIndex((s) => s.type === 'colonyShip')
      const ships = fleet.ships.filter((_, i) => i !== index)
      let s = ships.length > 0 ? withFleet(state, { ...fleet, ships }) : withoutFleet(state, fleet.id)
      const colony: Colony = {
        owner: cmd.empireId,
        population: modifiersOf(empire).colonyStartPopulation,
        construction: [],
        shipQueue: [],
        repeatShip: null,
        rallyPoint: null,
        defense: BASE_DEFENSE,
        unrest: 0,
        agitatedUntil: null,
      }
      s = withPlanet(s, { ...planet, colony })
      return logEvent(s, cmd.empireId, { key: 'log.colonyFounded', params: { planet: planet.id } }, planet.systemId)
    }
    case 'invade':
      return cmd.tactical ? startGroundBattle(state, cmd.fleetId, cmd.planetId) : invade(state, cmd.fleetId, cmd.planetId)
    case 'resolveInvasion':
      return resolveInvasion(state, cmd.planetId, cmd.troopsLeft, cmd.defendersLeft, cmd.buildingsLost, cmd.turretsLost)
    case 'bombard':
      // Given by hand, it is an order like any other: it ends defending an area.
      return orderBombard(state, { ...state.fleets[cmd.fleetId], guard: null }, cmd.planetId)
    case 'firePlanetLaser':
      return firePlanetLaser(state, cmd.fleetId, cmd.planetId)
    case 'dropAtomicBomb':
      return dropAtomicBomb(state, cmd.empireId, cmd.planetId)
    case 'resolveBattle':
      return resolveShipBattle(state, cmd.systemId, cmd.hulls)
    case 'setResearch':
      return setResearch(state, empire.id, cmd.tech)
    case 'queueResearch':
      return queueResearch(state, empire.id, cmd.tech)
    case 'unqueueResearch':
      return unqueueResearch(state, empire.id, cmd.tech)
    case 'splitFleet': {
      const fleet = state.fleets[cmd.fleetId]
      const ids = new Set(cmd.shipIds)
      const s = withFleet(state, { ...fleet, ships: fleet.ships.filter((sh) => !ids.has(sh.id)) })
      return addFleet(s, fleet.owner, fleet.systemId, fleet.ships.filter((sh) => ids.has(sh.id)))[1]
    }
    case 'disbandShips': {
      const fleet = state.fleets[cmd.fleetId]
      const ids = new Set(cmd.shipIds)
      const ships = fleet.ships.filter((sh) => !ids.has(sh.id))
      return ships.length > 0 ? withFleet(state, { ...fleet, ships }) : withoutFleet(state, fleet.id)
    }
    case 'mergeFleets': {
      const fleet = state.fleets[cmd.fleetId]
      const other = state.fleets[cmd.otherFleetId]
      return withoutFleet(withFleet(state, { ...fleet, ships: [...fleet.ships, ...other.ships], bombarding: fleet.bombarding ?? other.bombarding }), other.id)
    }
    case 'acceptOffer':
      return acceptOffer(state, cmd.offerId)
    case 'declineOffer':
      return declineOffer(state, cmd.offerId)
    case 'declareWar':
      return declareWar(state, cmd.empireId, cmd.target)
    case 'proposePeace':
      return proposePeace(state, cmd.empireId, cmd.target)
    case 'answerProposal':
      return answerProposal(state, cmd.proposalId, cmd.accept)
    case 'proposeTrade':
      return proposeTrade(state, cmd.empireId, cmd.target)
    case 'cancelTrade':
      return cancelTrade(state, cmd.empireId, cmd.target)
    case 'proposeAlliance':
      return proposeAlliance(state, cmd.empireId, cmd.target)
    case 'endAlliance':
      return endAlliance(state, cmd.empireId, cmd.target)
    case 'giveCredits':
      return giveCredits(state, cmd.empireId, cmd.target, cmd.credits)
    case 'develop':
      return develop(state, cmd.empireId, cmd.planetId)
    case 'setTaxRate':
      return setTaxRate(state, state.planets[cmd.planetId], cmd.rate)
    case 'renameEmpire':
      return renameEmpire(state, cmd.empireId, cmd.name)
    case 'renamePlanet':
      return renamePlanet(state, cmd.planetId, cmd.name)
    case 'handToAi':
      return handToAi(state, cmd.empireId, cmd.difficulty)
    case 'campaignSignal':
      return campaignSignal(state, cmd.signal)
    case 'campaignContinue':
      return campaignContinue(state)
    case 'campaignChoose':
      return campaignChoose(state, cmd.choice)
    case 'fundNetwork':
      return fundNetwork(state, cmd.empireId, cmd.target, cmd.funding)
    case 'startMegaproject':
      return startMegaproject(state, cmd.empireId, cmd.project, cmd.planetId)
    case 'focusMegaproject':
      return focusMegaproject(state, cmd.empireId, cmd.on)
    case 'fundCounterIntel':
      return fundCounterIntel(state, cmd.empireId, cmd.funding)
    case 'spyMission':
      return spyMission(state, cmd.empireId, cmd.target, cmd.mission, cmd.planetId)
  }
}

/** Carries out a valid command; an invalid one leaves the state unchanged. */
export function applyCommand(state: GameState, cmd: Command): GameState {
  if (validateCommand(state, cmd)) return state
  // An invasion can take a rival's last colony (or a colony can be the player's last), and a surrender hands over all of
  // them: an empire out of the game loses its fleets, before sight is worked out.
  const next = checkVictory(scuttleOrphanBases(syncMegaprojects(state, apply(state, cmd))))
  // Sight is worked out again only when something it depends on changed (most orders change nothing of it).
  const seen = visibilityInputsChanged(state, next) ? updateVisibility(next) : next
  return checkCampaign(seen)
}
