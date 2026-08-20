import type { Currency, Tone } from '../types'

export function money(value: number, currency: Currency, compact = false) {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 2,
  }).format(value)
}

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ')
}

export const toneClass: Record<Tone, string> = {
  green: 'tone-green',
  amber: 'tone-amber',
  blue: 'tone-blue',
  red: 'tone-red',
  slate: 'tone-slate',
  violet: 'tone-violet',
}

export function getStatusTone(status: string): Tone {
  const normalized = status.toLowerCase()
  if (['paid', 'delivered', 'active', 'working', 'won', 'live', 'confirmed', 'balanced'].some((word) => normalized.includes(word))) return 'green'
  if (['overdue', 'failed', 'cancelled', 'void', 'lost', 'attention'].some((word) => normalized.includes(word))) return 'red'
  if (['pending', 'awaiting', 'review', 'leave', 'mock', 'partially', 'quoted'].some((word) => normalized.includes(word))) return 'amber'
  if (['issued', 'received', 'contacted', 'remote'].some((word) => normalized.includes(word))) return 'blue'
  if (['qualified', 'consolidated', 'dispatched'].some((word) => normalized.includes(word))) return 'violet'
  return 'slate'
}

export function safeRecordRef(value?: string | null, label = 'Ref') {
  const clean = String(value ?? '').trim()
  if (!clean) return `${label} not provided`
  return isOpaqueIdentifier(clean) ? `${label} record` : clean
}

/**
 * Returns true for database-owned identifiers that must never be presented as
 * a useful reference to staff. These values can still be used internally for
 * API requests and React keys.
 */
export function isOpaqueIdentifier(value?: string | null) {
  const clean = String(value ?? '').trim()
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clean)
    || /^[0-9a-f]{32}$/i.test(clean)
}

export function visibleRecordReference(value?: string | null, label = 'Record') {
  const clean = String(value ?? '').trim()
  if (!clean) return `${label} not provided`
  return isOpaqueIdentifier(clean) ? `${label} record` : clean
}

export function maskedEmail(value?: string | null) {
  return String(value ?? '').trim()
}

export function maskedPhone(value?: string | null) {
  return String(value ?? '').trim()
}
