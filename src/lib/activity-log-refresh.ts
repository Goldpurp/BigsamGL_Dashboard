import type { AuditEvent } from '../types'

export const ACTIVITY_LOG_REFRESH_INTERVAL_MS = 30_000

function eventSnapshot(event: AuditEvent) {
  return JSON.stringify(event)
}

/**
 * Retain the previous array when the server returned the same immutable audit
 * events. This prevents a quiet poll from causing avoidable React renders.
 */
export function preserveUnchangedActivityEvents(
  previous: AuditEvent[] | undefined,
  next: AuditEvent[],
): AuditEvent[] {
  if (!previous || previous.length !== next.length) return next
  return previous.every((event, index) =>
    eventSnapshot(event) === eventSnapshot(next[index]))
    ? previous
    : next
}
