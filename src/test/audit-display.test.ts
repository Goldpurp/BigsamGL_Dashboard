import { describe, expect, it } from 'vitest'
import { auditActionDescription, auditTimeParts } from '../lib/audit-display'
import type { AuditEvent } from '../types'

const event: AuditEvent = {
  id:'event-1', actor:'BiGSAM Administrator', initials:'BA', actorRole:'Automatic system action',
  isAutomated:true, action:'Updated', entity:'Staff account', entityId:'hidden-id',
  recordName:'Staff account record', location:'Protected app process',
  timestamp:'09 Aug 2026 · 21:32', occurredAt:'2026-08-09T21:32:00', result:'Success', tone:'green',
}

describe('audit display', () => {
  it('uses the real event timestamp instead of a hard-coded date', () => {
    expect(auditTimeParts(event)).toEqual({ date:'09 Aug 2026', time:'21:32' })
  })

  it('describes a generic record in plain language', () => {
    expect(auditActionDescription(event)).toBe('Updated staff account')
  })
})
