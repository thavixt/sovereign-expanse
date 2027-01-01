import { useEffect } from 'react'
import { useMediaQuery, WIDE_PANELS } from './useMediaQuery'
import { startGameLoop } from '../loop'
import { saveWhenLeaving } from '../persistence'
import { keepScreenOn } from '../wakeLock'
import type { GameSpeed } from '../game/types'
import { useGameStore, type GameStore } from '../store/gameStore'
import BattleReportView from './BattleReportView'
import EndScreen from './EndScreen'
import DiplomacyPanel from './DiplomacyPanel'
import ResearchPanel from './research/ResearchPanel'
import EventLog from './EventLog'
import FleetGroupPanel from './FleetGroupPanel'
import FleetList from './FleetList'
import FleetPanel from './FleetPanel'
import GalaxyCanvas from './GalaxyCanvas'
import MegaprojectList from './MegaprojectList'
import Notice from './Notice'
import PauseBar from './online/PauseBar'
import FallenDialog from './online/FallenDialog'
import { useNetStore } from '../multiplayer/netStore'
import OptionsDialog from './OptionsDialog'
import GroundBattleView from './battle/GroundBattleView'
import { isWaiting } from '../game/step'
import AtomicBombDialog from './AtomicBombDialog'
import RandomEventDialog from './RandomEventDialog'
import BuildModeDialog from './BuildModeDialog'
import WarWarningDialog from './WarWarningDialog'
import EliminatedDialog from './EliminatedDialog'
import DominanceDialog from './DominanceDialog'
import StoryDialog from './campaign/StoryDialog'
import ProposalDialog from './ProposalDialog'
import TacticalBattleView from './battle/TacticalBattleView'
import PatrolPickBanner from './PatrolPickBanner'
import PlanetView from './PlanetView'
import SystemPanel from './SystemPanel'
import TopBar from './TopBar'
import FpsCounter from './FpsCounter'
import ColonyOverview from './ColonyOverview'
import Minimap from './Minimap'
import { isLocked } from '../game/campaign/campaign'
import { isTyping } from './keys'


/** Number keys (top row or numpad) that set the game speed. */
const SPEED_KEYS: Record<string, GameSpeed> = { '0': 0, '1': 1, '2': 2, '3': 4 }

/**
 * A panel or dialog over the map and planet view (Page Up / Down then scroll it as usual). Diplomacy counts only as the
 * dialog it is on narrow screens: on wide ones it is a card beside the map, and Page Up / Down still step through it.
 */
const overPlanetView = (s: GameStore) =>
  s.researchOpen || (s.diplomacyOpen && !(typeof window.matchMedia === 'function' && window.matchMedia(WIDE_PANELS).matches)) || s.optionsOpen || s.bombTargetingOpen || s.openReportId !== null ||
  s.randomEventId !== null || s.proposalId !== null || s.warWarningId !== null || s.eliminatedId !== null || s.dominanceNoticeId !== null || s.buildModeQueue.length > 0

/** The main screen: the galaxy map with the HTML panels over it. */
export default function GameScreen() {
  const selectedSystemId = useGameStore((s) => s.selectedSystemId)
  const selectedPlanetId = useGameStore((s) => s.selectedPlanetId)
  const selectedFleetId = useGameStore((s) => s.selectedFleetId)
  const groupSelected = useGameStore((s) => s.fleetGroup.length > 0)
  const openReportId = useGameStore((s) => s.openReportId)
  const endScreenOpen = useGameStore((s) => s.endScreenOpen)
  const researchOpen = useGameStore((s) => s.researchOpen)
  const overviewOpen = useGameStore((s) => s.overviewOpen)
  const diplomacyOpen = useGameStore((s) => s.diplomacyOpen)
  // Wide screens: Diplomacy is a card on the left (where the fleet list goes), not a dialog.
  const widePanels = useMediaQuery(WIDE_PANELS)
  const optionsOpen = useGameStore((s) => s.optionsOpen)
  const showFps = useGameStore((s) => s.settings.showFps)
  const bombTargetingOpen = useGameStore((s) => s.bombTargetingOpen)
  const randomEventId = useGameStore((s) => s.randomEventId)
  const proposalId = useGameStore((s) => s.proposalId)
  const buildModePlanet = useGameStore((s) => s.buildModeQueue[0] ?? null)
  const warWarningId = useGameStore((s) => s.warWarningId)
  const eliminatedId = useGameStore((s) => s.eliminatedId)
  const dominanceNoticeId = useGameStore((s) => s.dominanceNoticeId)
  const patrolPicking = useGameStore((s) => s.patrolPick !== null)
  const fleetListOpen = useGameStore((s) => s.fleetListOpen)
  const pendingBattle = useGameStore((s) => s.game?.pendingBattles[0] ?? null)
  const pendingInvasion = useGameStore((s) => s.game?.pendingInvasions[0] ?? null)

  // Online, a human whose empire fell while the game goes on chooses to watch or leave.
  const online = useGameStore((s) => s.online !== null)
  const fallen = useGameStore((s) => !!s.online && !!s.me && !s.game?.outcome && s.game?.empires[s.me]?.eliminatedAt != null)
  const watching = useNetStore((s) => s.watching)

  useEffect(() => startGameLoop(), [])
  // Tablets and phones: the screen stays on while a game is shown.
  useEffect(() => keepScreenOn(), [])
  useEffect(
    () =>
      saveWhenLeaving(
        // An online game is never in the solo slots (the host's own save comes later: docs/MULTIPLAYER.md).
        () => (useGameStore.getState().online ? null : useGameStore.getState().game),
        () => useGameStore.getState().settings.saveOnFocusLoss,
      ),
    [],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Leave browser and system shortcuts (Ctrl+R, Cmd+1, …) alone.
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return
      const store = useGameStore.getState()
      // (Esc opens and closes the menu on every screen: see App.)
      const battle = store.game !== null && isWaiting(store.game)
      if (e.code === 'Space') {
        // Closes the topmost panel; with none open, pauses or resumes at the last speed used.
        if (store.closeTopPanel()) {
          e.preventDefault()
          return
        }
        // A 2D battle has its own Space (pause), the end screen none.
        if (battle || store.endScreenOpen) return
        e.preventDefault()
        if (!store.game?.outcome) store.togglePause()
        return
      }
      // The end screen and a 2D battle (which has its own keys) take over the keyboard.
      if (store.endScreenOpen || battle) return
      const gameOver = Boolean(store.game?.outcome)
      if (e.key in SPEED_KEYS) {
        if (!gameOver) store.setSpeed(SPEED_KEYS[e.key])
      } else if ((e.key === 'r' || e.key === 'R') && !(store.game && isLocked(store.game, 'research'))) {
        store.setResearchOpen(!store.researchOpen)
      } else if ((e.key === 't' || e.key === 'T') && store.game?.options.diplomacy) {
        store.setDiplomacyOpen(!store.diplomacyOpen)
      } else if (e.key === 'f' || e.key === 'F') {
        store.sendSelectedFleet()
      } else if (e.key === 'p' || e.key === 'P') {
        store.togglePlanet()
      } else if (e.key === 'o' || e.key === 'O') {
        store.setOverviewOpen(!store.overviewOpen)
      } else if (e.key === 'l' || e.key === 'L') {
        store.setFleetListOpen(!store.fleetListOpen)
      } else if (e.key === 'e' || e.key === 'E') {
        store.toggleEventLog()
      } else if (e.key === 'g' || e.key === 'G') {
        store.updateSettings({ minimap: !store.settings.minimap })
      } else if (e.key === 'm' || e.key === 'M') {
        store.updateSettings({ muted: !store.settings.muted })
      } else if ((e.key === 'n' || e.key === 'N') && !gameOver && !store.game?.campaign) {
        store.setOptionsOpen(false)
        store.setRenameOpen(true)
      } else if ((e.key === 'PageDown' || e.key === 'PageUp') && !overPlanetView(store)) {
        // Steps through colonies or fleets instead of scrolling.
        e.preventDefault()
        store.cycleSelection(e.key === 'PageDown' ? 1 : -1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-950 select-none">
      <GalaxyCanvas />
      <div className="pointer-events-none absolute inset-0 flex flex-col pad-safe-0">
        <TopBar />
        {/* Side panels top right, the event log bottom left. On narrow screens the panels stop
            above the collapsed log button, so they never cover it. */}
        <div className="relative min-h-0 flex-1">
          {patrolPicking && (
            <div className="absolute top-3 left-1/2 z-10 -translate-x-1/2 sm:top-4">
              <PatrolPickBanner />
            </div>
          )}
          <div className="absolute top-3 right-3 bottom-16 flex flex-col items-end gap-3 sm:top-4 sm:right-4 sm:bottom-4">
            <div className="flex min-h-0 flex-1 flex-col items-end gap-3 overflow-y-auto">
              {groupSelected ? <FleetGroupPanel /> : selectedFleetId && <FleetPanel key={selectedFleetId} fleetId={selectedFleetId} />}
              {selectedSystemId && <SystemPanel key={selectedSystemId} systemId={selectedSystemId} />}
            </div>
            {/* The minimap under them, bottom right (G). */}
            <Minimap />
          </div>
          {/* Left: the fleet list at the top, the event log at the bottom; the list shrinks to leave the log
              room. (A mission's goal opens from the top bar's chip.) */}
          <div className="absolute top-3 bottom-3 left-3 flex flex-col items-start gap-3 sm:top-4 sm:bottom-4 sm:left-4">
            <MegaprojectList />
            {/* The fleet list, or on wide screens Diplomacy: one of them, in the same place. */}
            {fleetListOpen && <FleetList />}
            {diplomacyOpen && widePanels && <DiplomacyPanel card />}
            <div className="mt-auto shrink-0">
              <EventLog />
            </div>
          </div>
        </div>
      </div>
      {/* Under the planet view, which a row opens over it. */}
      {overviewOpen && <ColonyOverview />}
      {selectedPlanetId && <PlanetView key={selectedPlanetId} planetId={selectedPlanetId} />}
      {openReportId !== null && <BattleReportView key={openReportId} reportId={openReportId} />}
      {researchOpen && <ResearchPanel />}
      {diplomacyOpen && !widePanels && <DiplomacyPanel />}
      {optionsOpen && <OptionsDialog />}
      {bombTargetingOpen && <AtomicBombDialog />}
      {randomEventId !== null && <RandomEventDialog key={randomEventId} entryId={randomEventId} />}
      {randomEventId === null && proposalId !== null && <ProposalDialog key={proposalId} proposalId={proposalId} />}
      {randomEventId === null && proposalId === null && warWarningId !== null && <WarWarningDialog key={warWarningId} entryId={warWarningId} />}
      {randomEventId === null && proposalId === null && warWarningId === null && eliminatedId !== null && <EliminatedDialog key={eliminatedId} entryId={eliminatedId} />}
      {randomEventId === null && proposalId === null && warWarningId === null && eliminatedId === null && dominanceNoticeId !== null && <DominanceDialog key={dominanceNoticeId} entryId={dominanceNoticeId} />}
      {randomEventId === null && proposalId === null && warWarningId === null && eliminatedId === null && dominanceNoticeId === null && buildModePlanet && <BuildModeDialog key={buildModePlanet} planetId={buildModePlanet} />}
      {pendingBattle && <TacticalBattleView key={pendingBattle} systemId={pendingBattle} />}
      {!pendingBattle && pendingInvasion && (
        <GroundBattleView key={`${pendingInvasion.fleetId}-${pendingInvasion.planetId}`} invasion={pendingInvasion} />
      )}
      {online && <PauseBar />}
      {fallen && !watching && <FallenDialog />}
      <Notice />
      {/* A campaign mission's story beats (its goal tracker is top left). */}
      <StoryDialog />
      {import.meta.env.DEV && showFps && <FpsCounter />}
      {endScreenOpen && <EndScreen />}
    </div>
  )
}
