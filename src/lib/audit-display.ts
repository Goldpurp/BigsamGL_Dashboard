import type { AuditEvent } from '../types'

export function auditTimeParts(event: AuditEvent) {
  const parsed = event.occurredAt ? new Date(event.occurredAt) : null
  if (parsed && !Number.isNaN(parsed.getTime())) {
    return {
      date:new Intl.DateTimeFormat('en-GB', {
        day:'2-digit', month:'short', year:'numeric',
      }).format(parsed),
      time:new Intl.DateTimeFormat('en-GB', {
        hour:'2-digit', minute:'2-digit', hour12:false,
      }).format(parsed),
    }
  }
  const [date, time] = event.timestamp.split(' · ')
  return { date:date || event.timestamp, time:time || '' }
}

export function auditActionDescription(event: AuditEvent) {
  const subject = event.recordName && !event.recordName.toLowerCase().endsWith(' record')
    ? event.recordName : event.entity.toLowerCase()
  if (event.action === 'Created') return `Created ${subject}`
  if (event.action === 'Updated') return `Updated ${subject}`
  if (event.action === 'Deleted') return `Deleted ${subject}`
  return `${event.action} · ${subject}`
}
