export const reportingPeriods = [
  'Today',
  'Last 7 days',
  'This month',
  'Last 90 days',
  'This year',
] as const

export type ReportingPeriod = (typeof reportingPeriods)[number]

export interface ReportingPeriodRange {
  from: Date
  to: Date
  fromDate: string
  toDate: string
  fromIso: string
  toIso: string
}

function localDateKey(value: Date) {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function reportingPeriodRange(
  period: ReportingPeriod,
  now = new Date(),
): ReportingPeriodRange {
  const from = new Date(now)
  const to = new Date(now)
  from.setHours(0, 0, 0, 0)
  to.setHours(23, 59, 59, 999)

  if (period === 'Last 7 days') {
    from.setDate(from.getDate() - 6)
  } else if (period === 'This month') {
    from.setDate(1)
    to.setMonth(to.getMonth() + 1, 0)
  } else if (period === 'Last 90 days') {
    from.setDate(from.getDate() - 89)
  } else if (period === 'This year') {
    from.setMonth(0, 1)
    to.setMonth(11, 31)
  }

  return {
    from,
    to,
    fromDate:localDateKey(from),
    toDate:localDateKey(to),
    fromIso:from.toISOString(),
    toIso:to.toISOString(),
  }
}

