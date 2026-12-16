import { describe, expect, it } from 'vitest'
import { logAction } from '../components/logActions'
import type { LogEntry, SystemId } from '../game/types'

const entry = (key: string, systemId?: string): LogEntry => ({ id: 1, tick: 0, empireId: 'e0' as LogEntry['empireId'], message: { key }, ...(systemId ? { systemId: systemId as SystemId } : {}) })

describe('clicking an event log entry', () => {
  it('shows where it happened', () => {
    expect(logAction(entry('log.colonyLost', 's3'), false)).toBe('map')
    expect(logAction(entry('log.event.mutiny', 's3'), true)).toBe('map')
  })

  it('opens the panel of events that pause the game without a place', () => {
    for (const key of ['log.techResearched', 'log.event.breakthrough']) expect(logAction(entry(key), true), key).toBe('research')
    for (const key of ['log.warDeclared', 'log.peaceProposed', 'log.tradeProposed', 'log.spiesCaught', 'log.agentsStruck.stealResearch', 'log.agentsStruck.failed']) {
      expect(logAction(entry(key), true), key).toBe('diplomacy')
    }
    for (const key of ['log.event.tradeWindfall', 'log.event.alloyCache', 'log.event.embezzlement']) expect(logAction(entry(key), true), key).toBe('capital')
  })

  it('does nothing without a place or a panel', () => {
    expect(logAction(entry('log.warDeclared'), false)).toBeNull()
    expect(logAction(entry('log.somethingElse'), true)).toBeNull()
  })
})
