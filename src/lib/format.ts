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
  if (!clean) return ''
  const visible = clean.replace(/[^A-Za-z0-9]/g, '').slice(-3).toUpperCase()
  return `${label} •••${visible}`
}

export function visibleRecordReference(value?: string | null, label = 'Record') {
  const clean = String(value ?? '').trim()
  if (!clean) return `${label} record`
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clean)
    || /^[0-9a-f]{32}$/i.test(clean)
  return isUuid ? `${label} record` : clean
}

export function maskedEmail(value?: string | null) {
  const email = String(value ?? '').trim()
  const [name, domain] = email.split('@')
  if (!name || !domain) return ''
  const visibleName = name.length <= 2 ? `${name[0] ?? ''}…` : `${name.slice(0, 2)}…${name.slice(-1)}`
  const domainParts = domain.split('.')
  const domainName = domainParts[0] ?? ''
  const suffix = domainParts.slice(1).join('.')
  return `${visibleName}@${domainName.slice(0, 2)}…${suffix ? `.${suffix}` : ''}`
}

export function maskedPhone(value?: string | null) {
  const phone = String(value ?? '').trim()
  if (!phone) return ''
  const digits = phone.replace(/\D/g, '')
  if (digits.length <= 4) return phone
  return `${phone.trim().startsWith('+') ? '+' : ''}••• ${digits.slice(-4)}`
}
