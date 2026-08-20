import { describe, expect, it } from 'vitest'
import {
  ACTIVITY_LOG_REFRESH_INTERVAL_MS,
  preserveUnchangedActivityEvents,
} from '../lib/activity-log-refresh'
import type { AuditEvent } from '../types'

function auditEvent(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id:'audit-1',
    actor:'Kehinde Razaq',
    initials:'KR',
    action:'Invoice updated',
    entity:'Invoice',
    entityId:'BGL12345INV',
    location:'Manchester',
    timestamp:'17 Aug 2026 · 10:30',
    occurredAt:'2026-08-17T09:30:00.000Z',
    tone:'green',
    result:'Success',
    details:{ Invoice:'BGL12345INV' },
    ...overrides,
  }
}

describe('quiet activity-log refresh', () => {
  it('uses a low-frequency 30 second polling interval', () => {
    expect(ACTIVITY_LOG_REFRESH_INTERVAL_MS).toBe(30_000)
  })

  it('keeps the existing array when a poll contains no changes', () => {
    const previous = [auditEvent()]
    const result = preserveUnchangedActivityEvents(previous, [auditEvent()])

    expect(result).toBe(previous)
  })

  it('accepts a fresh array when a new activity arrives', () => {
    const previous = [auditEvent()]
    const next = [auditEvent({ id:'audit-2' }), auditEvent()]

    expect(preserveUnchangedActivityEvents(previous, next)).toBe(next)
  })

  it('accepts server corrections to an existing activity', () => {
    const previous = [auditEvent()]
    const next = [auditEvent({ result:'Failed', tone:'red' })]

    expect(preserveUnchangedActivityEvents(previous, next)).toBe(next)
  })
})
